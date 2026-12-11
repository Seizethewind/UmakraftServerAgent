import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import test from 'node:test';
import {createAgentProfileStore} from '../LilyAi/AgentProfile/index.ts';
import {
  CHARACTER_LOCK_HEADER,
  createConversationEngine,
  evaluateConversationTurn,
} from '../LilyAi/Conversation/index.ts';
import {createGatewayExpressRouter} from '../LilyAi/Gateway/index.ts';
import {createLilyAiExpressRouter, createLilyAiSystem} from '../LilyAi/index.ts';
import {createModelRouter} from '../LilyAi/ModelRouter/index.ts';

test('AgentProfileStore persists speakingVoice defaults, normalization, and archetype updates', () => {
  const store = createAgentProfileStore();
  const initial = store.getProfile();
  assert.equal(initial.speakingVoice.archetype, 'sweet_bubbly');
  assert.equal(initial.speakingVoice.forceRouterLock, true);
  assert.equal(initial.speakingVoice.technicalBalance, 'cute_wrapper_crisp_core');

  const updated = store.updateProfile({
    speakingVoice: {
      archetype: 'playful_idol',
      expressiveness: 'lively',
      kaomojiCadence: 'expressive',
      technicalBalance: 'always_full_cute',
      forceRouterLock: false,
      catchphrases: ['yahho~', 'ta-da!'],
      customVoiceNote: 'Keep upbeat idol energy!',
    },
  });
  assert.equal(updated.speakingVoice.archetype, 'playful_idol');
  assert.equal(updated.speakingVoice.forceRouterLock, false);
  assert.deepEqual(updated.speakingVoice.catchphrases, ['yahho~', 'ta-da!']);
});

test('ModelRouter forces Lily Character Lock across specialist swaps unless bypassed or disabled', async () => {
  const profileStore = createAgentProfileStore();
  profileStore.updateProfile({
    speakingVoice: {
      archetype: 'cozy_gentle',
      expressiveness: 'balanced',
      kaomojiCadence: 'light',
      technicalBalance: 'cute_wrapper_crisp_core',
      forceRouterLock: true,
      catchphrases: ['hehe~', 'aw~'],
      customVoiceNote: 'Soft supportive energy.',
    },
  });

  let capturedSystem = '';
  const router = createModelRouter({getAgentProfile: () => profileStore.getProfile()});
  router.registerProvider({
    id: 'mock-llm',
    kind: 'external',
    modelName: 'mock-model',
    isAvailable: () => true,
    generate: async (input) => {
      capturedSystem = input.systemPromptOverride ?? input.conversationPlan?.systemPrompt ?? '';
      return {text: 'Found it gently for you~', providerId: 'mock-llm', modelName: 'mock-model'};
    },
  });
  router.setActiveProvider('mock-llm');

  const baseCtx = {
    message: {id: 'm1', channel: 'http' as const, senderId: 'u1', conversationId: 'c1', text: 'debug route', timestamp: new Date().toISOString()},
    role: {id: 'owner' as const, description: 'Owner', allowedCapabilities: [], canMutateState: true},
    topic: {topic: 'general' as const, confidence: 0.7, matchedKeywords: []},
    personality: {id: 'coder', name: 'Coder', roleTitle: 'Engineer', tone: 'technical' as const, greeting: '', signOff: '', traits: ['precise'], behaviorRules: ['Inspect first.']},
    agentProfile: profileStore.getProfile(),
    recentTurns: [],
    relevantFacts: [],
    relevantKnowledge: [],
    preferences: {},
    activeTasks: [],
    builtAt: new Date().toISOString(),
  };

  await router.generate({context: baseCtx, fallbackText: 'fallback', systemPromptOverride: 'Solve bug quickly.'});
  assert.ok(capturedSystem.includes(CHARACTER_LOCK_HEADER));
  assert.ok(capturedSystem.includes('Cozy & Gentle'));
  assert.ok(capturedSystem.includes('Solve bug quickly.'));

  await router.generate({context: baseCtx, fallbackText: 'fallback', systemPromptOverride: 'Rewrite raw markdown.', bypassCharacterLock: true});
  assert.equal(capturedSystem, 'Rewrite raw markdown.');

  profileStore.updateProfile({speakingVoice: {...profileStore.getProfile().speakingVoice, forceRouterLock: false}});
  const unlockedCtx = {...baseCtx, agentProfile: profileStore.getProfile()};
  await router.generate({context: unlockedCtx, fallbackText: 'fallback', systemPromptOverride: 'Plain system.'});
  assert.equal(capturedSystem, 'Plain system.');
});

