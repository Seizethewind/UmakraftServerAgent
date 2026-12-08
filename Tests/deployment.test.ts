import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  parseAllowedCorsOrigins,
  resolveTelegramStartupMode,
} from '../Frontend/deploymentRuntime.ts';
import {onRequest} from '../functions/api/[[path]].ts';
import {
  buildUpstreamApiUrl,
  filterProxyRequestHeaders,
  resolveBackendOrigin,
} from '../functions/api/proxyHelper.ts';
import edgeGateway from '../workers/edgeGateway.ts';
import keepAliveWorker, {pingRenderBackend} from '../workers/keepalive.ts';

test('resolveBackendOrigin enforces HTTPS or local HTTP without credentials', () => {
  assert.equal(
    resolveBackendOrigin('https://umakraft-server.onrender.com/'),
    'https://umakraft-server.onrender.com',
  );
  assert.equal(resolveBackendOrigin('http://127.0.0.1:3000'), 'http://127.0.0.1:3000');
  assert.equal(resolveBackendOrigin('http://insecure.example.com'), null);
  assert.equal(resolveBackendOrigin('https://user:pass@example.com'), null);
});

test('buildUpstreamApiUrl restricts proxy forwarding to /api/* routes', () => {
  assert.equal(
    buildUpstreamApiUrl('https://backend.onrender.com', 'https://app.pages.dev/api/health?x=1'),
    'https://backend.onrender.com/api/health?x=1',
  );
  assert.equal(
    buildUpstreamApiUrl('https://backend.onrender.com', 'https://app.pages.dev/etc/passwd'),
    null,
  );
});

test('filterProxyRequestHeaders strips hop-by-hop headers and sets forwarded host/proto', () => {
  const input = new Headers({
    Host: 'app.pages.dev',
    Connection: 'keep-alive',
    Authorization: 'Bearer secret-token',
    'Content-Type': 'application/json',
    'CF-Connecting-IP': '1.2.3.4',
  });
  const filtered = filterProxyRequestHeaders(input, 'https://app.pages.dev/api/lilyai/status');
  assert.equal(filtered.has('host'), false);
  assert.equal(filtered.has('connection'), false);
  assert.equal(filtered.has('cf-connecting-ip'), false);
  assert.equal(filtered.get('authorization'), 'Bearer secret-token');
  assert.equal(filtered.get('x-forwarded-host'), 'app.pages.dev');
  assert.equal(filtered.get('x-forwarded-proto'), 'https');
});

test('parseAllowedCorsOrigins filters invalid and insecure remote origins', () => {
  const allowed = parseAllowedCorsOrigins(
    'https://umakraft.pages.dev/, http://localhost:3000, http://bad.example.com',
  );
  assert.deepEqual([...allowed], ['https://umakraft.pages.dev', 'http://localhost:3000']);
});

test('resolveTelegramStartupMode selects webhook on Render when public HTTPS URL and secret exist', () => {
  const webhookAuto = resolveTelegramStartupMode({
    RENDER_EXTERNAL_URL: 'https://umakraft-server.onrender.com/',
    TELEGRAM_WEBHOOK_SECRET: 'whsec-123',
  });
  assert.deepEqual(webhookAuto, {
    mode: 'webhook',
    webhookUrl: 'https://umakraft-server.onrender.com/api/telegram/webhook',
    secretToken: 'whsec-123',
  });

  const forcedPolling = resolveTelegramStartupMode({
    TELEGRAM_MODE: 'polling',
    RENDER_EXTERNAL_URL: 'https://umakraft-server.onrender.com',
    TELEGRAM_WEBHOOK_SECRET: 'whsec-123',
  });
  assert.deepEqual(forcedPolling, {mode: 'polling'});
});

