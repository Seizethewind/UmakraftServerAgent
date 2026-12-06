import type {McpBridge} from './types.ts';

const URL_ENV_ALIASES = ['UMAKRAFT_MCP_URL', 'MCP_SERVER_URL', 'MCP_URL'];
const TOKEN_ENV_ALIASES = ['UMAKRAFT_MCP_API_KEY', 'MCP_API_KEY', 'MCP_TOKEN'];

const READ_ONLY_MCP_TOOLS = new Set([
  'uma_proxy_status',
  'uma_upstream_health',
  'uma_version',
  'uma_version_history',
  'uma_search_inheritance',
  'uma_count_inheritance',
  'uma_featured_clubs',
  'uma_get_circle',
  'uma_list_circles',
  'uma_bulk_circles',
  'uma_rank_thresholds',
  'uma_monthly_rankings',
  'uma_alltime_rankings',
  'uma_gains_rankings',
  'uma_trainer_profile',
  'uma_veteran_character',
  'uma_shame_hall',
  'uma_shame_viewer',
  'lily_status',
  'lily_ask',
  'discord_status',
  'discord_preview_report',
  'notifications_get_config',
  'notifications_list_guilds',
  'notifications_list_channels',
  'notifications_preview_ledger',
]);

export interface MirroredToolInput {
  name: string;
  description: string;
  accessLevel: 'read' | 'write';
  source: 'mcp';
  execute: (input: Record<string, unknown>) => Promise<unknown>;
}

export interface McpSecretSyncOptions {
  bridge: McpBridge;
  serverId?: string;
  serverName?: string;
  upsertTool?: (tool: MirroredToolInput) => void;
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
  getLastResult: () => McpSyncResult | undefined;
}

function findFirstEnv(keys: string[]): {name: string; value: string} | undefined {
  for (const key of keys) {
    const val = process.env[key]?.trim();
    if (val) return {name: key, value: val};
  }
  return undefined;
}

export function getMcpToolAccessLevel(toolName: string): 'read' | 'write' {
  return READ_ONLY_MCP_TOOLS.has(toolName) ? 'read' : 'write';
}

function formatMcpOutput(toolName: string, raw: unknown): unknown {
  if (typeof raw === 'string') return raw;
  if (!raw || typeof raw !== 'object') return raw;

  const record = raw as {
    content?: Array<{type?: string; text?: string}>;
    isError?: boolean;
  };
  if (Array.isArray(record.content)) {
    const text = record.content
      .filter((c) => typeof c?.text === 'string')
      .map((c) => c.text!)
      .join('\n')
      .trim();
    if (record.isError) {
      throw new Error(text || `MCP tool "${toolName}" returned an error.`);
    }
    if (text) {
      return {
        tool: toolName,
        result: raw,
        formattedText: text,
      };
    }
  }
  return raw;
}

export function createMcpSecretSyncer(
  options: McpSecretSyncOptions,
): McpSecretSyncer {
  const serverId = options.serverId ?? 'umakraft';
  const serverName = options.serverName ?? 'Umakraft LilyAi MCP';
  let lastResult: McpSyncResult | undefined;

  async function sync(): Promise<McpSyncResult> {
    const urlEnv = findFirstEnv(URL_ENV_ALIASES);
    const tokenEnv = findFirstEnv(TOKEN_ENV_ALIASES);

    if (!urlEnv || !tokenEnv) {
      lastResult = {
        configured: false,
        serverId,
        urlEnvVar: urlEnv?.name,
        tokenEnvVar: tokenEnv?.name,
        syncedCount: 0,
        registeredTools: [],
        error:
          'Missing MCP secrets: set UMAKRAFT_MCP_URL and UMAKRAFT_MCP_API_KEY in Secrets.',
      };
      return lastResult;
    }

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

      const discovery = await options.bridge.discoverTools(serverId);
      for (const cap of discovery.capabilities) {
        options.upsertTool?.({
          name: cap.name,
          description: cap.description,
          accessLevel: getMcpToolAccessLevel(cap.name),
          source: 'mcp',
          execute: async (input) => {
            const res = await options.bridge.invoke(`${serverId}:${cap.name}`, input);
            if (!res.ok) {
              throw new Error(res.error ?? `MCP tool "${cap.name}" failed.`);
            }
            return formatMcpOutput(cap.name, res.output);
          },
        });
      }

      lastResult = {
        configured: true,
        serverId,
        urlEnvVar: urlEnv.name,
        tokenEnvVar: tokenEnv.name,
        syncedCount: discovery.capabilities.length,
        registeredTools: discovery.capabilities.map((c) => c.name),
      };
      return lastResult;
    } catch (error) {
      lastResult = {
        configured: true,
        serverId,
        urlEnvVar: urlEnv.name,
        tokenEnvVar: tokenEnv.name,
        syncedCount: 0,
        registeredTools: [],
        error: error instanceof Error ? error.message : 'MCP sync failed.',
      };
      return lastResult;
    }
  }

  return {
    sync,
    getLastResult: () => lastResult,
  };
}
