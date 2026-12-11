const STRIPPED_HEADERS = new Set([
  'host',
  'connection',
  'keep-alive',
  'transfer-encoding',
  'upgrade',
  'proxy-connection',
  'te',
  'trailers',
  'cf-connecting-ip',
  'cf-ipcountry',
  'cf-ray',
  'cf-visitor',
]);

export function resolveBackendOrigin(rawUrl: string | undefined): string | null {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) return null;
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (parsed.protocol !== 'https:' && !isLocalHttp) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function isAllowedProxyPath(pathname: string): boolean {
  return (
    pathname === '/api' ||
    pathname.startsWith('/api/') ||
    pathname === '/v1' ||
    pathname.startsWith('/v1/')
  );
}

export function resolveProxyTimeoutMs(pathname: string): number {
  if (
    pathname === '/v1' ||
    pathname.startsWith('/v1/') ||
    pathname.startsWith('/api/lilyai/coding-agent/') ||
    pathname === '/api/lilyai/process' ||
    pathname === '/api/lilyai/docs/rewrite' ||
    pathname.startsWith('/api/mcp/') ||
    pathname === '/api/env/probe'
  ) {
    return 125_000;
  }
  return 65_000;
}

export function buildUpstreamApiUrl(
  backendOrigin: string,
  incomingRequestUrl: string,
): string | null {
  try {
    const incoming = new URL(incomingRequestUrl);
    if (!isAllowedProxyPath(incoming.pathname)) {
      return null;
    }
    return `${backendOrigin}${incoming.pathname}${incoming.search}`;
  } catch {
    return null;
  }
}

export function filterProxyRequestHeaders(
  sourceHeaders: Headers,
  incomingRequestUrl: string,
): Headers {
  const out = new Headers();
  sourceHeaders.forEach((value, key) => {
    if (!STRIPPED_HEADERS.has(key.toLowerCase())) {
      out.set(key, value);
    }
  });
  try {
    const incoming = new URL(incomingRequestUrl);
    out.set('x-forwarded-host', incoming.host);
    out.set('x-forwarded-proto', incoming.protocol.replace(':', ''));
    const accept = (sourceHeaders.get('accept') ?? '').toLowerCase();
    if (
      accept.includes('text/event-stream') ||
      incoming.pathname.startsWith('/v1/') ||
      incoming.pathname.startsWith('/api/lilyai/coding-agent/')
    ) {
      out.set('accept-encoding', 'identity');
    }
  } catch {
    // Keep forwarded headers clean if URL parsing fails
  }
  return out;
}

export function filterProxyResponseHeaders(upstreamHeaders: Headers): Headers {
  const out = new Headers();
  upstreamHeaders.forEach((value, key) => {
    if (!STRIPPED_HEADERS.has(key.toLowerCase())) {
      out.set(key, value);
    }
  });
  const contentType = (upstreamHeaders.get('content-type') ?? '').toLowerCase();
  if (contentType.includes('text/event-stream')) {
    out.set('Cache-Control', 'no-cache, no-store, no-transform');
    out.set('X-Accel-Buffering', 'no');
  } else {
    out.set('Cache-Control', 'no-store');
  }
  return out;
}
