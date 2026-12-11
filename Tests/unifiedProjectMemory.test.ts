import assert from 'node:assert/strict';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {prepareAuthorizedLlmTools} from '../LilyAi/agentToolWiring.ts';
import {createGatewayExpressRouter} from '../LilyAi/Gateway/index.ts';
import {prepareGatewayTools} from '../LilyAi/Gateway/toolBridge.ts';
import {
  createLilyAiExpressRouter,
  createLilyAiSystem,
  createMemoryStore,
  createProjectBlueprintStore,
  scrubMemorySecrets,
} from '../LilyAi/index.ts';

test('categorized MemoryStore scrubs secrets and enforces sender isolation for personal facts', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lily-mem-cat-'));
  try {
    const store = createMemoryStore({persistDir: dir});
    const scrubbed = scrubMemorySecrets('Using Bearer secret_token_1234567890 and postgresql://user:pass@host/db');
    assert.equal(scrubbed.includes('secret_token_1234567890'), false);
    assert.equal(scrubbed.includes('postgresql://user:pass'), false);

    store.rememberFact('tg_pref', 'Likes short status pings', {category: 'telegram', senderId: 'tg-u1', visibility: 'personal'});
    store.rememberFact('dc_rule', 'Use #dev-ops channel', {category: 'discord', senderId: 'dc-u2', visibility: 'shared'});
    store.rememberFact('coding_fix', 'Patched drizzle pooler', {category: 'coding_agent', projectId: 'lilysandbox', visibility: 'operator'});

    const tgSelf = store.recallFacts(undefined, {categories: ['telegram'], senderId: 'tg-u1', allowOperator: false});
    assert.equal(tgSelf.length, 1);
    const tgOther = store.recallFacts(undefined, {categories: ['telegram'], senderId: 'tg-u9', allowOperator: false});
    assert.equal(tgOther.length, 0);

    const memberAll = store.recallFacts(undefined, {allowOperator: false});
    assert.equal(memberAll.some((f) => f.category === 'coding_agent'), false);
    assert.equal(memberAll.some((f) => f.key === 'dc_rule'), true);

    const opCoding = store.recallFacts(undefined, {categories: ['coding_agent'], projectId: 'lilysandbox', allowOperator: true});
    assert.equal(opCoding.length, 1);
    assert.equal(opCoding[0].value, 'Patched drizzle pooler');
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});

test('ProjectBlueprintStore persists blueprints, memory entries, and confirmation-gated proposals', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lily-bp-'));
  try {
    const store = createProjectBlueprintStore({persistDir: dir});
    const bp = store.upsertBlueprint('LilySandbox', {
      title: 'LilySandbox',
      stack: 'TypeScript + Express',
      architecture: 'Modular MCP tools',
      conventions: 'Max 200 lines per file',
    });
    assert.equal(bp.projectId, 'lilysandbox');
    assert.equal(bp.version, 1);

    const withProposal = store.proposeBlueprintUpdate('lilysandbox', {
      summary: 'Updated sandbox with Neon persistence',
      reason: 'Coding task added Neon tables',
      sourceTaskId: 'task-1',
    });
    assert.ok(withProposal.pendingProposal);
    assert.equal(withProposal.summary, '');

    const approved = store.resolveBlueprintProposal('lilysandbox', 'approve');
    assert.equal(approved?.pendingProposal, null);
    assert.equal(approved?.summary, 'Updated sandbox with Neon persistence');
    assert.equal(approved?.version, 2);

    store.addMemoryEntry({projectId: 'lilysandbox', category: 'coding_agent', title: 'Fix build', summary: 'Fixed TS error', verifiedOutcome: 'tsc ok'});
    const reloaded = createProjectBlueprintStore({persistDir: dir});
    assert.equal(reloaded.getBlueprint('lilysandbox')?.version, 2);
    assert.equal(reloaded.searchMemoryEntries({query: 'TS error', projectId: 'lilysandbox'}).length, 1);
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});

test('Discord/Telegram owners & operators and /v1 read API keys get read access while regular members are blocked', async () => {
  const prevOwners = process.env.DISCORD_OWNER_IDS;
  const prevOps = process.env.LILYAI_OPERATOR_IDS;
  process.env.DISCORD_OWNER_IDS = 'owner-1';
  process.env.LILYAI_OPERATOR_IDS = 'op-1';
  try {
    const sys = createLilyAiSystem();
    sys.roles.setPermissionMode('strict');
    sys.projectMemory.upsertBlueprint('lilysandbox', {title: 'LilySandbox', stack: 'Node + TS', summary: 'Sandbox server'});
    sys.projectMemory.addMemoryEntry({projectId: 'lilysandbox', category: 'coding_agent', title: 'Run #1', summary: 'Fixed SSE parser'});

    const ownerRole = sys.roles.resolveRole({id: '1', channel: 'discord', senderId: 'owner-1', conversationId: 'c1', text: 'hi', timestamp: new Date().toISOString()});
    const opRole = sys.roles.resolveRole({id: '2', channel: 'telegram', senderId: 'op-1', conversationId: 'c2', text: 'hi', timestamp: new Date().toISOString()});
    const memberRole = sys.roles.resolveRole({id: '3', channel: 'discord', senderId: 'user-99', conversationId: 'c1', text: 'hi', timestamp: new Date().toISOString()});

    const ownerTools = await prepareAuthorizedLlmTools(sys.tools, ownerRole);
    const opTools = await prepareAuthorizedLlmTools(sys.tools, opRole);
    const memberTools = await prepareAuthorizedLlmTools(sys.tools, memberRole);

    assert.ok(ownerTools.declarations.some((t) => t.name === 'project_blueprint_read'));
    assert.ok(opTools.declarations.some((t) => t.name === 'project_memory_recall'));
    assert.ok(opTools.declarations.some((t) => t.name === 'coding_history_read'));
    assert.equal(memberTools.declarations.some((t) => t.name === 'project_blueprint_read'), false);
    assert.equal(memberTools.declarations.some((t) => t.name === 'coding_history_read'), false);

    const memberExec = await sys.tools.execute('project_blueprint_read', {projectId: 'lilysandbox'}, {channel: 'discord', senderId: 'user-99', conversationId: 'c1'});
    assert.equal((memberExec.output as {error?: string}).error?.includes('Owner or operator'), true);

    const gwReadTools = await prepareGatewayTools({
      key: {id: 'k1', name: 'ReadClient', prefix: 'lily-r', scope: 'read', injectKnowledge: true, allowTools: true},
      tools: sys.tools,
    });
    assert.ok(gwReadTools.declarations.some((t) => t.name === 'project_blueprint_read'));
    assert.ok(gwReadTools.declarations.some((t) => t.name === 'coding_history_read'));
    assert.equal(gwReadTools.declarations.some((t) => t.name === 'memory_remember'), false);
  } finally {
    if (prevOwners === undefined) delete process.env.DISCORD_OWNER_IDS; else process.env.DISCORD_OWNER_IDS = prevOwners;
    if (prevOps === undefined) delete process.env.LILYAI_OPERATOR_IDS; else process.env.LILYAI_OPERATOR_IDS = prevOps;
  }
});

