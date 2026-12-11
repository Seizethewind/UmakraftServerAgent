import assert from 'node:assert/strict';
import test from 'node:test';
import {createDiscordAdapter} from '../Discord/adapter.ts';
import {createDiscordApi} from '../Discord/api.ts';
import {createTelegramAdapter} from '../Telegram/adapter.ts';
import {createTelegramApi} from '../Telegram/api.ts';

const VALID_GIF_BASE64 = Buffer.from(
  'GIF89a\x01\x00\x01\x00\x80\x00\x00\xff\xff\xff\x00\x00\x00!\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;',
  'binary',
).toString('base64');

test('Discord and Telegram adapters upload local binary emotes and format systemized embeds', async () => {
  const prevDiscordToken = process.env.DISCORD_BOT_TOKEN;
  const prevTelegramToken = process.env.TELEGRAM_BOT_TOKEN;
  const prevFetch = globalThis.fetch;
  process.env.DISCORD_BOT_TOKEN = 'discord-test-token';
  process.env.TELEGRAM_BOT_TOKEN = 'telegram-test-token';

  const captured: Array<{url: string; isForm: boolean}> = [];
  try {
    globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
      captured.push({url: String(url), isForm: init?.body instanceof FormData});
      return new Response(JSON.stringify({ok: true, result: {message_id: 99}, id: '99'}), {
        status: 200,
        headers: {'Content-Type': 'application/json'},
      });
    }) as typeof fetch;

    const fakeRouter = {
      registerRoute: () => undefined,
      registerCapability: () => undefined,
      listRoutes: () => [],
      dispatch: async () => ({
        ok: true,
        channel: 'discord' as const,
        conversationId: '123456789012345678',
        replyText: 'Hii~ look at this!',
        embed: {title: 'Status', fields: [{label: 'State', value: 'Ready'}], footer: 'LilyAi'},
        attachments: [{
          id: 'em-1',
          source: 'emote' as const,
          mimeType: 'image/gif',
          url: '/api/lilyai/agent-profile/media/em-1',
          alt: 'Lily dance',
          mediaId: 'em-1',
        }],
      }),
    };

    const resolver = async () => ({buffer: Buffer.from(VALID_GIF_BASE64, 'base64'), mimeType: 'image/gif', filename: 'em-1.gif'});
    const discord = createDiscordAdapter({botTokenEnvVar: 'DISCORD_BOT_TOKEN'}, fakeRouter, createDiscordApi(), resolver);
    const dOut = await discord.handleEvent({
      messageId: '111111111111111111',
      channelId: '123456789012345678',
      authorId: '222222222222222222',
      content: 'hi',
      createdAt: new Date().toISOString(),
    });
    await discord.sendOutbound(dOut);

    const telegram = createTelegramAdapter({botTokenEnvVar: 'TELEGRAM_BOT_TOKEN'}, fakeRouter, createTelegramApi(), resolver);
    const tOut = await telegram.handleUpdate({
      updateId: 1,
      messageId: 44,
      chatId: '777777',
      fromUserId: '555555',
      text: 'hi',
      dateIso: new Date().toISOString(),
    });
    await telegram.sendOutbound(tOut);

    assert.equal(captured.length, 2);
    assert.ok(captured[0]!.url.includes('discord.com'));
    assert.equal(captured[0]!.isForm, true);
    assert.ok(captured[1]!.url.includes('sendAnimation'));
    assert.equal(captured[1]!.isForm, true);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevDiscordToken !== undefined) process.env.DISCORD_BOT_TOKEN = prevDiscordToken; else delete process.env.DISCORD_BOT_TOKEN;
    if (prevTelegramToken !== undefined) process.env.TELEGRAM_BOT_TOKEN = prevTelegramToken; else delete process.env.TELEGRAM_BOT_TOKEN;
  }
});
