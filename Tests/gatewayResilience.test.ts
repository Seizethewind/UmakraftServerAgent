import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import {createGatewayExpressRouter, createLilyAiExpressRouter, createLilyAiSystem, UpstreamGatewayError} from '../LilyAi/index.ts';
import {tryRepairJsonArgs} from '../LilyAi/Gateway/codingErrorClassifier.ts';
import {applyContextBudget} from '../LilyAi/Gateway/contextBudgeter.ts';
import {consumeOpenAiSse} from '../LilyAi/Gateway/openAiStreamParser.ts';
import {callOpenAiUpstream} from '../LilyAi/Gateway/openAiUpstream.ts';
import {createOpenAiCompatibleProvider, type ModelProvider} from '../LilyAi/ModelRouter/index.ts';

test('tryRepairJsonArgs repairs broken JSON and applyContextBudget prunes stale tool logs', () => {
  const repaired = tryRepairJsonArgs('```json\n{"file":"app.ts","line":10,}\n```');
  assert.equal(repaired.ok, true);
  assert.deepEqual(repaired.args, {file: 'app.ts', line: 10});

  const truncated = tryRepairJsonArgs('{"path":"src/index.ts"');
  assert.equal(truncated.ok, true);
  assert.deepEqual(truncated.args, {path: 'src/index.ts'});
  assert.equal(tryRepairJsonArgs('not json at all').ok, false);

  const msgs = [
    {role: 'user' as const, content: 'Start task'},
    {role: 'tool' as const, toolCallId: 't1', name: 'read_file', content: 'A'.repeat(2_000)},
    ...Array.from({length: 6}, (_, i) => ({role: 'user' as const, content: `step ${i}`})),
  ];
  const budgeted = applyContextBudget('sys', msgs, 600);
  assert.equal(budgeted.prunedCount, 1);
  assert.match(budgeted.messages[1].content, /Pruned older tool output/);
});

test('consumeOpenAiSse triggers stream_stall watchdog when upstream pauses between chunks', async () => {
  const stalledBody = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"hi"}}]}\n\n'));
    },
  });
  await assert.rejects(
    () => consumeOpenAiSse(stalledBody, 'primary-coder', undefined, {stallTimeoutMs: 40}),
    (err: unknown) => err instanceof UpstreamGatewayError && err.code === 'stream_stall',
  );
});

