import assert from 'node:assert/strict';
import test from 'node:test';
import {createLilyAiSystem} from '../LilyAi/index.ts';
import type {ModelProviderInput} from '../LilyAi/ModelRouter/index.ts';

test('LilyAi core processes /status, natural chat, role switching, and local snapshot fallback', async () => {
  const prevDb = process.env.DATABASE_URL;
  const prevLlmUrl = process.env.LLM_BASE_URL;
  const prevLlmKey = process.env.LLM_API_KEY;
  delete process.env.DATABASE_URL;
  delete process.env.LLM_BASE_URL;
  delete process.env.LLM_API_KEY;

  try {
    const lily = createLilyAiSystem();
    lily.personality.switchProfile('operator');
    assert.equal(lily.personality.getActiveProfileId(), 'operator');

    const statusTurn = await lily.agent.processMessage({
      id: 't1',
      channel: 'http',
      senderId: 'test-user',
      conversationId: 'workspace-http',
      text: '/status',
      timestamp: new Date().toISOString(),
    });
    assert.ok(statusTurn.response.replyText.length > 0);

    const chatTurn = await lily.agent.processMessage({
      id: 't2',
      channel: 'http',
      senderId: 'test-user',
      conversationId: 'workspace-http',
      text: 'Hello Umakraft Server',
      timestamp: new Date().toISOString(),
    });
    assert.ok(chatTurn.response.replyText.length > 0);
    assert.equal(lily.memory.getRecentTurns('workspace-http', 10).length, 2);

    const statusReport = await lily.persistence.getStatus(lily.localSnapshotReaders);
    assert.equal(statusReport.mode, 'memory');
    assert.equal(statusReport.counts.memoryTurns, 2);

    const snapshot = await lily.persistence.buildSnapshot(lily.localSnapshotReaders);
    assert.equal(snapshot.driver, 'memory');
  } finally {
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
    if (prevLlmUrl !== undefined) process.env.LLM_BASE_URL = prevLlmUrl;
    if (prevLlmKey !== undefined) process.env.LLM_API_KEY = prevLlmKey;
  }
});

test('LilyAi routes greetings to the active AI model with warm friend persona and clean multi-turn messages', async () => {
  const prevDb = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;

  try {
    const lily = createLilyAiSystem();
    const captured: ModelProviderInput[] = [];
    lily.modelRouter.registerProvider({
      id: 'mock-llm',
      kind: 'external',
      modelName: 'mock-qwen',
      isAvailable: () => true,
      generate: async (input) => {
        captured.push(input);
        return {
          text: 'Hey!! Good to see you—how is your day going?',
          providerId: 'mock-llm',
          modelName: 'mock-qwen',
          usage: {promptTokens: 12, completionTokens: 10},
        };
      },
    });
    lily.modelRouter.setActiveProvider('mock-llm');

    const helloTurn = await lily.agent.processMessage({
      id: 'g1',
      channel: 'discord',
      senderId: 'friend-1',
      conversationId: 'discord-chan-1',
      text: 'hello',
      timestamp: new Date().toISOString(),
    });

    assert.equal(helloTurn.trace.modelProvider, 'mock-llm');
    assert.equal(helloTurn.response.replyText, 'Hey!! Good to see you—how is your day going?');
    assert.equal(captured.length, 1);
    const plan = captured[0]!.conversationPlan!;
    assert.match(plan.systemPrompt, /warm, playful friend/i);
    assert.doesNotMatch(plan.userPrompt, /Channel:\s*discord\s*\|/i);
    assert.deepEqual(plan.chatMessages, [{role: 'user', content: 'hello'}]);

    const followUp = await lily.agent.processMessage({
      id: 'g2',
      channel: 'discord',
      senderId: 'friend-1',
      conversationId: 'discord-chan-1',
      text: 'just debugging my typescript server',
      timestamp: new Date().toISOString(),
    });
    assert.doesNotMatch(followUp.response.replyText, /^\[lily:/);
    assert.equal(captured[1]!.conversationPlan!.chatMessages.length, 3);
    assert.equal(captured[1]!.conversationPlan!.chatMessages[0]!.content, 'hello');
    assert.equal(captured[1]!.conversationPlan!.chatMessages[1]!.role, 'assistant');

    const helpTurn = await lily.agent.processMessage({
      id: 'g3',
      channel: 'discord',
      senderId: 'friend-1',
      conversationId: 'discord-chan-1',
      text: '/help',
      timestamp: new Date().toISOString(),
    });
    assert.match(helpTurn.response.replyText, /deterministic commands/i);

    lily.modelRouter.setActiveProvider('deterministic');
    const offlineGreeting = await lily.agent.processMessage({
      id: 'g4',
      channel: 'discord',
      senderId: 'friend-1',
      conversationId: 'discord-chan-1',
      text: 'hey',
      timestamp: new Date().toISOString(),
    });
    assert.doesNotMatch(offlineGreeting.response.replyText, /LilyAi Router is ready/i);
    assert.match(offlineGreeting.response.replyText, /hey/i);
  } finally {
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
  }
});
