import {
  createDiscordAdapter,
  createDiscordApi,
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
import {createBehaviorEngine, type BehaviorEngine} from './Behavior/index.ts';
import {
  buildBehaviorToolHooks,
  registerSystemCapabilities,
} from './capabilityWiring.ts';
import {
  createConversationEngine,
  type ConversationEngine,
} from './Conversation/index.ts';
import {createKnowledgeStore, type KnowledgeStore} from './Knowledge/index.ts';
import {createLearningStore, type LearningStore} from './Learning/index.ts';
import {registerLilyAiToolRoutes} from './mcpToolRoutes.ts';
import {createMemoryStore, type MemoryStore} from './Memory/index.ts';
import {
  createModelRouter,
  createOpenAiCompatibleProvider,
  type ModelRouter,
} from './ModelRouter/index.ts';
import {
  createPersonalityManager,
  type PersonalityManager,
} from './Personality/index.ts';
import {createRoleManager, type RoleManager} from './Role/index.ts';
import {createRouter} from './Router/index.ts';
import {createTaskManager, type TaskManager} from './Task/index.ts';
import {createTopicClassifier, type TopicClassifier} from './Topic/index.ts';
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
  knowledge: KnowledgeStore;
  learning: LearningStore;
  behavior: BehaviorEngine;
  modelRouter: ModelRouter;
  conversation: ConversationEngine;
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
    ownerIds: Array.from(parseAllowedUserIds(telegramConfig.allowedUserIdsEnvVar)),
    operatorIds: Array.from(parseAllowedUserIds('LILYAI_OPERATOR_IDS')),
  });
  const topics = createTopicClassifier();
  const memory = createMemoryStore({persistDir});
  const personality = createPersonalityManager({persistDir});
  const tasks = createTaskManager({persistDir});
  const knowledge = createKnowledgeStore({persistDir});
  const learning = createLearningStore({persistDir});
  const behavior = createBehaviorEngine();
  const modelRouter = createModelRouter();
  const openAiProvider = createOpenAiCompatibleProvider();
  modelRouter.registerProvider(openAiProvider);
  if (openAiProvider.isAvailable()) {
    modelRouter.setActiveProvider(openAiProvider.id);
  }
  const conversation = createConversationEngine({persistDir});

  const discordConfig = config.discord ?? {botTokenEnvVar: 'DISCORD_BOT_TOKEN'};
  const discordApi = createDiscordApi({
    botTokenEnvVar: discordConfig.botTokenEnvVar,
  });
  const telegramApi = createTelegramApi({
    botTokenEnvVar: telegramConfig.botTokenEnvVar,
    webhookSecretEnvVar: telegramConfig.webhookSecretEnvVar,
    allowedUserIdsEnvVar: telegramConfig.allowedUserIdsEnvVar,
  });

  registerSystemCapabilities({router, tools, roles, mcp, discordApi, telegramApi});
  registerTelegramMobileRoutes({router, tools, mcp});
  registerLilyAiToolRoutes({router, tools, mcpSync});
  void mcpSync.sync();

  const hooks = buildBehaviorToolHooks({tools, roles});
  const agent = createAgentCore({
    router,
    roles,
    topics,
    memory,
    personality,
    tasks,
    knowledge,
    learning,
    behavior,
    modelRouter,
    conversation,
    ...hooks,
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
    knowledge,
    learning,
    behavior,
    modelRouter,
    conversation,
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
