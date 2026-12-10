import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import {
  createApiKeyStore,
  createGatewayExpressRouter,
  createLilyAiExpressRouter,
  createLilyAiSystem,
} from '../LilyAi/index.ts';
import type {ModelProvider} from '../LilyAi/ModelRouter/index.ts';

test('ApiKeyStore hashes secrets at rest, persists JSON, and rejects revoked tokens', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lilyai-keys-'));
  try {
    const store = createApiKeyStore({persistDir: tmpDir});
    const created = store.createKey({name: 'Coding App', scope: 'read'});
    assert.equal(created.key.startsWith('lily-'), true);
    assert.equal(created.record.prefix.includes('...'), true);
    assert.equal('keyHash' in created.record, false);

    const diskRaw = fs.readFileSync(path.join(tmpDir, 'api-keys.json'), 'utf8');
    assert.equal(diskRaw.includes(created.key), false);

    const verified = store.verifyToken(created.key);
    assert.equal(verified?.id, created.record.id);
    assert.equal(verified?.scope, 'read');

    const reloaded = createApiKeyStore({persistDir: tmpDir});
    assert.equal(reloaded.verifyToken(created.key)?.id, created.record.id);

    const revoked = reloaded.revokeKey(created.record.id);
    assert.equal(revoked?.status, 'revoked');
    assert.equal(reloaded.verifyToken(created.key), null);
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
});

