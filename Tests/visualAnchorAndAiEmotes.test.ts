import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import test from 'node:test';
import {
  buildAnchoredEmotionPrompt,
  createAgentProfileStore,
  DEFAULT_LILY_AVATAR_PUBLIC_URL,
  DEFAULT_VISUAL_APPEARANCE_LOCK,
  generateAnchoredEmoteDraft,
  parseAndValidateImageUpload,
  resolveImageEndpoints,
} from '../LilyAi/AgentProfile/index.ts';
import {createLilyAiExpressRouter, createLilyAiSystem} from '../LilyAi/index.ts';

const SAMPLE_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

test('AgentProfileStore defaults to Lily artwork anchor, circle badge frame, and switches cleanly between default, custom, and svg', () => {
  const store = createAgentProfileStore();
  const initial = store.getProfile();
  assert.equal(initial.avatarMode, 'default');
  assert.equal(initial.avatarFrame, 'circle');
  assert.ok(initial.appearanceLock.includes('pastel sakura-pink twin-tails'));
  assert.equal(store.getEffectiveAvatarUrl(), DEFAULT_LILY_AVATAR_PUBLIC_URL);

  const defaultAnchor = store.getAnchorImage();
  assert.ok(defaultAnchor);
  assert.equal(defaultAnchor.source, 'default');
  assert.equal(defaultAnchor.mimeType, 'image/png');
  assert.ok(defaultAnchor.buffer.length > 100);

  const resolvedDefault = store.resolvePortraitForEmotion('happy');
  assert.ok(resolvedDefault);
  assert.equal(resolvedDefault.mediaUrl, DEFAULT_LILY_AVATAR_PUBLIC_URL);

  const customPng = parseAndValidateImageUpload({dataBase64: SAMPLE_PNG_B64});
  store.setAvatar(customPng);
  assert.equal(store.getProfile().avatarMode, 'custom');
  assert.equal(store.getAnchorImage()?.source, 'custom');

  store.clearAvatar();
  assert.equal(store.getProfile().avatarMode, 'svg');
  assert.equal(store.getEffectiveAvatarUrl(), null);
  assert.equal(store.resolvePortraitForEmotion('happy'), null);

  store.useDefaultAvatar();
  assert.equal(store.getProfile().avatarMode, 'default');
  assert.equal(store.getEffectiveAvatarUrl(), DEFAULT_LILY_AVATAR_PUBLIC_URL);
});

