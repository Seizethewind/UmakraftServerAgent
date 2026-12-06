import {
  createDiscordAdapter,
  createDiscordApi,
  createDiscordCapabilityHandler,
  type DiscordAdapter,
  type DiscordApi,
  type DiscordConfig,
} from '../Discord/index.ts';
import {
  createMcpBridge,
  createMcpSecretSyncer,
  type McpBridge,
  type McpSecretSyncer,
} from '../Mcp/index.ts';
import {
  createTelegramAdapter,
  createTelegramApi,
  createTelegramCapabilityHandler,
  createTelegramPoller,
  createTelegramUpdateProcessor,
  parseAllowedUserIds,
  registerTelegramMobileRoutes,
  type ProcessedUpdateResult,
  type TelegramAdapter,
  type TelegramApi,
  type TelegramConfig,
  type TelegramPoller,
  type TelegramRawUpdate,
} from '../Telegram/index.ts';
import {
  createToolRegistry,
  registerDefaultWebTools,
  type ToolRegistry,
} from '../Tools/index.ts';
import {createAgentCore, type AgentCore} from './AgentCore/index.ts';
import {createMemoryStore, type MemoryStore} from './Memory/index.ts';
import {
  createPersonalityManager,
  type PersonalityManager,
} from './Personality/index.ts';
import {createRoleManager, type RoleManager} from './Role/index.ts';
import {createRouter} from './Router/index.ts';
import {createTaskManager, type TaskManager} from './Task/index.ts';
import {createTopicClassifier, type TopicClassifier} from './Topic/index.ts';
import {
  assertMcpToolAuthorized,
  registerLilyAiToolRoutes,
} from './mcpToolRoutes.ts';
import type {LilyAiRouter} from './types.ts';

export interface OrchestratorConfig {
  discord?: DiscordConfig;
  telegram?: TelegramConfig;
  persistDir?: string;
}

export interface LilyAiSystem {
  agent: AgentCore;
  router: LilyAiRouter;
  roles: RoleManager;
  topics: TopicClassifier;
  memory: MemoryStore;
  personality: PersonalityManager;
  tasks: TaskManager;
  tools: ToolRegistry;
  mcp: McpBridge;
  mcpSync: McpSecretSyncer;
  discord: DiscordAdapter;
  discordApi: DiscordApi;
  telegram: TelegramAdapter;
  telegramApi: TelegramApi;
  telegramPoller: TelegramPoller;
  processTelegramUpdate: (raw: TelegramRawUpdate) => Promise<ProcessedUpdateResult>;
}

export function createLilyAiSystem(
  config: OrchestratorConfig = {},
): LilyAiSystem {
  const persistDir = config.persistDir ?? process.env.LILYAI_DATA_DIR;
  const router = createRouter();
  const tools = createToolRegistry();
  registerDefaultWebTools(tools);
  const mcp = createMcpBridge({persistDir});
  const mcpSync = createMcpSecretSyncer({
    bridge: mcp,
    upsertTool: (tool) => tools.upsert(tool),
  });

  const telegramConfig = config.telegram ?? {
    botTokenEnvVar: 'TELEGRAM_BOT_TOKEN',
    webhookSecretEnvVar: 'TELEGRAM_WEBHOOK_SECRET',
    allowedUserIdsEnvVar: 'TELEGRAM_ALLOWED_USER_IDS',
  };

  const roles = createRoleManager({
    ownerIds: Array.from(
      parseAllowedUserIds(telegramConfig.allowedUserIdsEnvVar),
    ),
    operatorIds: Array.from(parseAllowedUserIds('LILYAI_OPERATOR_IDS')),
  });
  const topics = createTopicClassifier();
  const memory = createMemoryStore({persistDir});
  const personality = createPersonalityManager();
  const tasks = createTaskManager({persistDir});

  const discordConfig = config.discord ?? {botTokenEnvVar: 'DISCORD_BOT_TOKEN'};
  const discordApi = createDiscordApi({
    botTokenEnvVar: discordConfig.botTokenEnvVar,
  });
  const telegramApi = createTelegramApi({
    botTokenEnvVar: telegramConfig.botTokenEnvVar,
    webhookSecretEnvVar: telegramConfig.webhookSecretEnvVar,
    allowedUserIdsEnvVar: telegramConfig.allowedUserIdsEnvVar,
  });

  router.registerCapability('tool', async (invocation) => {
    const effectiveTool =
      invocation.target === 'tool.dispatch' &&
      typeof invocation.input.toolName === 'string'
        ? invocation.input.toolName.trim()
        : invocation.target;
    if (invocation.target === 'mcp.sync') {
      const role = roles.resolveRole(invocation.source);
      if (role.id !== 'owner') {
        throw new Error(`Role "${role.id}" cannot run mcp.sync; owner role required.`);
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
  registerTelegramMobileRoutes({router, tools, mcp});
  registerLilyAiToolRoutes({router, tools, mcpSync});

  void mcpSync.sync();

  const agent = createAgentCore({
    router,
    roles,
    topics,
    memory,
    personality,
    tasks,
  });

  const channelRouter: LilyAiRouter = {
    registerRoute: router.registerRoute,
    registerCapability: router.registerCapability,
    listRoutes: router.listRoutes,
    dispatch: async (message) => (await agent.processMessage(message)).response,
  };

  const discord = createDiscordAdapter(discordConfig, channelRouter, discordApi);
  const telegram = createTelegramAdapter(telegramConfig, channelRouter, telegramApi);
  const processTelegramUpdate = createTelegramUpdateProcessor(telegramApi, telegram);
  const telegramPoller = createTelegramPoller(telegramApi, processTelegramUpdate);

  return {
    agent,
    router,
    roles,
    topics,
    memory,
    personality,
    tasks,
    tools,
    mcp,
    mcpSync,
    discord,
    discordApi,
    telegram,
    telegramApi,
    telegramPoller,
    processTelegramUpdate,
  };
}
