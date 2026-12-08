import assert from 'node:assert/strict';
import test from 'node:test';
import {createLilyAiSystem} from '../LilyAi/index.ts';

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
