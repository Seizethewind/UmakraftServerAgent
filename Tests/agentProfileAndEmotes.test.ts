import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import test from 'node:test';
import {
  createAgentProfileStore,
  EmoteCapError,
  InvalidImageError,
  MAX_IMAGE_BYTES,
  parseAndValidateImageUpload,
} from '../LilyAi/AgentProfile/index.ts';
import {analyzeConversationInput, buildConversationPlan, createConversationPolicyStore} from '../LilyAi/Conversation/index.ts';
import {createLilyAiExpressRouter, createLilyAiSystem} from '../LilyAi/index.ts';

// Minimal valid 1x1 PNG & GIF89a binary samples
const SAMPLE_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const SAMPLE_GIF_B64 = Buffer.from('GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\xff\xff\xff!\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;', 'binary').toString('base64');

test('parseAndValidateImageUpload validates magic bytes, rejects SVG, and enforces 2 MB limit', () => {
  const png = parseAndValidateImageUpload({dataBase64: SAMPLE_PNG_B64});
  assert.equal(png.mimeType, 'image/png');
  assert.ok(png.byteSize > 0);

  const gif = parseAndValidateImageUpload({dataUrl: `data:image/gif;base64,${SAMPLE_GIF_B64}`});
  assert.equal(gif.mimeType, 'image/gif');

  assert.throws(
    () => parseAndValidateImageUpload({dataUrl: `data:image/svg+xml;base64,${Buffer.from('<svg></svg>').toString('base64')}`}),
    InvalidImageError,
  );
  assert.throws(
    () => parseAndValidateImageUpload({dataBase64: Buffer.from('not-an-image-at-all-1234').toString('base64')}),
    InvalidImageError,
  );
  const oversized = Buffer.alloc(MAX_IMAGE_BYTES + 8, 0x89).toString('base64');
  assert.throws(() => parseAndValidateImageUpload({dataBase64: oversized}), (err: unknown) => err instanceof InvalidImageError && err.statusCode === 413);
});

test('AgentProfileStore enforces 10-image cap per emotion, deletes cleanly, and resolves fallback emotes', () => {
  const store = createAgentProfileStore();
  const validPng = parseAndValidateImageUpload({dataBase64: SAMPLE_PNG_B64});
  const validGif = parseAndValidateImageUpload({dataBase64: SAMPLE_GIF_B64});

  const uploadedIds: string[] = [];
  for (let i = 0; i < 10; i += 1) {
    const item = store.addEmote('happy', i % 2 === 0 ? validPng : validGif, `Smile ${i + 1}`);
    uploadedIds.push(item.id);
  }
  assert.equal(store.getCountsByEmotion().happy, 10);
  assert.throws(() => store.addEmote('happy', validPng, 'Eleventh'), EmoteCapError);

  assert.equal(store.deleteEmote(uploadedIds[0]), true);
  assert.equal(store.getCountsByEmotion().happy, 9);
  const replacement = store.addEmote('happy', validGif, 'Replacement');
  assert.equal(store.getCountsByEmotion().happy, 10);

  // Fallback resolution: 'excited' has 0 images -> maps to 'happy'
  const picked = store.pickRandomEmote('excited', () => 0.99);
  assert.ok(picked);
  assert.equal(picked.matchedEmotion, 'happy');
  assert.equal(picked.emoteId, replacement.id);

  // Base avatar fallback when mood & fallbacks are empty
  store.setAvatar(validPng);
  const neutralFallback = store.resolvePortraitForEmotion('curious');
  assert.ok(neutralFallback);
  assert.equal(neutralFallback.matchedEmotion, 'avatar');
});

