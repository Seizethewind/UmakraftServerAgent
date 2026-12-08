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
  searchMemoryFactsHybrid,
  upsertMemoryFactToNeon,
} from './neonMemoryRepo.ts';
export type {HybridSearchHit} from './neonMemoryRepo.ts';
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
} from './lilyHydrationWire.ts';
export {buildLocalSnapshotReaders, type LilyCoreStores} from './snapshotReaders.ts';
export {buildAgentHybridRecall} from './hybridRecall.ts';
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
