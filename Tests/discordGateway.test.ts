import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createBoundedIdTracker,
  extractDiscordInboundEvent,
} from '../Discord/gatewayHelpers.ts';
import {shouldAutoStartChannels} from '../Frontend/deploymentRuntime.ts';
import {createInboundDeduper} from '../LilyAi/Database/neonDedupe.ts';

const BOT_ID = '1552885521498378262';

test('extractDiscordInboundEvent accepts direct messages and captures authorName', () => {
  const event = extractDiscordInboundEvent(
    {
      id: 'm1',
      channel_id: 'dm1',
      content: 'hello lily',
      author: {id: 'u1', username: 'alice_dev', global_name: 'Alice', bot: false},
    },
    BOT_ID,
  );
  assert.ok(event);
  assert.equal(event.channelId, 'dm1');
  assert.equal(event.authorName, 'Alice');
  assert.equal(event.content, 'hello lily');
});

test('extractDiscordInboundEvent ignores bots, self messages, and unmentioned guild chatter', () => {
  assert.equal(
    extractDiscordInboundEvent(
      {
        id: 'm2',
        channel_id: 'c1',
        guild_id: 'g1',
        content: 'random message',
        author: {id: 'u1', bot: false},
      },
      BOT_ID,
    ),
    null,
  );
  assert.equal(
    extractDiscordInboundEvent(
      {
        id: 'm3',
        channel_id: 'dm1',
        content: 'bot loop',
        author: {id: 'b1', bot: true},
      },
      BOT_ID,
    ),
    null,
  );
  assert.equal(
    extractDiscordInboundEvent(
      {
        id: 'm4',
        channel_id: 'dm1',
        content: 'self msg',
        author: {id: BOT_ID, bot: false},
      },
      BOT_ID,
    ),
    null,
  );
});

test('extractDiscordInboundEvent strips guild bot mentions and !lily prefixes', () => {
  const mentioned = extractDiscordInboundEvent(
    {
      id: 'm5',
      channel_id: 'c1',
      guild_id: 'g1',
      content: `<@!${BOT_ID}> /status`,
      author: {id: 'u1', bot: false},
    },
    BOT_ID,
  );
  assert.ok(mentioned);
  assert.equal(mentioned.content, '/status');

  const prefixed = extractDiscordInboundEvent(
    {
      id: 'm6',
      channel_id: 'c1',
      guild_id: 'g1',
      content: '!lily summarize today',
      author: {id: 'u1', bot: false},
    },
    BOT_ID,
  );
  assert.ok(prefixed);
  assert.equal(prefixed.content, 'summarize today');
});

test('inbound dedupers and dev channel gate prevent duplicate bot replies', async () => {
  const track = createBoundedIdTracker(2);
  assert.equal(track('m1'), true);
  assert.equal(track('m1'), false);
  assert.equal(track('m2'), true);
  assert.equal(track('m3'), true);
  assert.equal(track('m1'), true);

  const claimed = new Set<string>();
  const mockBundle = {
    sql: {
      query: async (_sql: string, params?: unknown[]) => {
        const key = String(params?.[0] ?? '');
        if (claimed.has(key)) return [];
        claimed.add(key);
        return [{dedupe_key: key}];
      },
    },
  };
  const deduperA = createInboundDeduper(() => mockBundle as never);
  const deduperB = createInboundDeduper(() => mockBundle as never);
  assert.equal(await deduperA('discord:999'), true);
  assert.equal(await deduperB('discord:999'), false);

  assert.equal(shouldAutoStartChannels(false, {}), false);
  assert.equal(shouldAutoStartChannels(false, {AUTO_START_CHANNELS: 'true'}), true);
  assert.equal(shouldAutoStartChannels(true, {}), true);
  assert.equal(shouldAutoStartChannels(true, {AUTO_START_CHANNELS: 'false'}), false);
});
