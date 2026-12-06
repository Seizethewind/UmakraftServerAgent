import {buildAuthHeaders} from './authHeaders.ts';
import type {
  McpAuthConfig,
  McpEndpointResponse,
  McpHttpMethod,
} from './types.ts';
import {assertHeaderName, McpPortError} from './validators.ts';

export interface HttpFetchOptions {
  method?: McpHttpMethod;
  headers?: Record<string, string>;
  defaultHeaders?: Record<string, string>;
  auth?: McpAuthConfig;
  body?: unknown;
  timeoutMs?: number;
}

function clampTimeout(timeoutMs?: number): number {
  if (typeof timeoutMs !== 'number' || !Number.isFinite(timeoutMs)) {
    return 15000;
  }
  return Math.min(60000, Math.max(500, Math.trunc(timeoutMs)));
}

function appendValidatedHeaders(
  target: Record<string, string>,
  source?: Record<string, string>,
): void {
  if (!source) {
    return;
  }
  for (const [rawKey, rawValue] of Object.entries(source)) {
    const key = assertHeaderName(rawKey);
    const value = String(rawValue);
    if (/[\r\n]/.test(value)) {
      throw new McpPortError(`Header "${key}" contains invalid characters.`, 400);
    }
    target[key] = value;
  }
}

function serializeBody(
  body: unknown,
  headers: Record<string, string>,
): string | undefined {
  if (body === undefined || body === null) {
    return undefined;
  }
  if (typeof body === 'string') {
    return body;
  }
  const hasContentType = Object.keys(headers).some(
    (k) => k.toLowerCase() === 'content-type',
  );
  if (!hasContentType) {
    headers['Content-Type'] = 'application/json';
  }
  return JSON.stringify(body);
}

async function parseResponseData(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) {
    return null;
  }
  const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
  if (contentType.includes('application/json') || contentType.includes('+json')) {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return text;
    }
  }
  return text;
}

export async function executeAuthenticatedFetch(
  targetUrl: string,
  options: HttpFetchOptions = {},
): Promise<McpEndpointResponse> {
  const headers: Record<string, string> = {};
  appendValidatedHeaders(headers, options.defaultHeaders);
  appendValidatedHeaders(headers, options.headers);
  Object.assign(headers, buildAuthHeaders(options.auth));

  const method = options.method ?? 'GET';
  const body =
    method === 'GET' ? undefined : serializeBody(options.body, headers);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), clampTimeout(options.timeoutMs));

  try {
    const response = await fetch(targetUrl, {
      method,
      headers,
      body,
      redirect: 'manual',
      signal: controller.signal,
    });

    if (response.status >= 300 && response.status < 400) {
      throw new McpPortError(
        `MCP endpoint redirected (${response.status}); redirects are blocked for security.`,
        502,
      );
    }

    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((val, key) => {
      responseHeaders[key.toLowerCase()] = val;
    });

    const data = await parseResponseData(response);
    return {
      ok: response.ok,
      status: response.status,
      headers: responseHeaders,
      data,
    };
  } catch (error) {
    if (error instanceof McpPortError) {
      throw error;
    }
    if (error instanceof Error && error.name === 'AbortError') {
      throw new McpPortError('MCP endpoint request timed out.', 504);
    }
    const detail = error instanceof Error ? error.message : 'Network error';
    throw new McpPortError(`MCP endpoint unreachable: ${detail}`, 502);
  } finally {
    clearTimeout(timer);
  }
}
