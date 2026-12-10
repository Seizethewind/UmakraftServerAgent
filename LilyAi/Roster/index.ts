export {
  extractTrainerNameFromOutput,
  formatMemberlistText,
  lookupTrainerProfileFromMcp,
  type TrainerLookupResult,
} from './mcpTrainerLookup.ts';
export {handleRosterAgentCommand, type RosterCommandDeps} from './rosterCommands.ts';
export {createRosterStore, normalizeTrainerId} from './rosterStore.ts';
export {
  ROSTER_SYNC_INTERVAL_MS,
  createRosterSyncService,
  type RosterSyncService,
  type RosterSyncServiceDeps,
} from './rosterSyncScheduler.ts';
export {registerRosterAgentTools, type RosterToolWiringDeps} from './rosterTools.ts';
export type {
  LinkSelfInput,
  RecordIncomingMemberInput,
  RosterLinkSource,
  RosterMemberEntry,
  RosterStats,
  RosterStore,
  RosterStoreHooks,
  RosterStoreOptions,
  RosterSyncReport,
  UpsertRosterMemberInput,
} from './types.ts';
