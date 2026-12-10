import type {McpBridge} from './types.ts';

export interface MirroredToolInput {
  name: string;
  description: string;
  accessLevel: 'read' | 'write';
  source: 'mcp';
  inputSchema?: Record<string, unknown>;
  execute: (input: Record<string, unknown>) => Promise<unknown>;
}

const READ_ONLY_MCP_TOOLS = new Set([
  'uma_proxy_status', 'uma_upstream_health', 'uma_version', 'uma_version_history',
  'uma_search_inheritance', 'uma_count_inheritance', 'uma_featured_clubs',
  'uma_get_circle', 'uma_list_circles', 'uma_bulk_circles', 'uma_rank_thresholds',
  'uma_monthly_rankings', 'uma_alltime_rankings', 'uma_gains_rankings',
  'uma_trainer_profile', 'uma_veteran_character', 'uma_shame_hall', 'uma_shame_viewer',
  'lily_status', 'lily_ask', 'discord_status', 'discord_preview_report',
  'notifications_get_config', 'notifications_list_guilds',
  'notifications_list_channels', 'notifications_preview_ledger',
  'list_files', 'search_files', 'read_file', 'verify_workspace',
  'get_logs', 'git_status', 'git_diff', 'git_log', 'get_resume_context',
]);

export function getMcpToolAccessLevel(toolName: string): 'read' | 'write' {
  return READ_ONLY_MCP_TOOLS.has(toolName) ? 'read' : 'write';
}

export function formatMcpOutput(toolName: string, raw: unknown): unknown {
  if (typeof raw === 'string' || !raw || typeof raw !== 'object') return raw;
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
    if (text) return {tool: toolName, result: raw, formattedText: text};
  }
  return raw;
}

export function createMultiServerMirror(params: {
  bridge: McpBridge;
  upsertTool?: (tool: MirroredToolInput) => void;
  removeTool?: (name: string) => void;
}) {
  const ownedByServer = new Map<string, string[]>();
  const ownerByToolName = new Map<string, string>();

  function clearServerTools(serverId: string): void {
    const prev = ownedByServer.get(serverId) ?? [];
    for (const toolName of prev) {
      params.removeTool?.(toolName);
      if (ownerByToolName.get(toolName) === serverId) {
        ownerByToolName.delete(toolName);
      }
    }
    ownedByServer.delete(serverId);
  }

  function pruneRemovedServers(): void {
    const liveIds = new Set(params.bridge.listServers().map((s) => s.id));
    for (const serverId of Array.from(ownedByServer.keys())) {
      if (!liveIds.has(serverId)) clearServerTools(serverId);
    }
  }

  function mirrorCapabilities(
    serverId: string,
    capabilities: ReadonlyArray<{
      name: string;
      description: string;
      inputSchema?: Record<string, unknown>;
    }>,
  ): string[] {
    clearServerTools(serverId);
    const registered: string[] = [];
    for (const cap of capabilities) {
      if (cap.name === 'http') continue;
      const existingOwner = ownerByToolName.get(cap.name);
      const targetName =
        existingOwner && existingOwner !== serverId ? `${serverId}__${cap.name}` : cap.name;
      ownerByToolName.set(targetName, serverId);
      registered.push(targetName);
      params.upsertTool?.({
        name: targetName,
        description: `[${serverId}] ${cap.description}`,
        accessLevel: getMcpToolAccessLevel(cap.name),
        source: 'mcp',
        inputSchema: cap.inputSchema,
        execute: async (input) => {
          const res = await params.bridge.invoke(`${serverId}:${cap.name}`, input);
          if (!res.ok) throw new Error(res.error ?? `MCP tool "${cap.name}" failed.`);
          return formatMcpOutput(cap.name, res.output);
        },
      });
    }
    ownedByServer.set(serverId, registered);
    return registered;
  }

  async function discoverAndMirrorServer(serverId: string) {
    const discovery = await params.bridge.discoverTools(serverId);
    const registered = mirrorCapabilities(serverId, discovery.capabilities);
    return {discovery, registered};
  }

  async function syncOtherServers(skipServerId?: string): Promise<string[]> {
    pruneRemovedServers();
    const extraRegistered: string[] = [];
    const servers = params.bridge
      .listServers()
      .filter(
        (s) =>
          s.id !== skipServerId &&
          (s.transport === 'streamable-http' || s.transport === 'sse'),
      );
    for (const srv of servers) {
      try {
        const {registered} = await discoverAndMirrorServer(srv.id);
        extraRegistered.push(...registered);
      } catch {
        // Keep other servers resilient if one external MCP endpoint is temporarily offline
      }
    }
    return extraRegistered;
  }

  return {
    clearServerTools,
    pruneRemovedServers,
    mirrorCapabilities,
    discoverAndMirrorServer,
    syncOtherServers,
  };
}