test('Gateway handles router failover, mid-stream checkpoint continuation, task repo map, and self-heal guards', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lilyai-resilience-'));
  const sys = createLilyAiSystem({persistDir: tmpDir});
  sys.knowledge.addDocument({
    title: 'TS Build Rules',
    content: 'Keep TypeScript imports valid and re-run npm test after patching.',
    tags: ['typescript', 'test'],
  });
  let serverToolExecs = 0;
  sys.tools.register({
    name: 'coding_ping',
    description: 'Ping counter',
    accessLevel: 'write',
    source: 'local',
    inputSchema: {type: 'object', properties: {n: {type: 'number'}}},
    execute: async () => ({pinged: ++serverToolExecs}),
  });

  let sawSystemPrompt = '';
  const calls: string[] = [];
  const geminiSpy: ModelProvider = {
    id: 'gemini', kind: 'external', modelName: 'gemini-test', isAvailable: () => true,
    generate: async () => { throw new Error('Gemini fallback must never run during OpenAI router failover!'); },
  };
  const routerMock: ModelProvider = {
    id: 'openai-router-mock', kind: 'external', modelName: 'primary-coder', isAvailable: () => true,
    generate: async ({modelOverride, systemPromptOverride, messagesOverride, onDelta}) => {
      const m = modelOverride || 'primary-coder';
      calls.push(m);
      sawSystemPrompt = systemPromptOverride ?? '';
      const last = messagesOverride?.[messagesOverride.length - 1];
      const text = last && 'content' in last ? String(last.content) : '';
      if (text.includes('TRIGGER_STALL') || text.includes('Continue IMMEDIATELY')) {
        if (m === 'primary-coder' && !messagesOverride?.some((x) => x.role === 'assistant')) {
          onDelta?.('function sum(a, b) {\n  return a');
          throw new UpstreamGatewayError(504, 'stream_stall', 'Simulated mid-stream stall');
        }
        onDelta?.('return a + b;\n}');
        return {text: 'return a + b;\n}', providerId: 'openai-router-mock', modelName: m, usage: {promptTokens: 20, completionTokens: 10}};
      }
      if (messagesOverride?.some((x) => 'content' in x && String(x.content).includes('DUP_LOOP'))) {
        return {text: '', providerId: 'openai-router-mock', modelName: m, toolCalls: [{id: `dup_${calls.length}`, name: 'coding_ping', arguments: {n: 1}}], usage: {promptTokens: 5, completionTokens: 5}};
      }
      return {text: `handled by ${m}`, providerId: 'openai-router-mock', modelName: m, usage: {promptTokens: 15, completionTokens: 8}};
    },
  };
  sys.modelRouter.registerProvider(geminiSpy);
  sys.modelRouter.registerProvider(routerMock);
  sys.modelRouter.setActiveProvider('openai-router-mock');

  const app = express();
  app.use((req, res, next) => (req.path.startsWith('/v1/') ? next() : express.json()(req, res, next)));
  app.use('/api/lilyai', createLilyAiExpressRouter(sys));
  app.use('/v1', createGatewayExpressRouter(sys));
  const server = await new Promise<ReturnType<typeof app.listen>>((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const origin = `http://127.0.0.1:${(server.address() as {port: number}).port}`;

  try {
    const cfgRes = await fetch(`${origin}/api/lilyai/gateway/resilience`, {
      method: 'PUT',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({fallbackModels: ['backup-coder-1', 'backup-coder-2'], stallTimeoutMs: 12000}),
    });
    assert.equal(cfgRes.status, 200);
    const keyRes = await fetch(`${origin}/api/lilyai/keys`, {
      method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({name: 'V2 Runner', scope: 'read_write'}),
    });
    const apiKey = ((await keyRes.json()) as {data: {key: string}}).data.key;

    const stallRes = await fetch(`${origin}/v1/chat/completions`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}`, 'X-Coding-Task-Id': 'task-repo-1'},
      body: JSON.stringify({stream: true, messages: [{role: 'user', content: '[REPO_MAP]src/math.ts[/REPO_MAP]\nTRIGGER_STALL'}]}),
    });
    assert.equal(stallRes.status, 200);
    const sseBody = await stallRes.text();
    const deltas = sseBody
      .split('\n\n')
      .filter((l) => l.startsWith('data: ') && !l.includes('[DONE]'))
      .map((l) => JSON.parse(l.slice(6)) as {choices?: Array<{delta?: {content?: string}}>})
      .map((p) => p.choices?.[0]?.delta?.content ?? '')
      .join('');
    assert.equal(deltas, 'function sum(a, b) {\n  return a + b;\n}');
    assert.equal(calls.includes('backup-coder-1'), true);

    const patchRes = await fetch(`${origin}/v1/chat/completions`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}`, 'X-Coding-Task-Id': 'task-repo-1'},
      body: JSON.stringify({
        messages: [
          {role: 'user', content: 'Fix src/math.ts'},
          {role: 'assistant', content: 'Checking...', tool_calls: [{id: 'c1', type: 'function', function: {name: 'run_tests', arguments: '{}'}}]},
          {role: 'tool', tool_call_id: 'c1', name: 'run_tests', content: 'error TS2304: Cannot find name x\nhunk #1 failed'},
        ],
      }),
    });
    assert.equal(patchRes.status, 200);
    assert.match(sawSystemPrompt, /\[CODING_TASK_SESSION: task-repo-1\]/);
    assert.match(sawSystemPrompt, /\[SELF-HEAL PATCH RULE\]/);
    assert.match(sawSystemPrompt, /\[SELF-HEAL VERIFICATION LOOP\]/);
    assert.match(sawSystemPrompt, /re-run npm test/i);

    const loopRes = await fetch(`${origin}/v1/chat/completions`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}`},
      body: JSON.stringify({messages: [{role: 'user', content: 'DUP_LOOP'}]}),
    });
    assert.equal(loopRes.status, 200);
    assert.match(((await loopRes.json()) as {choices: Array<{message: {content: string}}>}).choices[0].message.content, /Stopped duplicate tool loop/);
    assert.equal(serverToolExecs, 2);

    const modelsRes = await fetch(`${origin}/v1/models`, {headers: {Authorization: `Bearer ${apiKey}`}});
    const modelsJson = (await modelsRes.json()) as {data: Array<{id: string}>};
    assert.equal(modelsJson.data.some((m) => m.id === 'auto'), true);

    const healthRes = await fetch(`${origin}/api/lilyai/gateway/resilience`);
    const healthJson = (await healthRes.json()) as {data: {modelHealth: Array<{modelId: string; totalFailovers: number; recoveredStreams: number}>}};
    assert.equal(healthJson.data.modelHealth.some((h) => h.modelId === 'primary-coder' && h.totalFailovers >= 1), true);
    assert.equal(healthJson.data.modelHealth.some((h) => h.modelId === 'backup-coder-1' && h.recoveredStreams >= 1), true);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
});

test('Platform model defaults to auto across provider, /v1 upstream, and resilience summary', async () => {
  const prevUrl = process.env.LLM_BASE_URL;
  const prevKey = process.env.LLM_API_KEY;
  const prevModel = process.env.LLM_MODEL;
  const prevFetch = globalThis.fetch;
  delete process.env.LLM_MODEL;
  process.env.LLM_BASE_URL = 'https://router.example.com/v1';
  process.env.LLM_API_KEY = 'sk-test-router';

  const seenModels: unknown[] = [];
  globalThis.fetch = (async (_url, init) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as {model?: string};
    seenModels.push(body.model);
    return new Response(JSON.stringify({model: 'auto', choices: [{message: {content: 'ok'}, finish_reason: 'stop'}]}), {status: 200});
  }) as typeof fetch;

  try {
    const provider = createOpenAiCompatibleProvider();
    assert.equal(provider.modelName, 'auto');
    await callOpenAiUpstream({requestedModel: 'auto', systemPrompt: '', messages: [{role: 'user', content: 'hi'}], stream: false, timeoutMs: 2000});
    assert.deepEqual(seenModels, ['auto']);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevUrl === undefined) delete process.env.LLM_BASE_URL; else process.env.LLM_BASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.LLM_API_KEY; else process.env.LLM_API_KEY = prevKey;
    if (prevModel === undefined) delete process.env.LLM_MODEL; else process.env.LLM_MODEL = prevModel;
  }
});
