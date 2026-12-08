import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EMBEDDING_DIMENSIONS,
  embedText,
  fitEmbeddingDimensions,
  probeEmbeddingStatus,
  resolveRouterEmbeddingEndpoint,
  toVectorLiteral,
} from '../LilyAi/Database/index.ts';

test('resolveRouterEmbeddingEndpoint normalizes base and chat URLs', () => {
  assert.equal(
    resolveRouterEmbeddingEndpoint('https://router.example.com/v1'),
    'https://router.example.com/v1/embeddings',
  );
  assert.equal(
    resolveRouterEmbeddingEndpoint('https://router.example.com/v1/chat/completions/'),
    'https://router.example.com/v1/embeddings',
  );
  assert.equal(
    resolveRouterEmbeddingEndpoint('http://127.0.0.1:4000/v1'),
    'http://127.0.0.1:4000/v1/embeddings',
  );
  assert.equal(
    resolveRouterEmbeddingEndpoint('http://insecure.example.com/v1'),
    null,
  );
});

test('fitEmbeddingDimensions normalizes shorter and longer vectors to 1536', () => {
  const padded = fitEmbeddingDimensions([3, 4]);
  assert.ok(padded);
  assert.equal(padded.length, EMBEDDING_DIMENSIONS);
  assert.equal(padded[0], 0.6);
  assert.equal(padded[1], 0.8);
  assert.equal(padded[2], 0);

  const oversized = Array.from({length: 2048}, (_, i) => (i === 0 ? 1 : 0));
  const truncated = fitEmbeddingDimensions(oversized);
  assert.ok(truncated);
  assert.equal(truncated.length, EMBEDDING_DIMENSIONS);
  assert.equal(truncated[0], 1);

  assert.equal(fitEmbeddingDimensions([]), null);
  assert.equal(fitEmbeddingDimensions([0, 0, 0]), null);
  assert.equal(fitEmbeddingDimensions([1, Number.NaN]), null);
  assert.ok(toVectorLiteral(padded).startsWith('[0.6,0.8,'));
});

test('embedText calls OpenAI-compatible router /embeddings and retries without dimensions on 400', async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.LLM_BASE_URL;
  const originalKey = process.env.LLM_API_KEY;
  const originalModel = process.env.LLM_EMBEDDING_MODEL;

  let calls = 0;
  process.env.LLM_BASE_URL = 'https://router.example.test/v1';
  process.env.LLM_API_KEY = 'test-router-key';
  process.env.LLM_EMBEDDING_MODEL = 'custom-embed-model';

  globalThis.fetch = (async (_url, init) => {
    calls += 1;
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    if (calls === 1) {
      assert.equal(body.model, 'custom-embed-model');
      assert.equal(body.dimensions, 1536);
      return new Response(JSON.stringify({error: 'unsupported dimensions'}), {status: 400});
    }
    assert.equal('dimensions' in body, false);
    return new Response(JSON.stringify({data: [{embedding: [0, 3, 4]}]}), {
      status: 200,
      headers: {'Content-Type': 'application/json'},
    });
  }) as typeof fetch;

  try {
    const vec = await embedText('hello hybrid search');
    assert.ok(vec);
    assert.equal(calls, 2);
    assert.equal(vec.length, 1536);
    assert.equal(vec[1], 0.6);
    assert.equal(vec[2], 0.8);
  } finally {
    globalThis.fetch = originalFetch;
    process.env.LLM_BASE_URL = originalUrl;
    process.env.LLM_API_KEY = originalKey;
    process.env.LLM_EMBEDDING_MODEL = originalModel;
  }
});

test('probeEmbeddingStatus reports router readiness and safe error diagnostics', async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.LLM_BASE_URL;
  const originalKey = process.env.LLM_API_KEY;
  const originalModel = process.env.LLM_EMBEDDING_MODEL;
  const originalGemini = process.env.GEMINI_API_KEY;

  process.env.LLM_BASE_URL = 'https://router.example.test/v1';
  process.env.LLM_API_KEY = 'test-router-key';
  process.env.LLM_EMBEDDING_MODEL = 'router-embed-v1';
  delete process.env.GEMINI_API_KEY;

  globalThis.fetch = (async () =>
    new Response(JSON.stringify({data: [{embedding: [3, 4, 0]}]}), {
      status: 200,
      headers: {'Content-Type': 'application/json'},
    })) as typeof fetch;

  try {
    const okReport = await probeEmbeddingStatus();
    assert.equal(okReport.ok, true);
    assert.equal(okReport.provider, 'router');
    assert.equal(okReport.model, 'router-embed-v1');
    assert.equal(okReport.dimensions, 1536);
    assert.equal(okReport.rawDimensions, 3);

    delete process.env.LLM_BASE_URL;
    delete process.env.LLM_API_KEY;
    const unconfigured = await probeEmbeddingStatus();
    assert.equal(unconfigured.ok, false);
    assert.equal(unconfigured.provider, 'none');
    assert.ok(unconfigured.error);
  } finally {
    globalThis.fetch = originalFetch;
    process.env.LLM_BASE_URL = originalUrl;
    process.env.LLM_API_KEY = originalKey;
    process.env.LLM_EMBEDDING_MODEL = originalModel;
    process.env.GEMINI_API_KEY = originalGemini;
  }
});
