import assert from 'node:assert/strict';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {buildUpstreamApiUrl, resolveProxyTimeoutMs} from '../functions/api/proxyHelper.ts';
import {createLilyAiExpressRouter, createLilyAiSystem} from '../LilyAi/index.ts';
import {createMcpExpressRouter, getMcpToolAccessLevel} from '../Mcp/index.ts';
import edgeGateway from '../workers/edgeGateway.ts';

async function startMockSandboxMcp() {
  const calls: Array<{method: string; name?: string; args?: Record<string, unknown>}> = [];
  let branch = 'main';
  let verifyCount = 0;

  const srv = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      assert.equal(req.headers.authorization, 'Bearer test-sandbox-token');
      const rpc = JSON.parse(raw) as {id: string; method: string; params?: {name?: string; arguments?: Record<string, unknown>}};
      calls.push({method: rpc.method, name: rpc.params?.name, args: rpc.params?.arguments});

      const send = (result: unknown) => {
        res.writeHead(200, {'Content-Type': 'application/json'});
        res.end(JSON.stringify({jsonrpc: '2.0', id: rpc.id, result}));
      };
      if (rpc.method === 'initialize') return send({protocolVersion: '2025-03-26', serverInfo: {name: 'MockSandbox'}});
      if (rpc.method === 'tools/list') {
        return send({
          tools: [
            {name: 'list_files', inputSchema: {type: 'object', properties: {}}},
            {name: 'read_file', inputSchema: {type: 'object', properties: {path: {type: 'string'}}}},
            {name: 'patch_file', inputSchema: {type: 'object', properties: {path: {type: 'string'}}}},
            {name: 'verify_workspace', inputSchema: {type: 'object', properties: {}}},
            {name: 'create_checkpoint', inputSchema: {type: 'object', properties: {label: {type: 'string'}}}},
            {name: 'rollback_checkpoint', inputSchema: {type: 'object', properties: {checkpointId: {type: 'string'}}}},
            {name: 'git_status', inputSchema: {type: 'object', properties: {}}},
            {name: 'git_branch', inputSchema: {type: 'object', properties: {branch: {type: 'string'}, create: {type: 'boolean'}}}},
            {name: 'git_commit', inputSchema: {type: 'object', properties: {message: {type: 'string'}}}},
          ],
        });
      }
      if (rpc.method === 'tools/call') {
        const name = rpc.params?.name;
        const args = rpc.params?.arguments ?? {};
        if (name === 'git_status') return send({content: [{type: 'text', text: JSON.stringify({branch})}]});
        if (name === 'git_branch') { branch = String(args.branch ?? 'agent/work'); return send({content: [{type: 'text', text: JSON.stringify({branch})}]}); }
        if (name === 'create_checkpoint') return send({content: [{type: 'text', text: JSON.stringify({checkpointId: 'cp_001'})}]});
        if (name === 'rollback_checkpoint') return send({content: [{type: 'text', text: `Restored ${args.checkpointId}`}]});
        if (name === 'list_files') return send({content: [{type: 'text', text: 'src/index.ts\npackage.json'}]});
        if (name === 'patch_file') return send({content: [{type: 'text', text: 'Patched cleanly.'}]});
        if (name === 'verify_workspace') {
          verifyCount += 1;
          return send(verifyCount === 1
            ? {content: [{type: 'text', text: 'error TS2304: Cannot find name foo.'}]}
            : {content: [{type: 'text', text: 'Verification passed: 0 errors.'}]});
        }
        return send({content: [{type: 'text', text: 'ok'}]});
      }
      return send({});
    });
  });

  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
  const addr = srv.address() as {port: number};
  return {url: `http://127.0.0.1:${addr.port}/mcp`, calls, close: () => new Promise<void>((r) => srv.close(() => r()))};
}

