import {
  createMultiServerMirror,
  getMcpToolAccessLevel,
  type MirroredToolInput,
} from './multiServerSync.ts';
import type {McpBridge} from './types.ts';

const URL_ENV_ALIASES = ['UMAKRAFT_MCP_URL', 'MCP_SERVER_URL', 'MCP_URL'];
const TOKEN_ENV_ALIASES = ['UMAKRAFT_MCP_API_KEY', 'MCP_API_KEY', 'MCP_TOKEN'];

export {getMcpToolAccessLevel, type MirroredToolInput};

export interface McpSecretSyncOptions {
  bridge: McpBridge;
  serverId?: string;
  serverName?: string;
  upsertTool?: (tool: MirroredToolInput) => void;
  removeTool?: (name: string) => void;
}

export interface McpSyncResult {
  configured: boolean;
  serverId: string;
  urlEnvVar?: string;
  tokenEnvVar?: string;
  syncedCount: number;
  registeredTools: string[];
  error?: string;
}

export interface McpSecretSyncer {
  sync: () => Promise<McpSyncResult>;
  ensureSynced: () => Promise<McpSyncResult>;
  syncServer: (serverId: string) => Promise<{
    serverId: string;
    discoveredCount: number;
    capabilities: ReturnType<McpBridge['listCapabilities']>;
  }>;
  pruneRemovedServers: () => void;
  getLastResult: () => McpSyncResult | undefined;
}

function findFirstEnv(keys: string[]): {name: string; value: string} | undefined {
  for (const key of keys) {
    const val = process.env[key]?.trim();
    if (val) return {name: key, value: val};
  }
  return undefined;
}

export function createMcpSecretSyncer(
  options: McpSecretSyncOptions,
): McpSecretSyncer {
  const serverId = options.serverId ?? 'umakraft';
  const serverName = options.serverName ?? 'Umakraft LilyAi MCP';
  const mirror = createMultiServerMirror({
    bridge: options.bridge,
    upsertTool: options.upsertTool,
    removeTool: options.removeTool,
  });
  let lastResult: McpSyncResult | undefined;
  let inFlight: Promise<McpSyncResult> | null = null;

  function sync(): Promise<McpSyncResult> {
    if (inFlight) return inFlight;
    inFlight = runSync().finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  async function ensureSynced(): Promise<McpSyncResult> {
    if (inFlight) return inFlight;
    if (lastResult && lastResult.syncedCount > 0) return lastResult;
    return sync();
  }

  async function syncServer(targetId: string) {
    const {discovery} = await mirror.discoverAndMirrorServer(targetId);
    const totalCaps = options.bridge.listCapabilities().filter((c) => c.name !== 'http');
    lastResult = {
      configured: true,
      serverId: targetId,
      syncedCount: totalCaps.length,
      registeredTools: totalCaps.map((c) => c.name),
    };
    return discovery;
  }

  async function runSync(): Promise<McpSyncResult> {
    const urlEnv = findFirstEnv(URL_ENV_ALIASES);
    const tokenEnv = findFirstEnv(TOKEN_ENV_ALIASES);
    const allTools: string[] = [];
    let envError: string | undefined;

    if (urlEnv && tokenEnv) {
      try {
        const serverConfig = {
          id: serverId,
          name: serverName,
          transport: 'streamable-http' as const,
          endpoint: urlEnv.value,
          auth: {type: 'bearer' as const, envVar: tokenEnv.name},
        };
        if (options.bridge.getServer(serverId)) {
          options.bridge.updateServer(serverId, serverConfig);
        } else {
          options.bridge.registerServer(serverConfig);
        }
        const {registered} = await mirror.discoverAndMirrorServer(serverId);
        allTools.push(...registered);
      } catch (error) {
        envError = error instanceof Error ? error.message : 'MCP sync failed.';
      }
    }

    const extraTools = await mirror.syncOtherServers(urlEnv && tokenEnv ? serverId : undefined);
    allTools.push(...extraTools);

    if (!urlEnv || !tokenEnv) {
      lastResult = {
        configured: extraTools.length > 0,
        serverId,
        urlEnvVar: urlEnv?.name,
        tokenEnvVar: tokenEnv?.name,
        syncedCount: allTools.length,
        registeredTools: allTools,
        error:
          extraTools.length > 0
            ? undefined
            : 'Missing MCP secrets: set UMAKRAFT_MCP_URL and UMAKRAFT_MCP_API_KEY or connect an MCP server in Config.',
      };
      return lastResult;
    }

    lastResult = {
      configured: true,
      serverId,
      urlEnvVar: urlEnv.name,
      tokenEnvVar: tokenEnv.name,
      syncedCount: allTools.length,
      registeredTools: allTools,
      error: envError,
    };
    return lastResult;
  }

  return {
    sync,
    ensureSynced,
    syncServer,
    pruneRemovedServers: () => mirror.pruneRemovedServers(),
    getLastResult: () => lastResult,
  };
}