test('Coding Agent auto-logs Project Memory + queues Blueprint proposal and HTTP memory routes serve UI', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lily-mem-http-'));
  const mcpSrv = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const rpc = JSON.parse(raw) as {id: string; method: string; params?: {name?: string}};
      const send = (result: unknown) => { res.writeHead(200, {'Content-Type': 'application/json'}); res.end(JSON.stringify({jsonrpc: '2.0', id: rpc.id, result})); };
      if (rpc.method === 'initialize') return send({protocolVersion: '2025-03-26', serverInfo: {name: 'RepoBox'}});
      if (rpc.method === 'tools/list') {
        return send({tools: [{name: 'patch_file', inputSchema: {type: 'object', properties: {}}}, {name: 'git_status', inputSchema: {type: 'object', properties: {}}}, {name: 'list_files', inputSchema: {type: 'object', properties: {}}}]});
      }
      if (rpc.params?.name === 'git_status') return send({content: [{type: 'text', text: JSON.stringify({branch: 'agent/fix'})}]});
      if (rpc.params?.name === 'list_files') return send({content: [{type: 'text', text: 'src/app.ts'}]});
      return send({content: [{type: 'text', text: 'Patched ok'}]});
    });
  });
  await new Promise<void>((r) => mcpSrv.listen(0, '127.0.0.1', () => r()));
  const port = (mcpSrv.address() as {port: number}).port;

  let httpSrv: http.Server | undefined;
  try {
    const sys = createLilyAiSystem({persistDir: dir});
    let turn = 0;
    sys.modelRouter.registerProvider({
      id: 'mock-agent', modelName: 'mock-agent-1', kind: 'external', isAvailable: () => true,
      generate: async () => (++turn === 1
        ? {providerId: 'mock-agent', modelName: 'mock-agent-1', text: '', toolCalls: [{id: 'c1', name: 'patch_file', arguments: {}}]}
        : {providerId: 'mock-agent', modelName: 'mock-agent-1', text: 'Implemented feature cleanly.'}),
    });
    sys.modelRouter.setActiveProvider('mock-agent');
    sys.mcp.registerServer({id: 'repobox', name: 'RepoBox', transport: 'streamable-http', endpoint: `http://127.0.0.1:${port}/mcp`});
    await sys.mcpSync.syncServer('repobox');

    const app = express();
    app.use(express.json());
    app.use('/api/lilyai', createLilyAiExpressRouter(sys));
    app.use('/v1', createGatewayExpressRouter(sys));
    httpSrv = await new Promise<http.Server>((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
    const base = `http://127.0.0.1:${(httpSrv.address() as {port: number}).port}/api/lilyai`;

    const runRes = await fetch(`${base}/coding-agent/run`, {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({serverId: 'repobox', objective: 'Update src/app.ts'}),
    });
    assert.equal(runRes.status, 200);
    await runRes.text();

    const uniRes = await fetch(`${base}/memory/unified?category=coding_agent&projectId=repobox`);
    const uni = (await uniRes.json()) as {data: {projectEntries: Array<{title: string}>; blueprints: Array<{projectId: string; pendingProposal: unknown}>}};
    assert.equal(uni.data.projectEntries.length, 1);
    assert.ok(uni.data.blueprints.find((b) => b.projectId === 'repobox')?.pendingProposal);

    const approveRes = await fetch(`${base}/projects/blueprints/repobox/proposal`, {
      method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({action: 'approve'}),
    });
    assert.equal(approveRes.status, 200);
    const searchRes = await fetch(`${base}/persistence/search?q=Implemented&category=coding_agent&projectId=repobox`);
    const searchJson = (await searchRes.json()) as {data: {hits: Array<{source: string}>}};
    assert.ok(searchJson.data.hits.some((h) => h.source === 'project_memory'));
  } finally {
    httpSrv?.closeAllConnections?.();
    mcpSrv.closeAllConnections?.();
    if (httpSrv) await new Promise<void>((r) => httpSrv!.close(() => r()));
    await new Promise<void>((r) => mcpSrv.close(() => r()));
    fs.rmSync(dir, {recursive: true, force: true});
  }
});