test('Cloudflare edge gateway proxies /v1/* alongside /api/* with extended timeouts and SSE headers', async () => {
  assert.equal(buildUpstreamApiUrl('https://backend.onrender.com', 'https://edge.workers.dev/v1/chat/completions'), 'https://backend.onrender.com/v1/chat/completions');
  assert.equal(resolveProxyTimeoutMs('/v1/chat/completions'), 125_000);
  assert.equal(resolveProxyTimeoutMs('/api/lilyai/coding-agent/run'), 125_000);
  assert.equal(resolveProxyTimeoutMs('/api/lilyai/process'), 125_000);
  assert.equal(resolveProxyTimeoutMs('/api/health'), 65_000);

  const wranglerToml = fs.readFileSync(path.join(process.cwd(), 'wrangler.toml'), 'utf8');
  assert.match(wranglerToml, /"\/v1\/\*"/);

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (url, init) => {
    assert.equal(String(url), 'https://backend.onrender.com/v1/chat/completions');
    const reqHeaders = new Headers(init?.headers);
    assert.equal(reqHeaders.get('accept-encoding'), 'identity');
    return new Response('data: {"ok":true}\n\n', {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        Connection: 'keep-alive',
        'Transfer-Encoding': 'chunked',
      },
    });
  }) as typeof fetch;
  try {
    const res = await edgeGateway.fetch(
      new Request('https://edge.workers.dev/v1/chat/completions', {method: 'POST', body: '{}'}),
      {RENDER_BACKEND_URL: 'https://backend.onrender.com'},
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Cache-Control'), 'no-cache, no-store, no-transform');
    assert.equal(res.headers.get('X-Accel-Buffering'), 'no');
    assert.equal(res.headers.has('transfer-encoding'), false);
    assert.equal(res.headers.has('connection'), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('UI MCP connection masks secrets, mirrors sandbox tools, and runs safeguarded Coding Agent loop', async () => {
  assert.equal(getMcpToolAccessLevel('list_files'), 'read');
  assert.equal(getMcpToolAccessLevel('verify_workspace'), 'read');
  assert.equal(getMcpToolAccessLevel('patch_file'), 'write');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lily-agent-'));
  const sandbox = await startMockSandboxMcp();
  const sys = createLilyAiSystem({persistDir: tmpDir});

  let turn = 0;
  sys.modelRouter.registerProvider({
    id: 'mock-coder',
    modelName: 'mock-coder-1',
    kind: 'external',
    isAvailable: () => true,
    generate: async (input) => {
      turn += 1;
      if (turn === 1) {
        return {providerId: 'mock-coder', modelName: 'mock-coder-1', text: '', toolCalls: [{id: 'c1', name: 'patch_file', arguments: {path: 'src/index.ts'}}], usage: {promptTokens: 20, completionTokens: 10}};
      }
      if (turn === 2) {
        return {providerId: 'mock-coder', modelName: 'mock-coder-1', text: '', toolCalls: [{id: 'c2', name: 'verify_workspace', arguments: {}}], usage: {promptTokens: 20, completionTokens: 10}};
      }
      if (turn === 3) {
        assert.match(input.systemPromptOverride ?? '', /SELF-HEAL VERIFICATION LOOP/);
        return {providerId: 'mock-coder', modelName: 'mock-coder-1', text: '', toolCalls: [{id: 'c3', name: 'verify_workspace', arguments: {}}], usage: {promptTokens: 20, completionTokens: 10}};
      }
      return {providerId: 'mock-coder', modelName: 'mock-coder-1', text: 'Fixed build errors cleanly on agent branch.', usage: {promptTokens: 15, completionTokens: 12}};
    },
  });
  sys.modelRouter.setActiveProvider('mock-coder');

  const app = express();
  app.use(express.json());
  app.use('/api/mcp', createMcpExpressRouter(sys.mcp, {syncer: sys.mcpSync}));
  app.use('/api/lilyai', createLilyAiExpressRouter(sys));

  const server = await new Promise<http.Server>((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const base = `http://127.0.0.1:${(server.address() as {port: number}).port}`;

  try {
    const regRes = await fetch(`${base}/api/mcp/servers`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({id: 'lily-sandbox', name: 'LilySandbox', transport: 'streamable-http', endpoint: sandbox.url, auth: {type: 'bearer', token: 'test-sandbox-token'}}),
    });
    assert.equal(regRes.status, 201);
    const regJson = (await regRes.json()) as {server: {auth: {hasToken: boolean; tokenPreview?: string}}};
    assert.equal(regJson.server.auth.hasToken, true);
    assert.equal(JSON.stringify(regJson).includes('test-sandbox-token'), false);

    const discRes = await fetch(`${base}/api/mcp/servers/lily-sandbox/discover`, {method: 'POST'});
    assert.equal(discRes.status, 200);
    assert.ok(sys.tools.list().some((t) => t.name === 'patch_file' && t.source === 'mcp'));

    const runRes = await fetch(`${base}/api/lilyai/coding-agent/run`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({serverId: 'lily-sandbox', objective: 'Fix TS2304 in src/index.ts'}),
    });
    assert.equal(runRes.status, 200);
    const sseText = await runRes.text();
    assert.match(sseText, /"type":"checkpoint".*"checkpointId":"cp_001"/);
    assert.match(sseText, /"type":"branch".*"agent\//);
    assert.match(sseText, /Fixed build errors cleanly on agent branch/);

    const calledNames = sandbox.calls.filter((c) => c.method === 'tools/call').map((c) => c.name);
    assert.ok(calledNames.indexOf('create_checkpoint') < calledNames.indexOf('patch_file'));
    assert.ok(calledNames.indexOf('git_branch') < calledNames.indexOf('patch_file'));

    const rbRes = await fetch(`${base}/api/lilyai/coding-agent/rollback`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({serverId: 'lily-sandbox', checkpointId: 'cp_001'}),
    });
    assert.equal(rbRes.status, 200);

    const delRes = await fetch(`${base}/api/mcp/servers/lily-sandbox`, {method: 'DELETE'});
    assert.equal(delRes.status, 200);
    assert.equal(sys.tools.list().some((t) => t.name === 'patch_file'), false);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    await sandbox.close();
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
});
