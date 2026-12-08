import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aggregateUsageRows,
  createUsageLogStore,
} from '../LilyAi/Database/index.ts';
import {createModelRouter, type ModelUsageEvent} from '../LilyAi/ModelRouter/index.ts';
import {createLilyAiSystem} from '../LilyAi/orchestrator.ts';

test('aggregateUsageRows computes lifetime, today, week, month, year, and series buckets', () => {
  const now = new Date('2026-12-07T12:00:00.000Z');
  const rows: ModelUsageEvent[] = [
    {
      id: 'u1',
      channel: 'http',
      providerId: 'openai-compatible',
      modelName: 'auto',
      promptTokens: 1200,
      completionTokens: 300,
      latencyMs: 420,
      timestamp: '2026-12-07T08:00:00.000Z',
    },
    {
      id: 'u2',
      channel: 'telegram',
      providerId: 'openai-compatible',
      modelName: 'auto',
      promptTokens: 500,
      completionTokens: 100,
      latencyMs: 250,
      timestamp: '2026-12-06T18:00:00.000Z',
    },
    {
      id: 'u3',
      channel: 'discord',
      providerId: 'openai-compatible',
      modelName: 'auto',
      promptTokens: 800,
      completionTokens: 200,
      latencyMs: 310,
      timestamp: '2025-11-15T10:00:00.000Z',
    },
  ];

  const summary = aggregateUsageRows(rows, now);
  assert.equal(summary.historySince, '2025-11-15T10:00:00.000Z');
  assert.equal(summary.windows.today.totalTokens, 1500);
  assert.equal(summary.windows.today.calls, 1);
  assert.equal(summary.windows.thisMonth.totalTokens, 2100);
  assert.equal(summary.windows.thisYear.totalTokens, 2100);
  assert.equal(summary.windows.lifetime.totalTokens, 3100);
  assert.equal(summary.windows.lifetime.calls, 3);
  assert.equal(summary.series.day.length, 14);
  assert.equal(summary.series.day.at(-1)?.readTokens, 1200);
  assert.equal(summary.series.day.at(-1)?.writtenTokens, 300);
});

test('ModelRouter records exact tokens, defaults omitted usage to 0, and skips probe telemetry', async () => {
  const store = createUsageLogStore();
  const router = createModelRouter({onUsage: (ev) => store.record(ev)});

  router.registerProvider({
    id: 'mock-router',
    kind: 'external',
    modelName: 'auto',
    isAvailable: () => true,
    generate: async ({context}) => ({
      text: context.message.text === 'omit' ? 'ok' : 'counted',
      providerId: 'mock-router',
      modelName: 'auto',
      usage: context.message.text === 'omit' ? undefined : {promptTokens: 42, completionTokens: 18},
    }),
  });
  router.setActiveProvider('mock-router');

  const sys = createLilyAiSystem();
  const msg = {
    id: 'm1',
    channel: 'http' as const,
    senderId: 'u1',
    conversationId: 'c1',
    text: 'hello',
    timestamp: new Date().toISOString(),
  };
  const baseCtx = {
    message: msg,
    role: sys.roles.resolveRole(msg),
    topic: {topic: 'general' as const, confidence: 1, matchedKeywords: []},
    personality: sys.personality.getProfile(),
    relevantFacts: [],
    recentTurns: [],
    activeTasks: [],
    relevantKnowledge: [],
    preferences: {},
    builtAt: new Date().toISOString(),
  };

  await router.generate({context: baseCtx, fallbackText: 'fb'});
  await router.generate({context: {...baseCtx, message: {...baseCtx.message, text: 'omit'}}, fallbackText: 'fb'});
  await router.generate({context: baseCtx, fallbackText: 'fb', skipTelemetry: true});

  const rows = store.listRows();
  assert.equal(rows.length, 2);
  assert.equal(rows[0].promptTokens, 42);
  assert.equal(rows[0].completionTokens, 18);
  assert.equal(rows[1].promptTokens, 0);
  assert.equal(rows[1].completionTokens, 0);
  assert.equal(router.getLiveState().working, false);
  assert.equal(router.getLiveState().lastEvent?.id, rows[1].id);
});
