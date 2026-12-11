export {
  EMBEDDING_DIMENSIONS,
  embedText,
  isEmbeddingsAvailable,
  probeEmbeddingStatus,
  resolveRouterEmbeddingEndpoint,
  type EmbeddingProbeReport,
} from './embeddingService.ts';
export {fitEmbeddingDimensions, toVectorLiteral} from './vectorMath.ts';
export {connectNeonDatabase} from './neonClient.ts';
export type {LilyNeonDb, NeonConnectionBundle} from './neonClient.ts';
export {
  deleteDialogueStateFromNeon,
  deleteMcpServerFromNeon,
  upsertDialogueStateToNeon,
  upsertMcpServerToNeon,
  upsertPersonalityProfileToNeon,
  upsertSystemSettingToNeon,
  upsertTaskToNeon,
  deleteTaskFromNeon,
} from './neonConfigRepos.ts';
export {
  loadAllStateFromNeon,
  queryNeonTableCounts,
  type PersistenceCounts,
} from './neonHydration.ts';
export {
  deleteKnowledgeFromNeon,
  loadKnowledgeFromNeon,
  searchKnowledgeHybrid,
  upsertKnowledgeToNeon,
} from './neonKnowledgeRepo.ts';
export {
  deletePreferenceFromNeon,
  insertEvaluationToNeon,
  insertFeedbackToNeon,
  loadLearningFromNeon,
  queryEvaluationsFromNeon,
  upsertPreferenceToNeon,
} from './neonLearningRepo.ts';
export {
  deleteConversationTurnsFromNeon,
  deleteMemoryFactFromNeon,
  insertMemoryTurnToNeon,
  loadMemoryFromNeon,
  queryTurnsFromNeon,
  upsertMemoryFactToNeon,
} from './neonMemoryRepo.ts';
export {searchMemoryFactsHybrid} from './neonMemorySearch.ts';
export type {HybridSearchHit} from './neonMemoryRepo.ts';
export {
  buildProjectMemoryDdl,
  deleteBlueprintFromNeon,
  deleteProjectMemoryFromNeon,
  loadProjectStateFromNeon,
  searchProjectMemoryHybrid,
  upsertBlueprintToNeon,
  upsertProjectMemoryToNeon,
} from './neonProjectMemoryRepo.ts';
export {PersistenceTracker} from './persistenceGateway.ts';
export type {
  LocalSnapshotReaders,
  PersistenceDriverMode,
  PersistenceStatusReport,
} from './persistenceGateway.ts';
export {
  decryptJsonPayload,
  encryptJsonPayload,
  isCryptoKeyConfigured,
} from './secretCipher.ts';
export {
  buildStorePersistenceHooks,
  hydrateLilyFromNeon,
  syncKnowledgeUpsertNow,
} from './lilyHydrationWire.ts';
export {buildLocalSnapshotReaders, type LilyCoreStores} from './snapshotReaders.ts';
export {buildAgentHybridRecall, type HybridRecallParams} from './hybridRecall.ts';
export {
  insertModelUsageToNeon,
  loadModelUsageFromNeon,
} from './neonUsageRepo.ts';
export {
  aggregateUsageRows,
  createUsageLogStore,
  type UsageChartBucket,
  type UsageChartPeriod,
  type UsageLogStore,
  type UsageSummarySnapshot,
  type UsageWindowSummary,
} from './usageAnalytics.ts';
export {createInboundDeduper, type ClaimInboundFn} from './neonDedupe.ts';
export {
  ROSTER_DDL_STATEMENTS,
  countRosterFromNeon,
  deleteRosterMemberFromNeon,
  loadRosterFromNeon,
  upsertRosterMemberToNeon,
} from './neonRosterRepo.ts';
export {
  SUMMARY_DDL_STATEMENTS,
  deleteConversationSummariesFromNeon,
  deleteSummaryFromNeon,
  loadSummariesFromNeon,
  upsertSummaryToNeon,
} from './neonSummaryRepo.ts';
export {
  UNVERIFIED_DOCS_DDL_STATEMENTS,
  deleteUnverifiedDocFromNeon,
  loadUnverifiedDocsFromNeon,
  upsertUnverifiedDocToNeon,
} from './neonUnverifiedDocsRepo.ts';
export {
  API_KEYS_DDL_STATEMENTS,
  deleteApiKeyFromNeon,
  incrementApiKeyUsageInNeon,
  loadApiKeysFromNeon,
  upsertApiKeyToNeon,
} from './neonApiKeysRepo.ts';
export {
  AGENT_PROFILE_DDL_STATEMENTS,
  buildAgentProfileHooks,
  countAgentEmotesFromNeon,
  deleteAgentEmoteFromNeon,
  hydrateAgentProfileFromNeon,
  insertAgentEmoteToNeon,
  loadAgentProfileFromNeon,
  upsertAgentProfileToNeon,
} from './neonAgentProfileRepo.ts';