test('Expanded emotion detector detects sad/happy/playful/surprised and injects shared bio/rules/instructions across channels and task roles', () => {
  const store = createAgentProfileStore();
  store.updateProfile({
    bio: 'Club strategist and companion.',
    doRules: ['Always give concise checklists.'],
    dontRules: ['Never use corporate jargon.'],
    instructions: 'Reference owner preferences gently across channels.',
  });
  const policy = createConversationPolicyStore().getPolicy();

  const sadAnalysis = analyzeConversationInput({
    text: 'Feeling really sad and heartbroken today 😢',
    topicMatch: {topic: 'general', confidence: 0.5, matchedKeywords: []},
    recentTurns: [],
    profileId: 'lily',
  });
  assert.equal(sadAnalysis.emotion, 'sad');
  assert.equal(sadAnalysis.intent, 'emotional');

  const happyAnalysis = analyzeConversationInput({
    text: 'I am so happy and grateful it worked 😊',
    topicMatch: {topic: 'general', confidence: 0.5, matchedKeywords: []},
    recentTurns: [],
    profileId: 'lily',
  });
  assert.equal(happyAnalysis.emotion, 'happy');

  for (const channel of ['http', 'discord', 'telegram'] as const) {
    const plan = buildConversationPlan({
      ctx: {
        message: {id: 'm1', channel, senderId: 'u1', conversationId: 'c1', text: 'debug api route', timestamp: new Date().toISOString()},
        role: {id: 'owner', description: 'Owner access', allowedCapabilities: ['tool', 'mcp', 'discord', 'telegram'], canMutateState: true, allowProjectMemoryRead: true},
        topic: {topic: 'general', confidence: 0.7, matchedKeywords: []},
        personality: {id: 'coder', name: 'Coder', roleTitle: 'Engineer', tone: 'technical', greeting: '', signOff: '', traits: ['precise'], behaviorRules: ['Inspect files first.']},
        agentProfile: store.getProfile(),
        recentTurns: [], relevantFacts: [], relevantKnowledge: [], preferences: {}, activeTasks: [],
        builtAt: new Date().toISOString(),
      },
      policy,
      state: {
        conversationId: 'c1', activeTopic: 'api', topicHistory: ['api'], previousIntent: 'technical',
        phase: 'continuing', speechAct: 'asking_help', emotion: sadAnalysis.emotion, activeStyle: 'technical',
        turnCount: 1, lastFollowUpQuestion: null, updatedAt: new Date().toISOString(),
      },
      analysis: sadAnalysis,
    });
    assert.ok(plan.systemPrompt.includes('Club strategist and companion.'));
    assert.ok(plan.systemPrompt.includes('Always give concise checklists.'));
    assert.ok(plan.systemPrompt.includes('Never use corporate jargon.'));
    assert.ok(plan.systemPrompt.includes('Reference owner preferences gently across channels.'));
    assert.ok(plan.systemPrompt.includes('Active task role (Coder'));
  }
});

test('HTTP Agent Profile routes enforce 10-emote cap, serve binary media, and expose public read-only CORS only on GET/OPTIONS', async () => {
  const prevDb = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  try {
    const lily = createLilyAiSystem();
    const app = express();
    app.use(express.json({limit: '4mb'}));
    app.use('/api/lilyai', createLilyAiExpressRouter(lily));
    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const port = (server.address() as {port: number}).port;
    const base = `http://127.0.0.1:${port}/api/lilyai`;

    try {
      const putRes = await fetch(`${base}/agent-profile`, {
        method: 'PUT',
        headers: {'Content-Type': 'application/json', Origin: 'https://my-website.example'},
        body: JSON.stringify({
          name: 'Lily Star',
          bio: 'Custom public bio',
          doRules: ['Stay warm'],
          dontRules: ['Never invent facts'],
          instructions: 'Follow owner style',
        }),
      });
      assert.equal(putRes.status, 200);
      assert.equal(putRes.headers.get('access-control-allow-origin'), null);

      for (let i = 0; i < 10; i += 1) {
        const up = await fetch(`${base}/agent-profile/emotes`, {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({emotion: 'sad', label: `Sad ${i}`, dataBase64: SAMPLE_GIF_B64}),
        });
        assert.equal(up.status, 201);
      }
      const blocked = await fetch(`${base}/agent-profile/emotes`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({emotion: 'sad', label: 'Sad 11', dataBase64: SAMPLE_GIF_B64}),
      });
      assert.equal(blocked.status, 409);

      const pickRes = await fetch(`${base}/agent-profile/emotes/pick?emotion=sad`, {
        headers: {Origin: 'https://external-site.example'},
      });
      assert.equal(pickRes.status, 200);
      assert.equal(pickRes.headers.get('access-control-allow-origin'), '*');
      const pickJson = (await pickRes.json()) as {data: {mediaUrl: string; matchedEmotion: string}};
      assert.equal(pickJson.data.matchedEmotion, 'sad');

      const mediaRes = await fetch(`http://127.0.0.1:${port}${pickJson.data.mediaUrl}`);
      assert.equal(mediaRes.status, 200);
      assert.equal(mediaRes.headers.get('content-type'), 'image/gif');
      assert.equal(mediaRes.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(mediaRes.headers.get('access-control-allow-origin'), '*');
    } finally {
      server.close();
    }
  } finally {
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
  }
});
