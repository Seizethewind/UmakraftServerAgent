import {
  buildUpstreamApiUrl,
  filterProxyRequestHeaders,
  filterProxyResponseHeaders,
  resolveBackendOrigin,
  resolveProxyTimeoutMs,
} from './proxyHelper.ts';

interface ProxyEnv {
  RENDER_BACKEND_URL?: string;
}

interface PagesFunctionContext {
  request: Request;
  env: ProxyEnv;
}

function jsonError(status: number, error: string): Response {
  return new Response(JSON.stringify({ok: false, error}), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

export async function proxyApiRequest(
  request: Request,
  env: ProxyEnv,
): Promise<Response> {
  const backendOrigin = resolveBackendOrigin(env.RENDER_BACKEND_URL);
  if (!backendOrigin) {
    return jsonError(
      503,
      'RENDER_BACKEND_URL is not configured or must use a valid HTTPS origin.',
    );
  }

  const upstreamUrl = buildUpstreamApiUrl(backendOrigin, request.url);
  if (!upstreamUrl) {
    return jsonError(400, 'Invalid API proxy path.');
  }

  const headers = filterProxyRequestHeaders(request.headers, request.url);
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const pathname = new URL(request.url).pathname;
  const timeoutMs = resolveProxyTimeoutMs(pathname);

  try {
    const fetchInit: RequestInit & {duplex?: 'half'} = {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      redirect: 'manual',
      signal:
        typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(timeoutMs)
          : undefined,
    };
    if (hasBody && request.body) fetchInit.duplex = 'half';

    const upstream = await fetch(upstreamUrl, fetchInit);
    const responseHeaders = filterProxyResponseHeaders(upstream.headers);

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to reach Render backend.';
    return jsonError(502, `Backend proxy error: ${message}`);
  }
}

export async function onRequest(context: PagesFunctionContext): Promise<Response> {
  return proxyApiRequest(context.request, context.env);
}
