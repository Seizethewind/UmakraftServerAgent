import type {
  McpAuthConfig,
  McpMaskedAuthView,
  McpMaskedServerView,
  McpServerConfig,
} from './types.ts';
import {assertHeaderName, McpPortError} from './validators.ts';

function resolveRawToken(auth?: McpAuthConfig): string | undefined {
  if (!auth) {
    return undefined;
  }
  if (auth.token && auth.token.trim()) {
    return auth.token.trim();
  }
  if (auth.envVar && auth.envVar.trim()) {
    const val = process.env[auth.envVar.trim()]?.trim();
    return val || undefined;
  }
  return undefined;
}

export function buildAuthHeaders(
  auth?: McpAuthConfig,
): Record<string, string> {
  if (!auth || auth.type === 'none') {
    return {};
  }

  const token = resolveRawToken(auth);
  if (!token) {
    throw new McpPortError(
      `Auth token is required for auth type "${auth.type}".`,
      400,
    );
  }
  if (/[\r\n]/.test(token)) {
    throw new McpPortError('Auth token contains invalid newline characters.', 400);
  }

  switch (auth.type) {
    case 'bearer':
      return {Authorization: `Bearer ${token}`};
    case 'basic': {
      const encoded = token.includes(':')
        ? Buffer.from(token, 'utf8').toString('base64')
        : token;
      return {Authorization: `Basic ${encoded}`};
    }
    case 'header': {
      const headerName = assertHeaderName(auth.headerName || 'X-API-Key');
      return {[headerName]: token};
    }
  }
}

export function maskAuthConfig(auth?: McpAuthConfig): McpMaskedAuthView {
  if (!auth || auth.type === 'none') {
    return {type: 'none', hasToken: false};
  }
  const raw = resolveRawToken(auth);
  const preview = raw
    ? raw.length > 4
      ? `••••${raw.slice(-4)}`
      : '••••'
    : undefined;

  return {
    type: auth.type,
    headerName: auth.headerName,
    envVar: auth.envVar,
    hasToken: Boolean(raw),
    tokenPreview: preview,
  };
}

export function sanitizeServerView(
  server: McpServerConfig,
  capabilityCount: number,
): McpMaskedServerView {
  return {
    id: server.id,
    name: server.name,
    transport: server.transport,
    endpoint: server.endpoint,
    auth: maskAuthConfig(server.auth),
    defaultHeaders: server.defaultHeaders,
    timeoutMs: server.timeoutMs ?? 15000,
    capabilityCount,
  };
}