test('Cloudflare /api/* proxy returns 503 when unconfigured and forwards responses with no-store', async () => {
  const unconfigured = await onRequest({
    request: new Request('https://app.pages.dev/api/health'),
    env: {},
  });
  assert.equal(unconfigured.status, 503);

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (url) => {
    assert.equal(String(url), 'https://backend.onrender.com/api/health');
    return new Response(JSON.stringify({ok: true}), {
      status: 200,
      headers: {'Content-Type': 'application/json'},
    });
  }) as typeof fetch;

  try {
    const proxied = await onRequest({
      request: new Request('https://app.pages.dev/api/health'),
      env: {RENDER_BACKEND_URL: 'https://backend.onrender.com'},
    });
    assert.equal(proxied.status, 200);
    assert.equal(proxied.headers.get('Cache-Control'), 'no-store');
    assert.deepEqual(await proxied.json(), {ok: true});
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Cloudflare keep-alive worker validates origin and pings /api/health', async () => {
  const missing = await pingRenderBackend({});
  assert.equal(missing.ok, false);
  assert.equal(missing.status, 503);

  const calls: string[] = [];
  const mockFetch = (async (url) => {
    calls.push(String(url));
    return new Response(JSON.stringify({ok: true}), {status: 200});
  }) as typeof fetch;

  const ping = await pingRenderBackend(
    {RENDER_BACKEND_URL: 'https://umakraft-server.onrender.com/'},
    mockFetch,
  );
  assert.equal(ping.ok, true);
  assert.equal(ping.status, 200);
  assert.deepEqual(calls, ['https://umakraft-server.onrender.com/api/health']);

  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockFetch;
  try {
    const waited: Promise<unknown>[] = [];
    await keepAliveWorker.scheduled(
      {},
      {RENDER_BACKEND_URL: 'https://umakraft-server.onrender.com'},
      {waitUntil: (p) => waited.push(p)},
    );
    await Promise.all(waited);
    assert.equal(calls.length, 2);

    const httpResp = await keepAliveWorker.fetch(
      new Request('https://umakraft-keepalive.workers.dev/'),
      {RENDER_BACKEND_URL: 'https://umakraft-server.onrender.com'},
    );
    assert.equal(httpResp.status, 200);
    assert.equal(httpResp.headers.get('Cache-Control'), 'no-store');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Unified edge gateway serves assets, proxies /api/*, and validates wrangler.toml', async () => {
  let assetFetched = false;
  const assetRes = await edgeGateway.fetch(new Request('https://umakraft.workers.dev/'), {
    ASSETS: {
      fetch: async () => {
        assetFetched = true;
        return new Response('<html>ok</html>', {status: 200});
      },
    },
  });
  assert.equal(assetFetched, true);
  assert.equal(assetRes.status, 200);

  const apiRes = await edgeGateway.fetch(new Request('https://umakraft.workers.dev/api/health'), {});
  assert.equal(apiRes.status, 503);

  const root = process.cwd();
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts['build:render'], 'vite build && tsc --noEmit');
  assert.equal(pkg.scripts['build:cloudflare'], 'vite build');
  assert.ok(pkg.scripts['deploy:cloudflare'].includes('wrangler deploy'));
  assert.ok(pkg.dependencies.tsx);

  const wranglerToml = fs.readFileSync(path.join(root, 'wrangler.toml'), 'utf8');
  assert.match(wranglerToml, /main\s*=\s*"workers\/edgeGateway\.ts"/);
  assert.match(wranglerToml, /directory\s*=\s*"\.\/dist"/);
  assert.match(wranglerToml, /\*\/5 \* \* \* \*/);

  const renderYaml = fs.readFileSync(path.join(root, 'render.yaml'), 'utf8');
  assert.match(renderYaml, /runtime:\s*node/);
  assert.match(renderYaml, /buildCommand:\s*npm install --include=dev && npm run build:render/);
  assert.match(renderYaml, /startCommand:\s*npm start/);
  assert.equal(renderYaml.includes('GEMINI_'), false);

  const renderEnv = fs.readFileSync(path.join(root, '.env.render.example'), 'utf8');
  assert.match(renderEnv, /^NODE_ENV=production$/m);
  assert.match(renderEnv, /^DATABASE_URL=$/m);
  assert.equal(renderEnv.includes('GEMINI_'), false);
  assert.match(fs.readFileSync(path.join(root, '.env.cloudflare.example'), 'utf8'), /^RENDER_BACKEND_URL=/m);
});

