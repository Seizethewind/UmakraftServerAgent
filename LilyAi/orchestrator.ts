import {
  createDiscordAdapter, createDiscordApi, createDiscordGateway,
  type DiscordAdapter, type DiscordApi, type DiscordConfig, type DiscordGateway,
} from '../Discord/index.ts';
import {
  createMcpBridge, createMcpSecretSyncer, type McpBridge, type McpSecretSyncer,
} from '../Mcp/index.ts';
import {
  createTelegramAdapter, createTelegramApi, createTelegramPoller, createTelegramUpdateProcessor, registerTelegramMobileRoutes,
  type ProcessedUpdateResult, type TelegramAdapter, type TelegramApi, type TelegramConfig, type TelegramPoller, type TelegramRawUpdate,
} from '../Telegram/index.ts';
import {createToolRegistry, registerDefaultWebTools, type ToolRegistry} from '../Tools/index.ts';
import {createAgentCore, type AgentCore} from './AgentCore/index.ts';
import {createAgentProfileStore, createMediaAttachmentService, type AgentProfileStore, type MediaAttachmentService} from './AgentProfile/index.ts';
import {registerBuiltInAgentTools} from './agentToolWiring.ts';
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
import {createUnverifiedDocsStore, type UnverifiedDocsStore} from './Docs/index.ts';
import {createGatewayRuntime, type ApiKeyStore, type GatewayRuntime} from './Gateway/index.ts';
import {createKnowledgeStore, type KnowledgeStore} from './Knowledge/index.ts';
import {createLearningStore, type LearningStore} from './Learning/index.ts';
import {registerLilyAiToolRoutes} from './mcpToolRoutes.ts';
import {
  createMemoryStore, createProjectBlueprintStore, createRollingSummaryStore, summarizeOverflowTurns,
  type MemoryStore, type ProjectBlueprintStore, type RollingSummaryStore,
} from './Memory/index.ts';
import {
  createGeminiProvider,
  createModelRouter,
  createOpenAiCompatibleProvider,
  type ModelRouter,
} from './ModelRouter/index.ts';
import {createPersonalityManager, type PersonalityManager} from './Personality/index.ts';
import {createRoleManager, type RoleManager} from './Role/index.ts';
import {
  createRosterStore,
  createRosterSyncService,
  type RosterStore,
  type RosterSyncService,
} from './Roster/index.ts';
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
  summaries: RollingSummaryStore;
  projectMemory: ProjectBlueprintStore;
  personality: PersonalityManager;
  agentProfile: AgentProfileStore;
  mediaService: MediaAttachmentService;
  tasks: TaskManager;
  knowledge: KnowledgeStore;
  unverifiedDocs: UnverifiedDocsStore;
  apiKeys: ApiKeyStore;
  gateway: GatewayRuntime;
  learning: LearningStore;
  behavior: BehaviorEngine;
  modelRouter: ModelRouter;
  conversation: ConversationEngine;
  tools: ToolRegistry;
  mcp: McpBridge;
  mcpSync: McpSecretSyncer;
  persistence: PersistenceTracker;
  usageLogs: UsageLogStore;
  roster: RosterStore;
  rosterSync: RosterSyncService;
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
  const mcpSync = createMcpSecretSyncer({bridge: mcp, upsertTool: (t) => tools.upsert(t), removeTool: (n) => tools.remove?.(n)});
  const telegramConfig = config.telegram ?? {
    botTokenEnvVar: 'TELEGRAM_BOT_TOKEN',
    webhookSecretEnvVar: 'TELEGRAM_WEBHOOK_SECRET',
    allowedUserIdsEnvVar: 'TELEGRAM_ALLOWED_USER_IDS',
  };
  const roles = createRoleManager({
    ownerIdsEnvVar: telegramConfig.allowedUserIdsEnvVar,
    operatorIdsEnvVar: 'LILYAI_OPERATOR_IDS',
    persistDir,
    onPermissionModeChange: hooksSync.roles.onPermissionModeChange,
  });
  const topics = createTopicClassifier();
  const memory = createMemoryStore({persistDir, hooks: hooksSync.memory});
  const summaries = createRollingSummaryStore({persistDir, hooks: hooksSync.summaries});
  const projectMemory = createProjectBlueprintStore({persistDir, hooks: hooksSync.projectMemory});
  const personality = createPersonalityManager({persistDir, hooks: hooksSync.personality});
  const agentProfile = createAgentProfileStore({persistDir, hooks: hooksSync.agentProfile});
  const mediaService = createMediaAttachmentService(agentProfile);
  const tasks = createTaskManager({persistDir, hooks: hooksSync.tasks});
  const knowledge = createKnowledgeStore({persistDir, hooks: hooksSync.knowledge});
  const unverifiedDocs = createUnverifiedDocsStore({persistDir, hooks: hooksSync.unverifiedDocs});
  const gateway = createGatewayRuntime({persistDir, keyHooks: hooksSync.apiKeys, onResilienceUpdate: hooksSync.onGatewayResilienceUpdate});
  const apiKeys = gateway.apiKeys;
  const learning = createLearningStore({persistDir, hooks: hooksSync.learning});
  const behavior = createBehaviorEngine();
  const usageLogs = createUsageLogStore({persistDir, onInsert: hooksSync.usage.onInsert});
  const modelRouter = createModelRouter({
    onUsage: (event) => usageLogs.record(event),
    getAgentProfile: () => agentProfile.getProfile(),
  });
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

  const roster = createRosterStore({persistDir, hooks: hooksSync.roster});
  const rosterSync = createRosterSyncService({roster, discordApi, mcpSync, tools});

  registerSystemCapabilities({router, tools, roles, mcp, discordApi, telegramApi});
  registerTelegramMobileRoutes({router, tools, mcp});
  registerLilyAiToolRoutes({router, tools, mcpSync});
  registerBuiltInAgentTools({tools, mcp, mcpSync, memory, knowledge, tasks, discordApi, telegramApi, roster, rosterSync, projectMemory, summaries, roles, agentProfile, mediaService});
  void mcpSync.sync();

  const hooks = buildBehaviorToolHooks({tools, roles});
  const hybridRecall = buildAgentHybridRecall({tracker: persistence, memory, knowledge, projectMemory});
  const agent = createAgentCore({
    router, roles, topics, memory, personality, agentProfile, tasks, knowledge, learning, behavior,
    modelRouter, conversation, tools, mcpSync, roster, rosterSync, summaries, hybridRecall, ...hooks,
    onTurnRecorded: (m) => void summarizeOverflowTurns({summaries, memory, modelRouter, conversationId: m.conversationId, senderId: m.senderId}),
  });
  const channelRouter: LilyAiRouter = {
    registerRoute: router.registerRoute, registerCapability: router.registerCapability, listRoutes: router.listRoutes,
    dispatch: async (message) => (await agent.processMessage(message)).response,
  };
  const claimInboundOnce = createInboundDeduper(() => persistence.bundle);
  const discord = createDiscordAdapter(discordConfig, channelRouter, discordApi, mediaService.resolveAttachmentBuffer);
  const discordGateway = createDiscordGateway(discordConfig, discordApi, discord, (id) => claimInboundOnce(`discord:${id}`));
  const telegram = createTelegramAdapter(telegramConfig, channelRouter, telegramApi, mediaService.resolveAttachmentBuffer);
  const processTelegramUpdate = createTelegramUpdateProcessor(telegramApi, telegram, (id) => claimInboundOnce(`telegram:${id}`));
  const telegramPoller = createTelegramPoller(telegramApi, processTelegramUpdate);
  const stores = {memory, summaries, projectMemory, knowledge, unverifiedDocs, apiKeys, resilience: gateway.resilience, learning, tasks, personality, agentProfile, roles, conversation, mcp, usageLogs, roster};

  return {
    agent, router, roles, topics, memory, summaries, projectMemory, personality, agentProfile, mediaService, tasks, knowledge, unverifiedDocs, apiKeys, gateway, learning,
    behavior, modelRouter, conversation, tools, mcp, mcpSync, persistence, usageLogs,
    roster, rosterSync, localSnapshotReaders: buildLocalSnapshotReaders(stores),
    initPersistence: async () => { const ok = await hydrateLilyFromNeon(persistence, stores); if (ok) await mcpSync.sync(); return ok; },
    discord, discordApi, discordGateway, telegram, telegramApi, telegramPoller, processTelegramUpdate,
  };
}