test('evaluateConversationTurn catches robotic leakage when Router Character Lock is active', () => {
  const store = createAgentProfileStore();
  const engine = createConversationEngine();
  const ctx = {
    message: {id: 'm2', channel: 'http' as const, senderId: 'u1', conversationId: 'c2', text: 'fix typescript error', timestamp: new Date().toISOString()},
    role: {id: 'owner' as const, description: 'Owner', allowedCapabilities: [], canMutateState: true},
    topic: {topic: 'general' as const, confidence: 0.7, matchedKeywords: []},
    personality: {id: 'coder', name: 'Coder', roleTitle: 'Engineer', tone: 'technical' as const, greeting: '', signOff: '', traits: ['precise'], behaviorRules: []},
    agentProfile: store.getProfile(),
    recentTurns: [],
    relevantFacts: [],
    relevantKnowledge: [],
    preferences: {},
    activeTasks: [],
    builtAt: new Date().toISOString(),
  };
  const plan = engine.planTurn(ctx);
  assert.ok(plan.systemPrompt.includes('skill hat'));

  const roboticEval = evaluateConversationTurn({ctx, plan, replyText: 'Regarding your inquiry, as an AI language model I would be happy to assist.'});
  assert.equal(roboticEval.characterVoiceConsistent, false);
  assert.equal(roboticEval.appropriateTone, false);

  const cuteEval = evaluateConversationTurn({ctx, plan, replyText: 'Ooh, spotted the TypeScript snag~! Swap that import and it compiles cleanly!'});
  assert.equal(cuteEval.characterVoiceConsistent, true);
  assert.equal(cuteEval.appropriateTone, true);
});

test('HTTP routes persist speakingVoice and enforce per-key Lily character on /v1/chat/completions', async () => {
  const prevDb = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  const origFetch = globalThis.fetch;
  let upstreamSystem = '';

  try {
    process.env.LLM_BASE_URL = 'https://upstream.example/v1';
    process.env.LLM_API_KEY = 'sk-test-upstream';
    process.env.LLM_MODEL = 'test-model';

    const lily = createLilyAiSystem();
    const app = express();
    app.use(express.json());
    app.use('/api/lilyai', createLilyAiExpressRouter(lily));
    app.use('/v1', createGatewayExpressRouter(lily));

    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const port = (server.address() as {port: number}).port;

    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      const href = String(url);
      if (href.startsWith(`http://127.0.0.1:${port}`)) return origFetch(url, init);
      const body = JSON.parse(String(init?.body ?? '{}')) as {messages?: Array<{role: string; content: string}>};
      upstreamSystem = body.messages?.find((m) => m.role === 'system')?.content ?? '';
      return new Response(
        JSON.stringify({id: 'cmpl-1', model: 'test-model', choices: [{index: 0, message: {role: 'assistant', content: 'Hii~ done!'}, finish_reason: 'stop'}], usage: {prompt_tokens: 5, completion_tokens: 4}}),
        {status: 200, headers: {'Content-Type': 'application/json'}},
      );
    }) as typeof fetch;

    try {
      const putRes = await fetch(`http://127.0.0.1:${port}/api/lilyai/agent-profile`, {
        method: 'PUT',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({speakingVoice: {archetype: 'soft_polite', forceRouterLock: true, kaomojiCadence: 'none'}}),
      });
      assert.equal(putRes.status, 200);

      const lockedKeyRes = await fetch(`http://127.0.0.1:${port}/api/lilyai/keys`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({name: 'Companion App', scope: 'read', injectKnowledge: false, allowTools: false, enforceLilyCharacter: true}),
      });
      const lockedKey = ((await lockedKeyRes.json()) as {data: {key: string}}).data.key;

      await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', Authorization: `Bearer ${lockedKey}`},
        body: JSON.stringify({model: 'auto', messages: [{role: 'system', content: 'Help user.'}, {role: 'user', content: 'hello'}]}),
      });
      assert.ok(upstreamSystem.includes(CHARACTER_LOCK_HEADER));
      assert.ok(upstreamSystem.includes('Soft & Polite'));
      assert.ok(upstreamSystem.includes('Help user.'));

      const plainKeyRes = await fetch(`http://127.0.0.1:${port}/api/lilyai/keys`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({name: 'IDE Agent', scope: 'read', injectKnowledge: false, allowTools: false, enforceLilyCharacter: false}),
      });
      const plainKey = ((await plainKeyRes.json()) as {data: {key: string}}).data.key;

      await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', Authorization: `Bearer ${plainKey}`},
        body: JSON.stringify({model: 'auto', messages: [{role: 'system', content: 'Strict IDE prompt.'}, {role: 'user', content: 'hello'}]}),
      });
      assert.equal(upstreamSystem, 'Strict IDE prompt.');
    } finally {
      server.close();
    }
  } finally {
    globalThis.fetch = origFetch;
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
  }
});
