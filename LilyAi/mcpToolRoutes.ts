import type {McpSecretSyncer} from '../Mcp/index.ts';
import type {ToolRegistry} from '../Tools/index.ts';
import {isUnrestrictedRole, type RoleManager} from './Role/index.ts';
import type {NormalizedMessage} from './types.ts';
import type {ExtendedLilyAiRouter} from './Router/index.ts';

export interface LilyAiToolRoutesDeps {
  router: ExtendedLilyAiRouter;
  tools: ToolRegistry;
  mcpSync: McpSecretSyncer;
}

export function assertMcpToolAuthorized(
  roles: RoleManager,
  source: NormalizedMessage,
  tools: ToolRegistry,
  toolName: string,
): void {
  const role = roles.resolveRole(source);
  const meta = tools.list().find((t) => t.name === toolName);
  if (meta?.source !== 'mcp' || role.unrestricted || role.id === 'auto') {
    return;
  }
  if (role.id === 'guest') {
    throw new Error(
      `Role "${role.id}" is not permitted to invoke MCP tool "${toolName}".`,
    );
  }
  if (meta.accessLevel === 'write' && !isUnrestrictedRole(role)) {
    throw new Error(
      `Role "${role.id}" cannot run write MCP tool "${toolName}"; owner or operator role required.`,
    );
  }
}

function parseCommandArgs(
  rawArgs: string,
  toolName: string,
): Record<string, unknown> {
  const trimmed = rawArgs.trim();
  if (!trimmed) return {};
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Fall back to key=value or text argument parsing
    }
  }
  if (toolName === 'lily_ask') {
    return {question: trimmed};
  }
  const kv: Record<string, unknown> = {};
  let foundKv = false;
  for (const part of trimmed.split(/\s+/)) {
    const eq = part.indexOf('=');
    if (eq > 0) {
      foundKv = true;
      const k = part.slice(0, eq);
      const v = part.slice(eq + 1);
      kv[k] = v === 'true' ? true : v === 'false' ? false : /^\d+$/.test(v) ? Number(v) : v;
    }
  }
  return foundKv ? kv : {query: trimmed};
}

export function registerLilyAiToolRoutes(deps: LilyAiToolRoutesDeps): void {
  const {router, tools, mcpSync} = deps;

  if (!tools.list().some((t) => t.name === 'mcp.sync')) {
    tools.register({
      name: 'mcp.sync',
      description: 'Sync remote MCP server and discover its tools from configured secrets.',
      accessLevel: 'write',
      source: 'local',
      execute: async () => {
        const res = await mcpSync.sync();
        return {
          ...res,
          formattedText: res.error
            ? `MCP sync (${res.serverId}): ${res.error}`
            : `Synced ${res.syncedCount} tools from "${res.serverId}".`,
        };
      },
    });
  }

  if (!tools.list().some((t) => t.name === 'tool.dispatch')) {
    tools.register({
      name: 'tool.dispatch',
      description: 'Dispatch a named local or synced MCP tool with parsed arguments.',
      accessLevel: 'read',
      source: 'local',
      execute: async (input, context) => {
        const toolName =
          typeof input.toolName === 'string' ? input.toolName.trim() : '';
        if (!toolName) {
          throw new Error('Specify a tool name, e.g. /uma uma_version.');
        }
        const args =
          input.args && typeof input.args === 'object' && !Array.isArray(input.args)
            ? (input.args as Record<string, unknown>)
            : {};
        const res = await tools.execute(toolName, args, context);
        if (!res.ok) {
          throw new Error(res.error ?? `Tool "${toolName}" failed.`);
        }
        return res.output;
      },
    });
  }

  router.registerRoute({
    id: 'tools.web.search',
    description: 'Search the web using /search <query> or search <query>',
    match: (msg) => /^(?:\/?search|\/?websearch)\s+\S+/i.test(msg.text.trim()),
    extractInput: (msg) => ({
      query: msg.text.trim().replace(/^(?:\/?search|\/?websearch)\s+/i, '').trim(),
    }),
    targetKind: 'tool',
    targetName: 'web.search',
  });

  router.registerRoute({
    id: 'tools.web.research',
    description: 'Research top web pages using /research <topic> or research <topic>',
    match: (msg) => /^(?:\/?research|\/?webresearch)\s+\S+/i.test(msg.text.trim()),
    extractInput: (msg) => ({
      query: msg.text.trim().replace(/^(?:\/?research|\/?webresearch)\s+/i, '').trim(),
    }),
    targetKind: 'tool',
    targetName: 'web.research',
  });

  router.registerRoute({
    id: 'tools.mcp.ask',
    description: 'Query LilyAi Umakraft hub using /ask <question> or lily <question>',
    match: (msg) => /^(?:\/ask|\/lily|lily)\s+\S+/i.test(msg.text.trim()),
    extractInput: (msg) => ({
      question: msg.text.trim().replace(/^(?:\/ask|\/lily|lily)\s+/i, '').trim(),
    }),
    targetKind: 'tool',
    targetName: 'lily_ask',
  });

  router.registerRoute({
    id: 'tools.mcp.sync',
    description: 'Refresh remote MCP tools using /mcp-sync or /mcp_sync',
    match: (msg) => /^\/?(?:mcp-sync|mcp_sync|mcp sync)$/i.test(msg.text.trim()),
    extractInput: () => ({}),
    targetKind: 'tool',
    targetName: 'mcp.sync',
  });

  router.registerRoute({
    id: 'tools.mcp.dispatch',
    description: 'Invoke a synced tool using /uma <toolName> [args] or /tool <toolName> [args]',
    match: (msg) => /^\/(?:uma|tool)\s+\S+/i.test(msg.text.trim()),
    extractInput: (msg) => {
      const rest = msg.text.trim().replace(/^\/(?:uma|tool)\s+/i, '').trim();
      const spaceIdx = rest.search(/\s/);
      const toolName = spaceIdx === -1 ? rest : rest.slice(0, spaceIdx);
      const rawArgs = spaceIdx === -1 ? '' : rest.slice(spaceIdx + 1);
      return {
        toolName,
        args: parseCommandArgs(rawArgs, toolName),
      };
    },
    targetKind: 'tool',
    targetName: 'tool.dispatch',
  });
}
