export {createAgentCore} from './AgentCore/index.ts';
export type {
  AgentCore,
  AgentCoreDeps,
  AgentProcessResult,
  AgentTrace,
  ConversationTrace,
} from './AgentCore/index.ts';
export {createBehaviorEngine} from './Behavior/index.ts';
export type {
  BehaviorAction,
  BehaviorEngine,
  BehaviorEvaluation,
  PendingConfirmation,
} from './Behavior/index.ts';
export {buildTurnContext} from './Context/index.ts';
export type {ContextInputs, TurnContext} from './Context/index.ts';
export {
  createConversationEngine,
  DEFAULT_CONVERSATION_POLICY,
} from './Conversation/index.ts';
export type {
  ConversationEngine,
  ConversationEngineOptions,
  ConversationEvaluation,
  ConversationIntent,
  ConversationPlan,
  ConversationPolicy,
  ConversationStyleId,
  DialoguePhase,
  DialogueState,
  EmotionSignal,
  IntentAnalysis,
  ResponseStrategyMode,
  SpeechAct,
  StyleProfile,
} from './Conversation/index.ts';
export {
  getSystemSecretsStatus,
  syncDotenvWithSystemSecrets,
} from './envSecrets.ts';
export type {EnvSecretStatus, SystemSecretsSnapshot} from './envSecrets.ts';
export {probeAllSystemSecrets} from './secretProbe.ts';
export type {
  ProbeStatus,
  SecretProbeDeps,
  SecretProbeReport,
  ServiceProbeResult,
} from './secretProbe.ts';
export {createLilyAiExpressRouter} from './httpRouter.ts';
export type {LilyAiHttpDeps} from './httpRouter.ts';
export {createApiKeyStore, createGatewayExpressRouter, createGatewayRuntime, UpstreamGatewayError} from './Gateway/index.ts';
export type {
  ApiKeyScope, ApiKeyStatus, ApiKeyStore, CreateApiKeyInput, CreateApiKeyResult,
  GatewayResilienceSnapshot, GatewayRuntime, ModelHealthStatus, OpenAiGatewayDeps,
  PlatformApiKeyView, RouterResilienceConfig, VerifiedApiKeyIdentity,
} from './Gateway/index.ts';
export {
  MAX_UPLOAD_BYTES,
  createUnverifiedDocsStore,
  deriveTitleFromFilename,
  extractDocumentText,
  normalizeExtractedText,
  resolveDocSourceType,
  rewriteDocumentSectionBySection,
  splitTextIntoChunks,
} from './Docs/index.ts';
export type {
  CreateUnverifiedDocInput,
  DocSourceType,
  ExtractDocInput,
  ExtractedDocument,
  RewriteDocumentParams,
  RewriteDocumentResult,
  RewriteProgress,
  UnverifiedDoc,
  UnverifiedDocStatus,
  UnverifiedDocView,
  UnverifiedDocsHooks,
  UnverifiedDocsStore,
  UnverifiedDocsStoreOptions,
  UpdateUnverifiedDocInput,
} from './Docs/index.ts';
export {createKnowledgeStore} from './Knowledge/index.ts';
export type {
  AddKnowledgeInput,
  KnowledgeEntry,
  KnowledgeStore,
  KnowledgeStoreOptions,
} from './Knowledge/index.ts';
export {createLearningStore} from './Learning/index.ts';
export type {
  ConversationEvalRecord,
  FeedbackEntry,
  FeedbackSignal,
  LearningStore,
  LearningStoreOptions,
  RecordEvalInput,
  RecordFeedbackInput,
} from './Learning/index.ts';
export {
  MEMORY_CATEGORIES, buildDeterministicSummary, buildSummaryKey, createMemoryStore,
  createProjectBlueprintStore, createRollingSummaryStore, defaultCategoriesForChannel,
  normalizeMemoryCategory, normalizeProjectId, scrubMemorySecrets, summarizeOverflowTurns,
} from './Memory/index.ts';
export type {
  BlueprintProposal, MemoryCategory, MemoryFact, MemoryFactFilter, MemoryFactMeta,
  MemoryStore, MemoryStoreOptions, MemoryTurn, MemoryVisibility, ProjectBlueprint,
  ProjectBlueprintPatch, ProjectBlueprintStore, ProjectMemoryEntry, RollingMemorySummary,
  RollingSummaryStore, RollingSummaryStoreHooks, RollingSummaryStoreOptions,
} from './Memory/index.ts';
export {
  createGeminiProvider,
  createModelRouter,
  createOpenAiCompatibleProvider,
} from './ModelRouter/index.ts';
export type {
  GeminiProviderOptions,
  ModelProvider,
  ModelProviderInput,
  ModelProviderKind,
  ModelProviderOutput,
  ModelProviderSummary,
  ModelRouter,
  OpenAiProviderOptions,
} from './ModelRouter/index.ts';
export {createLilyAiSystem} from './orchestrator.ts';
export type {LilyAiSystem, OrchestratorConfig} from './orchestrator.ts';
export {
  ALL_TOOL_FOCUS_GROUPS, createPersonalityManager, DEFAULT_PROFILES, resolveTaskRoleForTurn,
} from './Personality/index.ts';
export type {
  BuiltInProfileId, PersonalityManager, PersonalityProfile, PersonalityStoreOptions,
  PersonalityTone, TaskRoleMetaEntry, TaskRoleResolution, ToolFocusGroup,
} from './Personality/index.ts';
export {createRoleManager} from './Role/index.ts';
export type {
  RoleId,
  RoleManager,
  RoleManagerOptions,
  RoleProfile,
} from './Role/index.ts';
export {
  ROSTER_SYNC_INTERVAL_MS,
  createRosterStore,
  createRosterSyncService,
  type RosterLinkSource,
  type RosterMemberEntry,
  type RosterStats,
  type RosterStore,
  type RosterSyncReport,
  type RosterSyncService,
} from './Roster/index.ts';
export {createRouter} from './Router/index.ts';
export type {ExtendedLilyAiRouter} from './Router/index.ts';
export {createTaskManager} from './Task/index.ts';
export type {
  CreateTaskInput,
  LilyTask,
  LilyTaskStatus,
  TaskManager,
  TaskManagerOptions,
} from './Task/index.ts';
export {createTopicClassifier} from './Topic/index.ts';
export type {
  TopicClassifier,
  TopicId,
  TopicMatch,
  TopicRule,
} from './Topic/index.ts';
export type {
  CapabilityHandler,
  CapabilityInvocation,
  CapabilityKind,
  ChannelName,
  LilyAiRouter,
  NormalizedMessage,
  RouteResponse,
  RouteRule,
} from './types.ts';
