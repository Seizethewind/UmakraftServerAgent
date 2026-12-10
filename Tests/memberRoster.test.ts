import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {createLilyAiSystem, createRosterStore} from '../LilyAi/index.ts';
import type {ModelProvider} from '../LilyAi/ModelRouter/index.ts';

test('roster preserves immutable IDs across username changes and blocks duplicate trainerId', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lily-roster-'));
  const roster = createRosterStore({persistDir: dir});

  roster.recordIncomingMember({
    discordUserId: '111222333444555666',
    discordUsername: 'OldNick',
    guildId: '999888777666555444',
  });
  roster.linkSelf({
    discordUserId: '111222333444555666',
    trainerId: '777888999',
    ingameName: 'GoldShipFan',
    source: 'command',
  });

  const updated = roster.recordIncomingMember({
    discordUserId: '111222333444555666',
    discordUsername: 'NewNick',
  });
  assert.equal(updated.discordUsername, 'NewNick');
  assert.equal(updated.trainerId, '777888999');
  assert.equal(updated.ingameName, 'GoldShipFan');

  assert.throws(
    () =>
      roster.linkSelf({
        discordUserId: '222333444555666777',
        discordUsername: 'OtherUser',
        trainerId: '777888999',
      }),
    /already linked/i,
  );
  fs.rmSync(dir, {recursive: true, force: true});
});

test('LilyAi passive capture, /link + MCP IGN enrichment, speaker prompt card, and memberlist interaction', async () => {
  const sys = createLilyAiSystem();
  sys.tools.register({
    name: 'uma_trainer_profile',
    description: 'Fetch Umamusume trainer profile.',
    accessLevel: 'read',
    source: 'mcp',
    inputSchema: {type: 'object', properties: {trainer_id: {type: 'string'}}},
    execute: async (input) => ({
      trainer_id: input.trainer_id,
      trainer_name: 'OguriChamp',
    }),
  });

  const capturedPrompts: string[] = [];
  const spyProvider: ModelProvider = {
    id: 'mock-roster-llm',
    kind: 'external',
    modelName: 'spy-model',
    isAvailable: () => true,
    generate: async (input) => {
      capturedPrompts.push(input.conversationPlan?.systemPrompt ?? '');
      return {
        providerId: 'mock-roster-llm',
        modelName: 'spy-model',
        text: 'Hi trainer!',
      };
    },
  };
  sys.modelRouter.registerProvider(spyProvider);
  sys.modelRouter.setActiveProvider('mock-roster-llm');

  const linkRes = await sys.agent.processMessage({
    id: 'msg-1',
    channel: 'discord',
    senderId: '555000111222333444',
    senderName: 'TrainerAlice',
    conversationId: 'chan-99',
    text: '/link 987654321',
    timestamp: new Date().toISOString(),
    metadata: {guildId: '888000111222333444'},
  });
  assert.equal(linkRes.response.ok, true);
  assert.match(linkRes.response.replyText, /TrainerAlice/);
  assert.match(linkRes.response.replyText, /987654321/);
  assert.match(linkRes.response.replyText, /OguriChamp/);

  await sys.agent.processMessage({
    id: 'msg-2',
    channel: 'discord',
    senderId: '555000111222333444',
    senderName: 'AliceRenamed',
    conversationId: 'chan-99',
    text: 'hey Lily!',
    timestamp: new Date().toISOString(),
  });
  const latestPrompt = capturedPrompts[capturedPrompts.length - 1] ?? '';
  assert.match(latestPrompt, /\[Active Speaker Roster\]/);
  assert.match(latestPrompt, /AliceRenamed/);
  assert.match(latestPrompt, /987654321/);
  assert.match(latestPrompt, /OguriChamp/);

  const listRes = await sys.agent.processMessage({
    id: 'msg-3',
    channel: 'discord',
    senderId: '555000111222333444',
    senderName: 'AliceRenamed',
    conversationId: 'chan-99',
    text: 'memberlist',
    timestamp: new Date().toISOString(),
  });
  assert.equal(listRes.response.ok, true);
  assert.match(listRes.response.replyText, /AliceRenamed/);
  assert.match(listRes.response.replyText, /555000111222333444/);
  assert.match(listRes.response.replyText, /987654321/);
  assert.match(listRes.response.replyText, /OguriChamp/);
});