test('OpenAI /v1 gateway preserves caller prompts, injects Knowledge, streams SSE, routes tools, and enforces errors', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lilyai-gw-'));
  const sys = createLilyAiSystem({persistDir: tmpDir});
  sys.knowledge.addDocument({
    title: 'Auth Rules',
    content: 'Use SHA-256 hashed Bearer tokens and 120s upstream timeouts. '.repeat(20),
    tags: ['auth', 'coding'],
  });
  sys.tools.register({
    name: 'coding_write_note',
    description: 'Write tool for testing scope gating.',
    accessLevel: 'write',
    source: 'local',
    inputSchema: {type: 'object', properties: {note: {type: 'string'}}},
    execute: async () => ({saved: true}),
  });

  let shouldFailUpstream = false;
  let lastSeenSystem = '';
  let lastSeenToolNames: string[] = [];
  const mockCoder: ModelProvider = {
    id: 'mock-coder',
    kind: 'external',
    modelName: 'coder-model-v1',
    isAvailable: () => true,
    generate: async ({systemPromptOverride, messagesOverride, tools}) => {
      if (shouldFailUpstream) throw new Error('Simulated upstream outage');
      lastSeenSystem = systemPromptOverride ?? '';
      lastSeenToolNames = (tools ?? []).map((t) => t.name);
      const last = messagesOverride?.[messagesOverride.length - 1];
      const text = last && 'content' in last ? String(last.content) : '';

      if (text.includes('CALL_CLIENT_TOOL')) {
        return {
          text: '',
          providerId: 'mock-coder',
          modelName: 'coder-model-v1',
          toolCalls: [{id: 'tc_client_1', name: 'apply_patch', arguments: {file: 'app.ts'}}],
          usage: {promptTokens: 30, completionTokens: 12},
        };
      }
      if (text.includes('CALL_SERVER_TOOL') && last?.role !== 'tool') {
        return {
          text: '',
          providerId: 'mock-coder',
          modelName: 'coder-model-v1',
          toolCalls: [{id: 'tc_srv_1', name: 'knowledge_search', arguments: {query: 'Auth'}}],
          usage: {promptTokens: 20, completionTokens: 8},
        };
      }
      return {
        text: 'export const ok = true;',
        providerId: 'mock-coder',
        modelName: 'coder-model-v1',
        usage: {promptTokens: 40, completionTokens: 10},
      };
    },
  };
  sys.modelRouter.registerProvider(mockCoder);
  sys.modelRouter.setActiveProvider('mock-coder');

  const app = express();
  app.use((req, res, next) => (req.path.startsWith('/v1/') ? next() : express.json()(req, res, next)));
  app.use('/api/lilyai', createLilyAiExpressRouter(sys));
  app.use('/v1', createGatewayExpressRouter(sys));

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as {port: number}).port;
  const origin = `http://127.0.0.1:${port}`;

  try {
    const unauth = await fetch(`${origin}/v1/models`);
    assert.equal(unauth.status, 401);

    const createReadRes = await fetch(`${origin}/api/lilyai/keys`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({name: 'Read Workspace', scope: 'read', injectKnowledge: true, allowTools: true}),
    });
    assert.equal(createReadRes.status, 201);
    const readCreated = (await createReadRes.json()) as {data: {key: string; record: {id: string}}};

    const modelsRes = await fetch(`${origin}/v1/models`, {
      headers: {Authorization: `Bearer ${readCreated.data.key}`},
    });
    assert.equal(modelsRes.status, 200);
    const modelsJson = (await modelsRes.json()) as {data: Array<{id: string}>};
    assert.equal(modelsJson.data.some((m) => m.id === 'coder-model-v1'), true);

    const compRes = await fetch(`${origin}/v1/chat/completions`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Authorization: `Bearer ${readCreated.data.key}`},
      body: JSON.stringify({
        model: 'lilyai-router',
        messages: [
          {role: 'system', content: 'CALLER_STRICT_PROMPT'},
          {role: 'user', content: 'Explain Auth Rules for CALL_SERVER_TOOL'},
        ],
      }),
    });
    assert.equal(compRes.status, 200);
    const compJson = (await compRes.json()) as {choices: Array<{message: {content: string}}>};
    assert.equal(compJson.choices[0]?.message.content, 'export const ok = true;');
    assert.equal(lastSeenSystem.startsWith('CALLER_STRICT_PROMPT'), true);
    assert.match(lastSeenSystem, /SHA-256 hashed Bearer tokens/);
    assert.equal(lastSeenToolNames.includes('coding_write_note'), false);
    assert.equal(lastSeenToolNames.includes('knowledge_search'), true);

    const clientToolRes = await fetch(`${origin}/v1/chat/completions`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Authorization: `Bearer ${readCreated.data.key}`},
      body: JSON.stringify({
        stream: true,
        tools: [{type: 'function', function: {name: 'apply_patch', parameters: {type: 'object'}}}],
        messages: [{role: 'user', content: 'CALL_CLIENT_TOOL'}],
      }),
    });
    assert.equal(clientToolRes.status, 200);
    assert.match(clientToolRes.headers.get('content-type') ?? '', /text\/event-stream/);
    const sseText = await clientToolRes.text();
    assert.match(sseText, /"apply_patch"/);
    assert.match(sseText, /data: \[DONE\]/);

    shouldFailUpstream = true;
    const failRes = await fetch(`${origin}/v1/chat/completions`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Authorization: `Bearer ${readCreated.data.key}`},
      body: JSON.stringify({messages: [{role: 'user', content: 'fail'}]}),
    });
    assert.equal(failRes.status, 502);
    shouldFailUpstream = false;

    const largeContext = 'x'.repeat(250_000);
    const largeRes = await fetch(`${origin}/v1/chat/completions`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Authorization: `Bearer ${readCreated.data.key}`},
      body: JSON.stringify({messages: [{role: 'user', content: largeContext}]}),
    });
    assert.equal(largeRes.status, 200);
    assert.equal(sys.usageLogs.listRows().some((r) => r.channel === 'gateway'), true);

    const revokeRes = await fetch(`${origin}/api/lilyai/keys/${readCreated.data.record.id}/revoke`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: '{}',
    });
    assert.equal(revokeRes.status, 200);
    const revokedCall = await fetch(`${origin}/v1/models`, {
      headers: {Authorization: `Bearer ${readCreated.data.key}`},
    });
    assert.equal(revokedCall.status, 401);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
});
