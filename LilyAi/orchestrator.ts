import {createDiscordAdapter, type DiscordAdapter, type DiscordConfig} from '../Discord/index.ts';
import {createMcpBridge, type McpBridge} from '../Mcp/index.ts';
import {createTelegramAdapter, type TelegramAdapter, type TelegramConfig} from '../Telegram/index.ts';
import {createToolRegistry, type ToolRegistry} from '../Tools/index.ts';
import {createRouter} from './router.ts';
import type {LilyAiRouter} from './types.ts';

export interface OrchestratorConfig {
  discord?: DiscordConfig;
  telegram?: TelegramConfig;
}

export interface LilyAiSystem {
  router: LilyAiRouter;
  tools: ToolRegistry;
  mcp: McpBridge;
  discord: DiscordAdapter;
  telegram: TelegramAdapter;
}

export function createLilyAiSystem(
  config: OrchestratorConfig = {},
): LilyAiSystem {
  const router = createRouter();
  const tools = createToolRegistry();
  const mcp = createMcpBridge();

  router.registerCapability('tool', async (invocation) => {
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
    const result = await mcp.invoke(invocation.target, invocation.input);
    if (!result.ok) {
      throw new Error(result.error ?? `MCP "${invocation.target}" failed.`);
    }
    return result.output;
  });

  const discord = createDiscordAdapter(
    config.discord ?? {botTokenEnvVar: 'DISCORD_BOT_TOKEN'},
    router,
  );

  const telegram = createTelegramAdapter(
    config.telegram ?? {botTokenEnvVar: 'TELEGRAM_BOT_TOKEN'},
    router,
  );

  return {
    router,
    tools,
    mcp,
    discord,
    telegram,
  };
}
