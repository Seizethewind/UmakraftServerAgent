import type {McpHttpMethod} from './types.ts';

const SERVER_ID_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,63}$/;
const HEADER_NAME_REGEX = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
const ALLOWED_METHODS = new Set<McpHttpMethod>([
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
]);

export class McpPortError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'McpPortError';
    this.status = status;
  }
}

export function assertMcpServerId(id: string): string {
  const clean = id.trim();
  if (!SERVER_ID_REGEX.test(clean)) {
    throw new McpPortError(
      'Invalid MCP server id: use 2-64 alphanumeric, dot, dash, or underscore characters.',
      400,
    );
  }
  return clean;
}

function isLocalhostHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

function isPrivateOrMetadataHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.startsWith('169.254.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.')
  ) {
    return true;
  }
  const match172 = /^172\.(\d+)\./.exec(host);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) {
      return true;
    }
  }
  return false;
}

export function assertMcpEndpointUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new McpPortError('Invalid MCP endpoint URL.', 400);
  }

  if (parsed.username || parsed.password) {
    throw new McpPortError(
      'Do not embed credentials directly in the endpoint URL; use the auth field instead.',
      400,
    );
  }

  if (isLocalhostHost(parsed.hostname)) {
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new McpPortError('Localhost MCP endpoint must use http or https.', 400);
    }
    if (!parsed.port) {
      throw new McpPortError(
        'Localhost MCP endpoint must include an explicit port (e.g. http://localhost:8080).',
        400,
      );
    }
    return parsed.toString().replace(/\/+$/, '');
  }

  if (parsed.protocol !== 'https:' || isPrivateOrMetadataHost(parsed.hostname)) {
    throw new McpPortError(
      'Remote MCP endpoints must use public HTTPS URLs (private networks are blocked).',
      400,
    );
  }

  return parsed.toString().replace(/\/+$/, '');
}

export function resolveOriginLockedUrl(
  baseEndpoint: string,
  subPath?: string,
  query?: Record<string, string | number | boolean>,
): string {
  const base = new URL(baseEndpoint);
  const resolved = subPath
    ? new URL(subPath, `${base.origin}${base.pathname.replace(/\/+$/, '')}/`)
    : base;

  if (resolved.origin !== base.origin) {
    throw new McpPortError(
      'Sub-path must stay within the registered MCP endpoint origin.',
      400,
    );
  }

  if (query) {
    for (const [k, v] of Object.entries(query)) {
      resolved.searchParams.set(k, String(v));
    }
  }
  return resolved.toString();
}

export function assertHttpMethod(method: string | undefined): McpHttpMethod {
  const upper = (method ?? 'GET').toUpperCase() as McpHttpMethod;
  if (!ALLOWED_METHODS.has(upper)) {
    throw new McpPortError(`Unsupported HTTP method "${method}".`, 400);
  }
  return upper;
}

export function assertHeaderName(name: string): string {
  const clean = name.trim();
  if (!HEADER_NAME_REGEX.test(clean)) {
    throw new McpPortError(`Invalid HTTP header name "${name}".`, 400);
  }
  return clean;
}
