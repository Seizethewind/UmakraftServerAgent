import type {LilyAiRouter} from '../LilyAi/types.ts';
import type {McpBridge} from '../Mcp/index.ts';
import type {ToolRegistry} from '../Tools/index.ts';

export interface MobileRoutesDeps {
  router: LilyAiRouter;
  tools: ToolRegistry;
  mcp: McpBridge;
}

function registerSystemControlTools(deps: MobileRoutesDeps): void {
  const {tools, router, mcp} = deps;

  if (!tools.list().some((t) => t.name === 'mobile.menu')) {
    tools.register({
      name: 'mobile.menu',
      description: 'Return mobile control summary and available commands.',
      execute: async () =>
        'LilyAi Mobile Control ready. Commands: /status, /routes, /tools, /mcp',
    });
  }

  if (!tools.list().some((t) => t.name === 'mobile.status')) {
    tools.register({
      name: 'mobile.status',
      description: 'Inspect LilyAi router, tools, and MCP counts.',
      execute: async () =>
        `LilyAi Status — Routes: ${router.listRoutes().length}, Tools: ${tools.list().length}, MCP Capabilities: ${mcp.listCapabilities().length}`,
    });
  }

  if (!tools.list().some((t) => t.name === 'mobile.routes')) {
    tools.register({
      name: 'mobile.routes',
      description: 'List registered LilyAi route rules.',
      execute: async () => {
        const list = router.listRoutes();
        return list.map((r) => `${r.id} -> ${r.targetKind}:${r.targetName}`).join('\n');
      },
    });
  }

  if (!tools.list().some((t) => t.name === 'mobile.tools')) {
    tools.register({
      name: 'mobile.tools',
      description: 'List registered local and synced MCP tools.',
      execute: async () => {
        const list = tools.list();
        if (list.length === 0) return 'No tools registered.';
        const local = list.filter((t) => t.source === 'local').map((t) => t.name);
        const mcpTools = list
          .filter((t) => t.source === 'mcp')
          .map((t) => `${t.name} [${t.accessLevel}]`);
        const lines = [`Local (${local.length}): ${local.join(', ')}`];
        if (mcpTools.length > 0) {
          lines.push(`MCP (${mcpTools.length}): ${mcpTools.join(', ')}`);
        }
        return lines.join('\n');
      },
    });
  }

  if (!tools.list().some((t) => t.name === 'mobile.mcp')) {
    tools.register({
      name: 'mobile.mcp',
      description: 'List registered MCP capabilities.',
      execute: async () =>
        mcp
          .listCapabilities()
          .map((c) => `${c.serverId}:${c.name} — ${c.description}`)
          .join('\n') || 'No MCP capabilities registered.',
    });
  }
}

export function registerTelegramMobileRoutes(deps: MobileRoutesDeps): void {
  registerSystemControlTools(deps);
  const {router} = deps;

  const commandMap: Array<[string, string, string]> = [
    ['telegram.mobile.start', '/start', 'mobile.menu'],
    ['telegram.mobile.menu', '/menu', 'mobile.menu'],
    ['telegram.mobile.status', '/status', 'mobile.status'],
    ['telegram.mobile.routes', '/routes', 'mobile.routes'],
    ['telegram.mobile.tools', '/tools', 'mobile.tools'],
    ['telegram.mobile.mcp', '/mcp', 'mobile.mcp'],
  ];

  const existing = new Set(router.listRoutes().map((r) => r.id));
  for (const [id, command, toolName] of commandMap) {
    if (!existing.has(id)) {
      router.registerRoute({
        id,
        description: `Mobile Telegram control command ${command}`,
        match: (msg) =>
          msg.channel === 'telegram' &&
          msg.text.trim().toLowerCase().startsWith(command),
        targetKind: 'tool',
        targetName: toolName,
      });
    }
  }
}
