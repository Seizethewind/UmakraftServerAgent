import {
  createDiscordCapabilityHandler,
  type DiscordApi,
} from '../Discord/index.ts';
import type {McpBridge} from '../Mcp/index.ts';
import {
  createTelegramCapabilityHandler,
  type TelegramApi,
} from '../Telegram/index.ts';
import type {ToolRegistry} from '../Tools/index.ts';
import type {PendingConfirmation} from './Behavior/index.ts';
import {assertMcpToolAuthorized} from './mcpToolRoutes.ts';
import {canRoleReadProjectMemory, OPERATOR_ONLY_READ_TOOLS} from './projectToolWiring.ts';
import type {RoleManager, RoleProfile} from './Role/index.ts';
import type {ExtendedLilyAiRouter} from './Router/index.ts';
import type {NormalizedMessage, RouteResponse, RouteRule} from './types.ts';

export interface CapabilityWiringDeps {
  router: ExtendedLilyAiRouter;
  tools: ToolRegistry;
  roles: RoleManager;
  mcp: McpBridge;
  discordApi: DiscordApi;
  telegramApi: TelegramApi;
}

export function registerSystemCapabilities(deps: CapabilityWiringDeps): void {
  const {router, tools, roles, mcp, discordApi, telegramApi} = deps;

  router.registerCapability('tool', async (invocation) => {
    const effectiveTool =
      invocation.target === 'tool.dispatch' &&
      typeof invocation.input.toolName === 'string'
        ? invocation.input.toolName.trim()
        : invocation.target;
    if (invocation.target === 'mcp.sync') {
      const role = roles.resolveRole(invocation.source);
      if (role.id !== 'owner' && role.id !== 'operator') {
        throw new Error(`Role "${role.id}" cannot run mcp.sync; owner or operator role required.`);
      }
    }
    assertMcpToolAuthorized(roles, invocation.source, tools, effectiveTool);
    const result = await tools.execute(invocation.target, invocation.input, {
      channel: invocation.source.channel,
      senderId: invocation.source.senderId,
      conversationId: invocation.source.conversationId,
    });
    if (!result.ok) {
      throw new Error(result.error ?? `Tool "${invocation.target}" failed.`);
    }
    return result.output;
  });

  router.registerCapability('mcp', async (invocation) => {
    const role = roles.resolveRole(invocation.source);
    if (role.id !== 'owner' && role.id !== 'operator') {
      throw new Error(`Role "${role.id}" is not permitted to invoke MCP.`);
    }
    const result = await mcp.invoke(invocation.target, invocation.input);
    if (!result.ok) {
      throw new Error(result.error ?? `MCP "${invocation.target}" failed.`);
    }
    return result.output;
  });

  router.registerCapability('discord', createDiscordCapabilityHandler(discordApi));
  router.registerCapability('telegram', createTelegramCapabilityHandler(telegramApi));
}

export function buildBehaviorToolHooks(deps: {
  tools: ToolRegistry;
  roles: RoleManager;
}) {
  const {tools, roles} = deps;

  function isWriteAction(rule: RouteRule, effectiveToolName: string): boolean {
    if (rule.targetKind !== 'tool') return false;
    if (effectiveToolName === 'mcp.sync') return true;
    const meta = tools.list().find((t) => t.name === effectiveToolName);
    return meta?.accessLevel === 'write';
  }

  function authorizeTool(
    role: RoleProfile,
    toolName: string,
    message: NormalizedMessage,
  ): string | null {
    if (OPERATOR_ONLY_READ_TOOLS.has(toolName) && !canRoleReadProjectMemory(role)) {
      return `Role "${role.id}" cannot access "${toolName}"; owner or operator role required.`;
    }
    const meta = tools.list().find((t) => t.name === toolName);
    const isSelfService = toolName === 'roster_link_self';
    if (
      (toolName === 'mcp.sync' || (meta?.accessLevel === 'write' && !isSelfService)) &&
      role.id !== 'owner' &&
      role.id !== 'operator'
    ) {
      return `Role "${role.id}" cannot run write tool "${toolName}"; owner or operator role required.`;
    }
    try {
      assertMcpToolAuthorized(roles, message, tools, toolName);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'Tool authorization failed.';
    }
  }

  async function executeConfirmedTool(
    pending: PendingConfirmation,
    message: NormalizedMessage,
  ): Promise<RouteResponse> {
    const res = await tools.execute(pending.toolName, pending.input, {
      channel: message.channel,
      senderId: message.senderId,
      conversationId: message.conversationId,
    });
    if (!res.ok) {
      return {
        ok: false,
        channel: message.channel,
        conversationId: message.conversationId,
        replyText: res.error ?? `Confirmed tool "${pending.toolName}" failed.`,
        error: res.error,
      };
    }
    const out = res.output;
    const replyText =
      typeof out === 'string'
        ? out
        : out &&
            typeof out === 'object' &&
            'formattedText' in out &&
            typeof (out as {formattedText?: unknown}).formattedText === 'string'
          ? (out as {formattedText: string}).formattedText
          : JSON.stringify(out);

    return {
      ok: true,
      channel: message.channel,
      conversationId: message.conversationId,
      replyText,
      payload: out,
    };
  }

  return {isWriteAction, authorizeTool, executeConfirmedTool};
}
