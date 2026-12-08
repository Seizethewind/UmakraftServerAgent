import {
  createDiscordAdapter,
  createDiscordApi,
  createDiscordGateway,
  type DiscordAdapter,
  type DiscordApi,
  type DiscordConfig,
  type DiscordGateway,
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
  registerTelegramMobileRoutes,
  type ProcessedUpdateResult,
  type TelegramAdapter,
  type TelegramApi,
  type TelegramConfig,
  type TelegramPoller,
  type TelegramRawUpdate,
} from '../Telegram/index.ts';
import {createToolRegistry, registerDefaultWebTools, type ToolRegistry} from '../Tools/index.ts';
import {createAgentCore, type AgentCore} from './AgentCore/index.ts';
import {createBehaviorEngine, type BehaviorEngine} from './Behavior/index.ts';
import {buildBehaviorToolHooks, registerSystemCapabilities} from './capabilityWiring.ts';
import {createConversationEngine, type ConversationEngine} from './Conversation/index.ts';
import {
  buildAgentHybridRecall,
  buildLocalSnapshotReaders,
  buildStorePersistenceHooks,
  createInboundDeduper,
  createUsageLogStore,
  hydrateLilyFromNeon,
  type LocalSnapshotReaders,
  PersistenceTracker,
  type UsageLogStore,
} from './Database/index.ts';
import {createKnowledgeStore, type KnowledgeStore} from './Knowledge/index.ts';
import {createLearningStore, type LearningStore} from './Learning/index.ts';
import {registerLilyAiToolRoutes} from './mcpToolRoutes.ts';
import {createMemoryStore, type MemoryStore} from './Memory/index.ts';
import {
  createGeminiProvider,
  createModelRouter,
  createOpenAiCompatibleProvider,
  type ModelRouter,
} from './ModelRouter/index.ts';
import {createPersonalityManager, type PersonalityManager} from './Personality/index.ts';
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
  persistence: PersistenceTracker;
  usageLogs: UsageLogStore;
  localSnapshotReaders: LocalSnapshotReaders;
  initPersistence: () => Promise<boolean>;
  discord: DiscordAdapter;
  discordApi: DiscordApi;
  discordGateway: DiscordGateway;
  telegram: TelegramAdapter;
  telegramApi: TelegramApi;
  telegramPoller: TelegramPoller;
  processTelegramUpdate: (raw: TelegramRawUpdate) => Promise<ProcessedUpdateResult>;
}

export function createLilyAiSystem(config: OrchestratorConfig = {}): LilyAiSystem {
  const persistDir = config.persistDir ?? process.env.LILYAI_DATA_DIR;
  const persistence = new PersistenceTracker(persistDir);
  const hooksSync = buildStorePersistenceHooks(persistence);
  const router = createRouter();
  const tools = createToolRegistry();
  registerDefaultWebTools(tools);
  const mcp = createMcpBridge({persistDir, storage: hooksSync.mcp});
  const mcpSync = createMcpSecretSyncer({bridge: mcp, upsertTool: (tool) => tools.upsert(tool)});
  const telegramConfig = config.telegram ?? {
    botTokenEnvVar: 'TELEGRAM_BOT_TOKEN',
    webhookSecretEnvVar: 'TELEGRAM_WEBHOOK_SECRET',
    allowedUserIdsEnvVar: 'TELEGRAM_ALLOWED_USER_IDS',
  };
  const roles = createRoleManager({
    ownerIdsEnvVar: telegramConfig.allowedUserIdsEnvVar,
    operatorIdsEnvVar: 'LILYAI_OPERATOR_IDS',
  });
  const topics = createTopicClassifier();
  const memory = createMemoryStore({persistDir, hooks: hooksSync.memory});
  const personality = createPersonalityManager({persistDir, hooks: hooksSync.personality});
  const tasks = createTaskManager({persistDir, hooks: hooksSync.tasks});
  const knowledge = createKnowledgeStore({persistDir, hooks: hooksSync.knowledge});
  const learning = createLearningStore({persistDir, hooks: hooksSync.learning});
  const behavior = createBehaviorEngine();
  const usageLogs = createUsageLogStore({persistDir, onInsert: hooksSync.usage.onInsert});
  const modelRouter = createModelRouter({onUsage: (event) => usageLogs.record(event)});
  const openAiProvider = createOpenAiCompatibleProvider();
  const geminiProvider = createGeminiProvider();
  modelRouter.registerProvider(openAiProvider);
  modelRouter.registerProvider(geminiProvider);
  if (openAiProvider.isAvailable()) modelRouter.setActiveProvider(openAiProvider.id);
  else if (geminiProvider.isAvailable()) modelRouter.setActiveProvider(geminiProvider.id);
  const conversation = createConversationEngine({
    persistDir,
    stateHooks: hooksSync.dialogue,
    onPolicyUpdate: hooksSync.onPolicyUpdate,
  });
  const discordConfig = config.discord ?? {botTokenEnvVar: 'DISCORD_BOT_TOKEN'};
  const discordApi = createDiscordApi({botTokenEnvVar: discordConfig.botTokenEnvVar});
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
  const hybridRecall = buildAgentHybridRecall({tracker: persistence, memory, knowledge});
  const agent = createAgentCore({
    router, roles, topics, memory, personality, tasks,
    knowledge, learning, behavior, modelRouter, conversation,
    hybridRecall, ...hooks,
  });
  const channelRouter: LilyAiRouter = {
    registerRoute: router.registerRoute,
    registerCapability: router.registerCapability,
    listRoutes: router.listRoutes,
    dispatch: async (message) => (await agent.processMessage(message)).response,
  };
  const claimInboundOnce = createInboundDeduper(() => persistence.bundle);
  const discord = createDiscordAdapter(discordConfig, channelRouter, discordApi);
  const discordGateway = createDiscordGateway(
    discordConfig,
    discordApi,
    discord,
    (id) => claimInboundOnce(`discord:${id}`),
  );
  const telegram = createTelegramAdapter(telegramConfig, channelRouter, telegramApi);
  const processTelegramUpdate = createTelegramUpdateProcessor(
    telegramApi,
    telegram,
    (id) => claimInboundOnce(`telegram:${id}`),
  );
  const telegramPoller = createTelegramPoller(telegramApi, processTelegramUpdate);
  const stores = {memory, knowledge, learning, tasks, personality, conversation, mcp, usageLogs};

  return {
    agent, router, roles, topics, memory, personality, tasks, knowledge, learning,
    behavior, modelRouter, conversation, tools, mcp, mcpSync, persistence, usageLogs,
    localSnapshotReaders: buildLocalSnapshotReaders(stores),
    initPersistence: () => hydrateLilyFromNeon(persistence, stores),
    discord, discordApi, discordGateway, telegram, telegramApi, telegramPoller, processTelegramUpdate,
  };
}
