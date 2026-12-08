import {resolveBackendOrigin} from '../functions/api/proxyHelper.ts';

export interface KeepAliveEnv {
  RENDER_BACKEND_URL?: string;
}

export interface KeepAliveResult {
  ok: boolean;
  status: number;
  latencyMs: number;
  target?: string;
  error?: string;
}

interface WorkerExecutionContext {
  waitUntil: (promise: Promise<unknown>) => void;
}

export async function pingRenderBackend(
  env: KeepAliveEnv,
  fetchImpl: typeof fetch = fetch,
): Promise<KeepAliveResult> {
  const origin = resolveBackendOrigin(env.RENDER_BACKEND_URL);
  if (!origin) {
    return {
      ok: false,
      status: 503,
      latencyMs: 0,
      error: 'RENDER_BACKEND_URL is not configured or must use a valid HTTPS origin.',
    };
  }

  const target = `${origin}/api/health`;
  const started = Date.now();

  try {
    const response = await fetchImpl(target, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-cache',
        'User-Agent': 'Umakraft-Cloudflare-KeepAlive/1.0',
      },
      redirect: 'manual',
      signal:
        typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(15_000)
          : undefined,
    });
    await response.body?.cancel().catch(() => {});

    return {
      ok: response.ok,
      status: response.status,
      latencyMs: Date.now() - started,
      target,
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      latencyMs: Date.now() - started,
      target,
      error: err instanceof Error ? err.message : 'Keep-alive request failed.',
    };
  }
}

export default {
  async scheduled(
    _controller: unknown,
    env: KeepAliveEnv,
    ctx: WorkerExecutionContext,
  ): Promise<void> {
    ctx.waitUntil(
      pingRenderBackend(env).then((res) => {
        if (!res.ok) {
          console.error(`Render keep-alive ping failed (${res.status}): ${res.error ?? 'unhealthy'}`);
        }
      }),
    );
  },

  async fetch(_request: Request, env: KeepAliveEnv): Promise<Response> {
    const result = await pingRenderBackend(env);
    return new Response(JSON.stringify(result), {
      status: result.ok ? 200 : result.status,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  },
};