test('resolveImageEndpoints normalizes LLM_BASE_URL and generateAnchoredEmoteDraft sends anchor + lock to /images/edits with /images/generations fallback', async () => {
  const resolved = resolveImageEndpoints('https://router.example.com/v1/chat/completions');
  assert.ok(resolved);
  assert.equal(resolved.editsUrl, 'https://router.example.com/v1/images/edits');
  assert.equal(resolved.generationsUrl, 'https://router.example.com/v1/images/generations');
  assert.equal(resolveImageEndpoints('http://insecure.example.com/v1'), null);

  const prompt = buildAnchoredEmotionPrompt({emotion: 'playful', appearanceLock: DEFAULT_VISUAL_APPEARANCE_LOCK});
  assert.ok(prompt.includes('white 5-petal lily flower hairpin'));
  assert.ok(prompt.includes('playful'));

  const prevUrl = process.env.LLM_BASE_URL;
  const prevKey = process.env.LLM_API_KEY;
  process.env.LLM_BASE_URL = 'https://router.example.com/v1/chat/completions';
  process.env.LLM_API_KEY = 'test-key-123';

  try {
    const calls: Array<{url: string; hasFormData: boolean}> = [];
    const store = createAgentProfileStore();
    const draft = await generateAnchoredEmoteDraft({
      emotion: 'happy',
      appearanceLock: store.getProfile().appearanceLock,
      modelOverride: 'gpt-image-1',
      anchor: store.getAnchorImage(),
      fetchImpl: async (input, init) => {
        const url = String(input);
        calls.push({url, hasFormData: init?.body instanceof FormData});
        if (url.endsWith('/images/edits')) {
          assert.ok(init?.body instanceof FormData);
          const form = init.body as FormData;
          assert.ok(String(form.get('prompt')).includes('pastel sakura-pink twin-tails'));
          assert.ok(form.get('image') instanceof Blob);
          return new Response(JSON.stringify({data: [{b64_json: SAMPLE_PNG_B64}]}), {
            status: 200,
            headers: {'Content-Type': 'application/json'},
          });
        }
        throw new Error(`Unexpected URL ${url}`);
      },
    });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].hasFormData, true);
    assert.equal(draft.emotion, 'happy');
    assert.equal(draft.mimeType, 'image/png');
    assert.equal(draft.modelUsed, 'gpt-image-1');

    // Verify 404 fallback to /images/generations
    const fallbackCalls: string[] = [];
    const fallbackDraft = await generateAnchoredEmoteDraft({
      emotion: 'sad',
      anchor: store.getAnchorImage(),
      fetchImpl: async (input) => {
        const url = String(input);
        fallbackCalls.push(url);
        if (url.endsWith('/images/edits')) {
          return new Response(JSON.stringify({error: {message: 'Not found'}}), {status: 404});
        }
        return new Response(JSON.stringify({data: [{b64_json: SAMPLE_PNG_B64}]}), {status: 200});
      },
    });
    assert.deepEqual(fallbackCalls, [
      'https://router.example.com/v1/images/edits',
      'https://router.example.com/v1/images/generations',
    ]);
    assert.equal(fallbackDraft.emotion, 'sad');
  } finally {
    if (prevUrl !== undefined) process.env.LLM_BASE_URL = prevUrl;
    else delete process.env.LLM_BASE_URL;
    if (prevKey !== undefined) process.env.LLM_API_KEY = prevKey;
    else delete process.env.LLM_API_KEY;
  }
});

test('HTTP routes persist avatarFrame, appearanceLock, default avatar restore, and AI-sourced approved emotes', async () => {
  const prevDb = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  try {
    const lily = createLilyAiSystem();
    const app = express();
    app.use(express.json({limit: '4mb'}));
    app.use('/api/lilyai', createLilyAiExpressRouter(lily));
    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const port = (server.address() as {port: number}).port;
    const base = `http://127.0.0.1:${port}/api/lilyai`;

    try {
      const getInit = await fetch(`${base}/agent-profile`);
      const initJson = (await getInit.json()) as {data: {avatarUrl: string; profile: {avatarMode: string; avatarFrame: string}}};
      assert.equal(initJson.data.avatarUrl, DEFAULT_LILY_AVATAR_PUBLIC_URL);
      assert.equal(initJson.data.profile.avatarMode, 'default');
      assert.equal(initJson.data.profile.avatarFrame, 'circle');

      const putRes = await fetch(`${base}/agent-profile`, {
        method: 'PUT',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({avatarFrame: 'square', appearanceLock: 'Custom Lily lock description'}),
      });
      const putJson = (await putRes.json()) as {data: {profile: {avatarFrame: string; appearanceLock: string}}};
      assert.equal(putJson.data.profile.avatarFrame, 'square');
      assert.equal(putJson.data.profile.appearanceLock, 'Custom Lily lock description');

      const saveAiEmote = await fetch(`${base}/agent-profile/emotes`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({emotion: 'playful', label: 'AI Wink', dataBase64: SAMPLE_PNG_B64, source: 'ai'}),
      });
      assert.equal(saveAiEmote.status, 201);
      const savedJson = (await saveAiEmote.json()) as {data: {source: string}};
      assert.equal(savedJson.data.source, 'ai');

      const toSvg = await fetch(`${base}/agent-profile/avatar`, {method: 'DELETE'});
      assert.equal(toSvg.status, 200);
      const backDefault = await fetch(`${base}/agent-profile/avatar/default`, {method: 'POST'});
      const defaultJson = (await backDefault.json()) as {data: {avatarUrl: string; profile: {avatarMode: string}}};
      assert.equal(defaultJson.data.avatarUrl, DEFAULT_LILY_AVATAR_PUBLIC_URL);
      assert.equal(defaultJson.data.profile.avatarMode, 'default');
    } finally {
      server.close();
    }
  } finally {
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
  }
});
