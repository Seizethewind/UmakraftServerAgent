import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import test from 'node:test';
import {prepareAuthorizedLlmTools} from '../LilyAi/agentToolWiring.ts';
import {
  createLilyAiExpressRouter,
  createLilyAiSystem,
  createPersonalityManager,
  resolveTaskRoleForTurn,
} from '../LilyAi/index.ts';
import {createRoleManager} from '../LilyAi/Role/index.ts';
import {createToolRegistry} from '../Tools/index.ts';

test('resolveTaskRoleForTurn swaps to specialist roles, respects custom roles, and auto-reverts on casual chat', () => {
  const pm = createPersonalityManager();
  pm.upsertTaskRole({
    id: 'raid-planner',
    name: 'Raid Planner',
    roleTitle: 'Club Tournament Coordinator',
    tone: 'concise',
    toolGroups: ['ops', 'roster'],
    triggerKeywords: ['raid', 'tournament', 'matchup'],
  });

  const coderRes = resolveTaskRoleForTurn({
    messageText: 'Debug the TypeScript error and architecture in httpRouter.ts',
    profiles: pm.listProfiles(),
    defaultProfileId: pm.getActiveProfileId(),
    autoSwapEnabled: true,
  });
  assert.equal(coderRes.profile.id, 'coder');
  assert.equal(coderRes.autoSwapped, true);

  const researchRes = resolveTaskRoleForTurn({
    messageText: 'Research the latest citation docs and compare approaches',
    profiles: pm.listProfiles(),
    defaultProfileId: pm.getActiveProfileId(),
    autoSwapEnabled: true,
  });
  assert.equal(researchRes.profile.id, 'researcher');

  const customRes = resolveTaskRoleForTurn({
    messageText: 'Plan our club tournament matchup lineup',
    profiles: pm.listProfiles(),
    defaultProfileId: pm.getActiveProfileId(),
    autoSwapEnabled: true,
  });
  assert.equal(customRes.profile.id, 'raid-planner');

  const casualRes = resolveTaskRoleForTurn({
    messageText: 'Hey Lily!',
    profiles: pm.listProfiles(),
    defaultProfileId: 'coder',
    autoSwapEnabled: true,
  });
  assert.equal(casualRes.profile.id, 'lily');
  assert.equal(casualRes.autoSwapped, true);

  pm.setAutoSwapEnabled(false);
  const pinnedRes = resolveTaskRoleForTurn({
    messageText: 'Hey Lily!',
    profiles: pm.listProfiles(),
    defaultProfileId: 'researcher',
    autoSwapEnabled: pm.isAutoSwapEnabled(),
  });
  assert.equal(pinnedRes.profile.id, 'researcher');
  assert.equal(pinnedRes.autoSwapped, false);
});

test('prepareAuthorizedLlmTools focuses specialist tools while never escalating caller permissions', async () => {
  const tools = createToolRegistry();
  tools.register({name: 'memory_recall', description: 'Read memory', accessLevel: 'read', source: 'local', execute: async () => ({})});
  tools.register({name: 'web.search', description: 'Search web', accessLevel: 'read', source: 'local', execute: async () => ({})});
  tools.register({name: 'project_blueprint_read', description: 'Read blueprint', accessLevel: 'read', source: 'local', execute: async () => ({})});
  tools.register({name: 'mcp_patch_file', description: 'Write file', accessLevel: 'write', source: 'mcp', execute: async () => ({})});

  const roles = createRoleManager({permissionMode: 'strict'});
  const memberRole = roles.resolveRole({id: 'm1', channel: 'discord', senderId: 'regular-member', conversationId: 'c1', text: 'debug code', timestamp: new Date().toISOString()});
  const ownerRole = roles.resolveRole({id: 'm2', channel: 'http', senderId: 'workspace-user', conversationId: 'c2', text: 'debug code', timestamp: new Date().toISOString()});

  const memberCoderTools = await prepareAuthorizedLlmTools(tools, memberRole, undefined, ['coding_mcp', 'project_read', 'memory']);
  const memberNames = Array.from(memberCoderTools.registryNameByLlmName.values());
  assert.equal(memberNames.includes('mcp_patch_file'), false);
  assert.equal(memberNames.includes('project_blueprint_read'), false);
  assert.equal(memberNames.includes('memory_recall'), true);

  const ownerCoderTools = await prepareAuthorizedLlmTools(tools, ownerRole, undefined, ['coding_mcp', 'project_read', 'memory']);
  const ownerNames = Array.from(ownerCoderTools.registryNameByLlmName.values());
  assert.equal(ownerNames[0], 'mcp_patch_file');
  assert.equal(ownerNames[1], 'project_blueprint_read');
  assert.ok(ownerNames.indexOf('memory_recall') < ownerNames.indexOf('web.search'));
});

test('AgentCore swaps task role per turn without mutating baseline profile and supports HTTP role CRUD + simulator', async () => {
  const prevDb = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;

  try {
    const lily = createLilyAiSystem();
    const codeTurn = await lily.agent.processMessage({
      id: 'tr1', channel: 'http', senderId: 'workspace-user', conversationId: 'c-role',
      text: 'Help debug this TypeScript endpoint schema bug', timestamp: new Date().toISOString(),
    });
    assert.equal(codeTurn.trace.profileId, 'coder');
    assert.equal(codeTurn.trace.autoSwapped, true);
    assert.equal(lily.personality.getActiveProfileId(), 'lily');

    const casualTurn = await lily.agent.processMessage({
      id: 'tr2', channel: 'http', senderId: 'workspace-user', conversationId: 'c-role',
      text: 'Thanks!', timestamp: new Date().toISOString(),
    });
    assert.equal(casualTurn.trace.profileId, 'lily');

    const app = express();
    app.use(express.json());
    app.use('/api/lilyai', createLilyAiExpressRouter({
      agent: lily.agent, router: lily.router, roles: lily.roles, topics: lily.topics,
      memory: lily.memory, personality: lily.personality, tasks: lily.tasks,
      knowledge: lily.knowledge, learning: lily.learning, behavior: lily.behavior, modelRouter: lily.modelRouter,
    }));

    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const port = (server.address() as {port: number}).port;

    try {
      const createRes = await fetch(`http://127.0.0.1:${port}/api/lilyai/roles/task`, {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({name: 'QA Lead', roleTitle: 'Test Engineer', tone: 'technical', toolGroups: ['coding_mcp', 'tasks'], triggerKeywords: ['qa', 'regression']}),
      });
      assert.equal(createRes.status, 200);
      const created = (await createRes.json()) as {data: {id: string}};
      assert.equal(created.data.id, 'qa-lead');

      const simRes = await fetch(`http://127.0.0.1:${port}/api/lilyai/roles/task/simulate`, {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({text: 'Run regression qa checks'}),
      });
      const simJson = (await simRes.json()) as {data: {profile: {id: string}}};
      assert.equal(simJson.data.profile.id, 'qa-lead');

      const delBuiltIn = await fetch(`http://127.0.0.1:${port}/api/lilyai/roles/task/coder`, {method: 'DELETE'});
      assert.equal(delBuiltIn.status, 400);

      const delCustom = await fetch(`http://127.0.0.1:${port}/api/lilyai/roles/task/qa-lead`, {method: 'DELETE'});
      assert.equal(delCustom.status, 200);
    } finally {
      server.close();
    }
  } finally {
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
  }
});
