import dns from 'node:dns/promises';
import net from 'node:net';

const DEFAULT_TIMEOUT_MS = 8500;
const DEFAULT_MAX_BYTES = 1_048_576;
const MAX_REDIRECTS = 3;

export class ToolInputError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'ToolInputError';
    this.status = status;
  }
}

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isBlockedIpAddress(ip: string): boolean {
  const clean = ip.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (net.isIPv4(clean)) {
    return isBlockedIpv4(clean);
  }
  if (net.isIPv6(clean)) {
    if (clean === '::' || clean === '::1') return true;
    if (clean.startsWith('::ffff:')) {
      const mapped = clean.slice('::ffff:'.length);
      if (net.isIPv4(mapped)) return isBlockedIpv4(mapped);
    }
    const firstHex = clean.split(':')[0] ?? '';
    const firstWord = parseInt(firstHex || '0', 16);
    if ((firstWord & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
    if ((firstWord & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    return false;
  }
  return false;
}

function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.+$/, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  return isBlockedIpAddress(host);
}

export function assertPublicWebUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new ToolInputError('Invalid URL format.', 400);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ToolInputError('Only http and https URLs are allowed.', 400);
  }
  if (parsed.username || parsed.password) {
    throw new ToolInputError('Embedded credentials in URLs are not allowed.', 400);
  }
  if (isBlockedHostname(parsed.hostname)) {
    throw new ToolInputError(
      'Private, loopback, and internal network addresses are blocked.',
      400,
    );
  }
  return parsed;
}

export async function assertPublicWebUrlAsync(rawUrl: string): Promise<URL> {
  const parsed = assertPublicWebUrl(rawUrl);
  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  if (!net.isIP(host)) {
    const records = await dns.lookup(host, {all: true}).catch(() => []);
    for (const rec of records) {
      if (isBlockedIpAddress(rec.address)) {
        throw new ToolInputError(
          'Target hostname resolved to a blocked private or loopback IP.',
          400,
        );
      }
    }
  }
  return parsed;
}

async function readBoundedText(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    return '';
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        const remaining = maxBytes - (total - value.byteLength);
        if (remaining > 0) chunks.push(value.subarray(0, remaining));
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
  }

  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

export interface SafeFetchResult {
  finalUrl: string;
  status: number;
  contentType: string;
  body: string;
}

export async function fetchPublicPage(
  rawUrl: string,
  options: {timeoutMs?: number; maxBytes?: number; headers?: Record<string, string>} = {},
): Promise<SafeFetchResult> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  let currentUrl = (await assertPublicWebUrlAsync(rawUrl)).toString();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; LilyAiResearchBot/1.0; +https://localhost)',
          Accept: 'text/html,application/xhtml+xml,application/json,text/plain;q=0.9',
          'Accept-Language': 'en-US,en;q=0.9',
          ...options.headers,
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const loc = response.headers.get('location');
        if (!loc || hop === MAX_REDIRECTS) {
          throw new ToolInputError('Too many or invalid redirects.', 502);
        }
        const nextUrl = new URL(loc, currentUrl).toString();
        currentUrl = (await assertPublicWebUrlAsync(nextUrl)).toString();
        continue;
      }

      if (!response.ok) {
        throw new ToolInputError(`HTTP ${response.status} from ${currentUrl}`, 502);
      }

      const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
      const body = await readBoundedText(response, maxBytes);
      return {finalUrl: currentUrl, status: response.status, contentType, body};
    }

    throw new ToolInputError('Redirect limit exceeded.', 502);
  } catch (error) {
    if (error instanceof ToolInputError) throw error;
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ToolInputError('Web request timed out.', 504);
    }
    throw new ToolInputError(
      error instanceof Error ? error.message : 'Web fetch failed.',
      502,
    );
  } finally {
    clearTimeout(timer);
  }
}
