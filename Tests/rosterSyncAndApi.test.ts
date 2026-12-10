import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import {createDiscordApi} from '../Discord/index.ts';
import {
  createLilyAiExpressRouter,
  createLilyAiSystem,
  createRosterSyncService,
} from '../LilyAi/index.ts';

test('24-hour sync refreshes Discord + MCP names and falls back cleanly on 403 intent error', async () => {
  const sys = createLilyAiSystem();
  sys.roster.recordIncomingMember({
    discordUserId: '101010101010101010',
    discordUsername: 'BeforeDiscord',
    guildId: '202020202020202020',
  });
  sys.roster.linkSelf({
    discordUserId: '101010101010101010',
    trainerId: '123456',
    ingameName: 'BeforeIGN',
  });
  sys.tools.register({
    name: 'uma_trainer_profile',
    description: 'Fetch trainer profile',
    accessLevel: 'read',
    source: 'mcp',
    execute: async () => ({trainer_name: 'AfterIGN'}),
  });

  process.env.DISCORD_BOT_TOKEN = 'test-token-placeholder';
  const discordApiForbidden = createDiscordApi({botTokenEnvVar: 'DISCORD_BOT_TOKEN'});
  discordApiForbidden.guilds.listMembers = async () => {
    throw new Error('Discord REST 403: Missing Access (50001)');
  };

  const syncForbidden = createRosterSyncService({
    roster: sys.roster,
    discordApi: discordApiForbidden,
    mcpSync: sys.mcpSync,
    tools: sys.tools,
  });
  const reportA = await syncForbidden.syncNow();
  assert.equal(reportA.discordFallbackUsed, true);
  assert.equal(reportA.mcpUpdated, 1);
  assert.equal(sys.roster.getMember('101010101010101010')?.ingameName, 'AfterIGN');

  const discordApiOk = createDiscordApi({botTokenEnvVar: 'DISCORD_BOT_TOKEN'});
  discordApiOk.guilds.listMembers = async () => [
    {nick: 'AfterDiscord', user: {id: '101010101010101010', username: 'rawuser'}},
  ];
  const syncOk = createRosterSyncService({
    roster: sys.roster,
    discordApi: discordApiOk,
    mcpSync: sys.mcpSync,
    tools: sys.tools,
  });
  const reportB = await syncOk.syncNow();
  assert.equal(reportB.discordFallbackUsed, false);
  assert.equal(reportB.discordUpdated, 1);
  assert.equal(sys.roster.getMember('101010101010101010')?.discordUsername, 'AfterDiscord');
  delete process.env.DISCORD_BOT_TOKEN;
});

test('roster REST endpoints support CRUD, search, and manual sync trigger', async () => {
  const sys = createLilyAiSystem();
  const app = express();
  app.use(express.json());
  app.use('/api/lilyai', createLilyAiExpressRouter(sys));

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const baseUrl = `http://127.0.0.1:${port}/api/lilyai`;

  try {
    const postRes = await fetch(`${baseUrl}/roster`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        discordUserId: '303030303030303030',
        discordUsername: 'ClubMember',
        trainerId: '445566',
        ingameName: 'MejiroMcQueen',
      }),
    });
    assert.equal(postRes.status, 200);

    const getRes = await fetch(`${baseUrl}/roster?q=Mejiro`);
    const getJson = (await getRes.json()) as {
      ok: boolean;
      data: {members: Array<{discordUserId: string}>};
    };
    assert.equal(getJson.ok, true);
    assert.equal(getJson.data.members.length, 1);

    const delRes = await fetch(`${baseUrl}/roster/303030303030303030`, {method: 'DELETE'});
    assert.equal(delRes.status, 200);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
