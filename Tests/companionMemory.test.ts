import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import {
  createLilyAiExpressRouter,
  createLilyAiSystem,
  createRollingSummaryStore,
  createMemoryStore,
  summarizeOverflowTurns,
  type ModelProvider,
} from '../LilyAi/index.ts';
import {createModelRouter} from '../LilyAi/ModelRouter/index.ts';

function seedTurns(
  memory: ReturnType<typeof createMemoryStore>,
  conversationId: string,
  senderId: string,
  total: number,
) {
  for (let i = 1; i <= total; i++) {
    memory.recordTurn({
      channel: 'http',
      conversationId,
      senderId,
      senderName: 'TrainerA',
      userText: `Turn ${i}: discuss Rice Shower stamina build ${i}`,
      replyText: `Reply ${i}: noted build suggestion ${i}`,
      topic: 'general',
      timestamp: `2026-12-08T01:${String(i).padStart(2, '0')}:00.000Z`,
    });
  }
}

test('rolling summary condenses overflow turns beyond latest 6 and persists to JSON', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lily-summary-'));
  try {
    const memory = createMemoryStore({persistDir: dir});
    const summaries = createRollingSummaryStore({persistDir: dir});
    seedTurns(memory, 'conv-1', 'user-1', 10);

    const modelRouter = createModelRouter();
    const mockProvider: ModelProvider = {
      id: 'mock-llm',
      kind: 'external',
      modelName: 'mock-companion',
      isAvailable: () => true,
      generate: async () => ({
        text: 'User asked about Rice Shower stamina builds across early turns.',
        providerId: 'mock-llm',
        modelName: 'mock-companion',
      }),
    };
    modelRouter.registerProvider(mockProvider);
    modelRouter.setActiveProvider('mock-llm');

    const result = await summarizeOverflowTurns({
      summaries,
      memory,
      modelRouter,
      conversationId: 'conv-1',
      senderId: 'user-1',
    });

    assert.ok(result);
    assert.equal(result.summarizedTurnCount, 4);
    assert.match(result.summaryText, /Rice Shower stamina builds/);

    const reloaded = createRollingSummaryStore({persistDir: dir});
    assert.equal(
      reloaded.getSummary('conv-1', 'user-1')?.summaryText,
      result.summaryText,
    );
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});

test('AgentCore injects rolling summary into prompt snapshot and auto-condenses after 10 turns', async () => {
  const sys = createLilyAiSystem();
  seedTurns(sys.memory, 'workspace-http', 'workspace-user', 10);

  const forced = await summarizeOverflowTurns({
    summaries: sys.summaries,
    memory: sys.memory,
    modelRouter: sys.modelRouter,
    conversationId: 'workspace-http',
    senderId: 'workspace-user',
    force: true,
  });
  assert.ok(forced);

  const res = await sys.agent.processMessage({
    id: 'msg-after-summary',
    channel: 'http',
    senderId: 'workspace-user',
    conversationId: 'workspace-http',
    text: 'Do you remember what build we talked about earlier?',
    timestamp: '2026-12-08T02:00:00.000Z',
  });

  assert.equal(res.response.ok, true);
  assert.ok(res.trace.promptSnapshot.length > 0);
  const stored = sys.summaries.getSummary('workspace-http', 'workspace-user');
  assert.ok(stored);
  assert.ok(stored.summarizedTurnCount >= 4);
});

test('HTTP companion endpoints summarize, inspect, delete summary, and update traits', async () => {
  const sys = createLilyAiSystem();
  seedTurns(sys.memory, 'workspace-http', 'workspace-user', 8);

  const app = express();
  app.use(express.json());
  app.use('/api/lilyai', createLilyAiExpressRouter(sys));

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const base = `http://127.0.0.1:${addr.port}/api/lilyai`;

    const postSum = await fetch(`${base}/memory/summary`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({conversationId: 'workspace-http', senderId: 'workspace-user'}),
    });
    assert.equal(postSum.status, 200);
    const postJson = (await postSum.json()) as {
      ok: boolean;
      data: {summary: {summaryText: string; summarizedTurnCount: number} | null};
    };
    assert.equal(postJson.ok, true);
    assert.equal(postJson.data.summary?.summarizedTurnCount, 2);

    const getSum = await fetch(
      `${base}/memory/summary?conversationId=workspace-http&senderId=workspace-user`,
    );
    assert.equal(getSum.status, 200);
    const getJson = (await getSum.json()) as {data: {totalTurns: number; summary: unknown}};
    assert.equal(getJson.data.totalTurns, 8);
    assert.ok(getJson.data.summary);

    const patchTraits = await fetch(`${base}/personality`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        name: 'Lily Companion',
        tone: 'playful',
        traits: ['attentive', 'witty'],
        behaviorRules: ['Stay warm and natural'],
      }),
    });
    assert.equal(patchTraits.status, 200);
    const traitJson = (await patchTraits.json()) as {
      data: {name: string; tone: string; traits: string[]};
    };
    assert.equal(traitJson.data.name, 'Lily Companion');
    assert.equal(traitJson.data.tone, 'playful');
    assert.deepEqual(traitJson.data.traits, ['attentive', 'witty']);

    const delSum = await fetch(
      `${base}/memory/summary?conversationId=workspace-http&senderId=workspace-user`,
      {method: 'DELETE'},
    );
    assert.equal(delSum.status, 200);
    assert.equal(sys.summaries.getSummary('workspace-http', 'workspace-user'), undefined);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
