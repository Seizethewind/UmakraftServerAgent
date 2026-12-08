import {sanitizeServerView} from './authHeaders.ts';
import {createMcpPersistence} from './persistence.ts';
import type {
  McpAuthConfig,
  McpMaskedServerView,
  McpServerConfig,
  McpStorageCallbacks,
} from './types.ts';
import {
  assertHeaderName,
  assertMcpEndpointUrl,
  assertMcpServerId,
  McpPortError,
} from './validators.ts';

const VALID_TRANSPORTS = new Set([
  'streamable-http',
  'sse',
  'http-rest',
  'stdio',
]);
const VALID_AUTH_TYPES = new Set(['none', 'bearer', 'header', 'basic']);

function normalizeHeaders(
  headers?: Record<string, string>,
): Record<string, string> | undefined {
  if (!headers) {
    return undefined;
  }
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    clean[assertHeaderName(k)] = String(v);
  }
  return clean;
}

function normalizeServerConfig(config: McpServerConfig): McpServerConfig {
  const id = assertMcpServerId(config.id);
  const endpoint = assertMcpEndpointUrl(config.endpoint);
  const transport = config.transport ?? 'http-rest';
  if (!VALID_TRANSPORTS.has(transport)) {
    throw new McpPortError(`Unsupported MCP transport "${transport}".`, 400);
  }
  const auth: McpAuthConfig = config.auth ?? {type: 'none'};
  if (!VALID_AUTH_TYPES.has(auth.type)) {
    throw new McpPortError(`Unsupported MCP auth type "${auth.type}".`, 400);
  }
  const name = (config.name ?? id).trim() || id;

  return {
    id,
    name,
    transport,
    endpoint,
    auth,
    defaultHeaders: normalizeHeaders(config.defaultHeaders),
    timeoutMs: config.timeoutMs,
  };
}

export interface McpServerRegistry {
  loadSaved: (onLoaded: (server: McpServerConfig) => void) => void;
  hydrate: (
    savedServers: ReadonlyArray<McpServerConfig>,
    onLoaded: (server: McpServerConfig) => void,
  ) => void;
  has: (serverId: string) => boolean;
  getRaw: (serverId: string) => McpServerConfig;
  register: (
    config: McpServerConfig,
    capCount: (id: string) => number,
  ) => McpMaskedServerView;
  update: (
    serverId: string,
    patch: Partial<Omit<McpServerConfig, 'id'>>,
    capCount: (id: string) => number,
  ) => McpMaskedServerView;
  remove: (serverId: string) => boolean;
  getView: (
    serverId: string,
    capCount: (id: string) => number,
  ) => McpMaskedServerView | undefined;
  listViews: (capCount: (id: string) => number) => McpMaskedServerView[];
}

export function createMcpServerRegistry(
  persistDir?: string,
  storage?: McpStorageCallbacks,
): McpServerRegistry {
  const servers = new Map<string, McpServerConfig>();
  const persistence = persistDir ? createMcpPersistence(persistDir) : undefined;

  function save(upserted?: McpServerConfig, deletedId?: string): void {
    persistence?.save(Array.from(servers.values()));
    if (upserted) storage?.onUpsert?.(upserted);
    if (deletedId) storage?.onDelete?.(deletedId);
  }

  function getRaw(serverId: string): McpServerConfig {
    const server = servers.get(serverId);
    if (!server) {
      throw new McpPortError(`MCP server "${serverId}" is not registered.`, 404);
    }
    return server;
  }

  function register(
    config: McpServerConfig,
    capCount: (id: string) => number,
  ): McpMaskedServerView {
    const normalized = normalizeServerConfig(config);
    if (servers.has(normalized.id)) {
      throw new McpPortError(`MCP server "${normalized.id}" is already registered.`, 409);
    }
    servers.set(normalized.id, normalized);
    save(normalized);
    return sanitizeServerView(normalized, capCount(normalized.id));
  }

  function update(
    serverId: string,
    patch: Partial<Omit<McpServerConfig, 'id'>>,
    capCount: (id: string) => number,
  ): McpMaskedServerView {
    const existing = getRaw(serverId);
    const mergedAuth =
      patch.auth === undefined
        ? existing.auth
        : patch.auth.type === 'none'
          ? {type: 'none' as const}
          : {
              ...patch.auth,
              token:
                patch.auth.token ??
                (patch.auth.type === existing.auth?.type && !patch.auth.envVar
                  ? existing.auth?.token
                  : undefined),
            };

    const updated = normalizeServerConfig({
      ...existing,
      ...patch,
      id: existing.id,
      auth: mergedAuth,
    });
    servers.set(existing.id, updated);
    save(updated);
    return sanitizeServerView(updated, capCount(existing.id));
  }

  function remove(serverId: string): boolean {
    if (!servers.delete(serverId)) {
      return false;
    }
    save(undefined, serverId);
    return true;
  }

  function hydrate(
    savedServers: ReadonlyArray<McpServerConfig>,
    onLoaded: (server: McpServerConfig) => void,
  ): void {
    for (const saved of savedServers) {
      try {
        const normalized = normalizeServerConfig(saved);
        servers.set(normalized.id, normalized);
        onLoaded(normalized);
      } catch {
        // Ignore invalid persisted entries
      }
    }
  }

  function loadSaved(onLoaded: (server: McpServerConfig) => void): void {
    if (!persistence) {
      return;
    }
    hydrate(persistence.load(), onLoaded);
  }

  return {
    loadSaved,
    hydrate,
    has: (serverId) => servers.has(serverId),
    getRaw,
    register,
    update,
    remove,
    getView: (serverId, capCount) => {
      const server = servers.get(serverId);
      return server ? sanitizeServerView(server, capCount(serverId)) : undefined;
    },
    listViews: (capCount) =>
      Array.from(servers.values(), (s) => sanitizeServerView(s, capCount(s.id))),
  };
}
