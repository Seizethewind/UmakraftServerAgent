import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import test from 'node:test';
import {createLilyAiExpressRouter, createLilyAiSystem} from '../LilyAi/index.ts';
import {validateSafeHttpsImageUrl} from '../LilyAi/AgentProfile/index.ts';

const VALID_PNG_BASE64 = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41,
  0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
  0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]).toString('base64');

const VALID_GIF_BASE64 = Buffer.from(
  'GIF89a\x01\x00\x01\x00\x80\x00\x00\xff\xff\xff\x00\x00\x00!\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;',
  'binary',
).toString('base64');

test('lily_attach_image attaches EmotePool, AI-generated, and validated HTTPS images with embeds and HTTP streaming', async () => {
  const prevDb = process.env.DATABASE_URL;
  const prevUrl = process.env.LLM_BASE_URL;
  const prevKey = process.env.LLM_API_KEY;
  const prevFetch = globalThis.fetch;
  delete process.env.DATABASE_URL;
  process.env.LLM_BASE_URL = 'https://mock-llm.example.com/v1';
  process.env.LLM_API_KEY = 'test-key';

  try {
    assert.equal(validateSafeHttpsImageUrl('https://cdn.example.com/lily.png'), 'https://cdn.example.com/lily.png');
    assert.throws(() => validateSafeHttpsImageUrl('http://cdn.example.com/a.png'), /https/i);
    assert.throws(() => validateSafeHttpsImageUrl('https://127.0.0.1/a.png'), /local|private/i);
    assert.throws(() => validateSafeHttpsImageUrl('https://192.168.1.5/a.png'), /local|private/i);

    const lily = createLilyAiSystem();
    lily.agentProfile.addEmote('excited', {mimeType: 'image/gif', dataBase64: VALID_GIF_BASE64, byteSize: 45}, 'Lily Sparkle');

    globalThis.fetch = (async (url: string | URL) => {
      if (String(url).includes('/images/')) {
        return new Response(JSON.stringify({data: [{b64_json: VALID_PNG_BASE64}]}), {
          status: 200,
          headers: {'Content-Type': 'application/json'},
        });
      }
      return new Response('{}', {status: 404});
    }) as typeof fetch;

    let step = 0;
    lily.modelRouter.registerProvider({
      id: 'mock-img-llm',
      kind: 'external',
      modelName: 'mock-img',
      isAvailable: () => true,
      generate: async () => {
        step += 1;
        if (step === 1) {
          return {
            text: '',
            providerId: 'mock-img-llm',
            modelName: 'mock-img',
            toolCalls: [
              {
                id: 'img-1',
                name: 'lily_attach_image',
                arguments: {
                  source: 'emote',
                  emotion: 'excited',
                  caption: 'Yay!!',
                  embedTitle: 'Celebration Card',
                  embedFields: [{label: 'Mood', value: 'Excited', inline: true}],
                },
              },
              {
                id: 'img-2',
                name: 'lily_attach_image',
                arguments: {source: 'generate', prompt: 'Lily holding a coffee cup', emotion: 'happy'},
              },
            ],
          };
        }
        return {text: 'Woohoo~ here you go!!', providerId: 'mock-img-llm', modelName: 'mock-img'};
      },
    });
    lily.modelRouter.setActiveProvider('mock-img-llm');

    const res = await lily.agent.processMessage({
      id: 'img-turn-1',
      channel: 'http',
      senderId: 'workspace-user',
      conversationId: 'workspace-http',
      text: 'Celebrate with me and draw coffee!',
      timestamp: new Date().toISOString(),
    });

    assert.equal(res.response.attachments?.length, 2);
    assert.equal(res.response.attachments![0]!.source, 'emote');
    assert.equal(res.response.attachments![0]!.mimeType, 'image/gif');
    assert.equal(res.response.attachments![1]!.source, 'generated');
    assert.equal(res.response.embed?.title, 'Celebration Card');
    assert.match(res.response.embed?.footer ?? '', /Lily/);

    const urlResult = await lily.mediaService.attachImage({
      source: 'url',
      url: 'https://cdn.example.com/banners/lily.webp',
      caption: 'External card',
    });
    assert.equal(urlResult.attachment.source, 'url');
    assert.equal(urlResult.attachment.mimeType, 'image/webp');

    const app = express();
    app.use('/api/lilyai', createLilyAiExpressRouter(lily));
    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const port = (server.address() as {port: number}).port;
    try {
      const genMediaId = res.response.attachments![1]!.mediaId!;
      const streamed = await prevFetch(`http://127.0.0.1:${port}/api/lilyai/agent-profile/media/${encodeURIComponent(genMediaId)}`);
      assert.equal(streamed.status, 200);
      assert.equal(streamed.headers.get('content-type'), 'image/png');
    } finally {
      server.close();
    }
  } finally {
    globalThis.fetch = prevFetch;
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
    if (prevUrl !== undefined) process.env.LLM_BASE_URL = prevUrl; else delete process.env.LLM_BASE_URL;
    if (prevKey !== undefined) process.env.LLM_API_KEY = prevKey; else delete process.env.LLM_API_KEY;
  }
});
