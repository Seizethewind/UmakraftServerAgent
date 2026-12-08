import assert from 'node:assert/strict';
import test from 'node:test';
import {extractDiscordInboundEvent} from '../Discord/gatewayHelpers.ts';

const BOT_ID = '1552885521498378262';

test('extractDiscordInboundEvent accepts direct messages and strips nothing', () => {
  const event = extractDiscordInboundEvent(
    {
      id: 'm1',
      channel_id: 'dm1',
      content: 'hello lily',
      author: {id: 'u1', bot: false},
    },
    BOT_ID,
  );
  assert.ok(event);
  assert.equal(event.channelId, 'dm1');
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
