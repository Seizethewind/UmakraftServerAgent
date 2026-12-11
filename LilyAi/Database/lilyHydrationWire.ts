import type {McpStorageCallbacks} from '../../Mcp/types.ts';
import {deleteDialogueStateFromNeon, deleteMcpServerFromNeon, deletePersonalityProfileFromNeon, deleteTaskFromNeon, upsertDialogueStateToNeon, upsertMcpServerToNeon, upsertPersonalityProfileToNeon, upsertSystemSettingToNeon, upsertTaskToNeon} from './neonConfigRepos.ts';
import {buildAgentProfileHooks, hydrateAgentProfileFromNeon} from './neonAgentProfileRepo.ts';
import {loadAllStateFromNeon} from './neonHydration.ts';
import {deleteKnowledgeFromNeon, loadKnowledgeFromNeon, upsertKnowledgeToNeon} from './neonKnowledgeRepo.ts';
import {deletePreferenceFromNeon, insertEvaluationToNeon, insertFeedbackToNeon, upsertPreferenceToNeon} from './neonLearningRepo.ts';
import {deleteConversationTurnsFromNeon, deleteMemoryFactFromNeon, insertMemoryTurnToNeon, loadMemoryFromNeon, upsertMemoryFactToNeon} from './neonMemoryRepo.ts';
import {deleteRosterMemberFromNeon, loadRosterFromNeon, upsertRosterMemberToNeon} from './neonRosterRepo.ts';
import {deleteConversationSummariesFromNeon, deleteSummaryFromNeon, loadSummariesFromNeon, upsertSummaryToNeon} from './neonSummaryRepo.ts';
import {deleteUnverifiedDocFromNeon, loadUnverifiedDocsFromNeon, upsertUnverifiedDocToNeon} from './neonUnverifiedDocsRepo.ts';
import {insertModelUsageToNeon, loadModelUsageFromNeon} from './neonUsageRepo.ts';
import {deleteApiKeyFromNeon, incrementApiKeyUsageInNeon, loadApiKeysFromNeon, upsertApiKeyToNeon} from './neonApiKeysRepo.ts';
import {deleteBlueprintFromNeon, deleteProjectMemoryFromNeon, loadProjectStateFromNeon, upsertBlueprintToNeon, upsertProjectMemoryToNeon} from './neonProjectMemoryRepo.ts';
import type {PersistenceTracker} from './persistenceGateway.ts';
import type {LilyCoreStores} from './snapshotReaders.ts';

export function buildStorePersistenceHooks(tracker: PersistenceTracker) {
  const db = () => tracker.bundle!.db;
  return {
    memory: {
      onRecordTurn: (t: Parameters<typeof insertMemoryTurnToNeon>[1]) => tracker.runAsync(() => insertMemoryTurnToNeon(db(), t)),
      onRememberFact: (f: Parameters<typeof upsertMemoryFactToNeon>[1]) => tracker.runAsync(() => upsertMemoryFactToNeon(db(), f)),
      onForgetFact: (k: string) => tracker.runAsync(() => deleteMemoryFactFromNeon(db(), k)),
      onClearConversation: (cid: string) => tracker.runAsync(() => deleteConversationTurnsFromNeon(db(), cid)),
    },
    knowledge: {
      onUpsert: (e: Parameters<typeof upsertKnowledgeToNeon>[1]) => tracker.runAsync(() => upsertKnowledgeToNeon(db(), e)),
      onRemove: (id: string) => tracker.runAsync(() => deleteKnowledgeFromNeon(db(), id)),
    },
    unverifiedDocs: {
      onUpsert: (d: Parameters<typeof upsertUnverifiedDocToNeon>[1]) => tracker.runAsync(() => upsertUnverifiedDocToNeon(db(), d)),
      onRemove: (id: string) => tracker.runAsync(() => deleteUnverifiedDocFromNeon(db(), id)),
    },
    learning: {
      onSetPreference: (k: string, v: string) => tracker.runAsync(() => upsertPreferenceToNeon(db(), k, v)),
      onRemovePreference: (k: string) => tracker.runAsync(() => deletePreferenceFromNeon(db(), k)),
      onRecordFeedback: (e: Parameters<typeof insertFeedbackToNeon>[1]) => tracker.runAsync(() => insertFeedbackToNeon(db(), e)),
      onRecordEvaluation: (r: Parameters<typeof insertEvaluationToNeon>[1]) => tracker.runAsync(() => insertEvaluationToNeon(db(), r)),
    },
    tasks: {
      onUpsert: (t: Parameters<typeof upsertTaskToNeon>[1]) => tracker.runAsync(() => upsertTaskToNeon(db(), t)),
      onDelete: (id: string) => tracker.runAsync(() => deleteTaskFromNeon(db(), id)),
    },
    personality: {
      onSwitchProfile: (id: string) => tracker.runAsync(() => upsertSystemSettingToNeon(db(), 'active_profile_id', id)),
      onUpdateProfile: (p: Parameters<typeof upsertPersonalityProfileToNeon>[1]) =>
        tracker.runAsync(() => upsertPersonalityProfileToNeon(db(), p)),
      onDeleteProfile: (id: string) => tracker.runAsync(() => deletePersonalityProfileFromNeon(db(), id)),
      onAutoSwapChange: (enabled: boolean) => tracker.runAsync(() => upsertSystemSettingToNeon(db(), 'role_auto_swap_enabled', enabled)),
      onTaskRoleMetaChange: (meta: unknown) => tracker.runAsync(() => upsertSystemSettingToNeon(db(), 'task_role_meta', meta)),
    },
    roles: {
      onPermissionModeChange: (mode: 'auto' | 'strict') => tracker.runAsync(() => upsertSystemSettingToNeon(db(), 'role_permission_mode', mode)),
    },
    dialogue: {
      onUpsert: (s: Parameters<typeof upsertDialogueStateToNeon>[1]) => tracker.runAsync(() => upsertDialogueStateToNeon(db(), s)),
      onClear: (cid: string) => tracker.runAsync(() => deleteDialogueStateFromNeon(db(), cid)),
    },
    onPolicyUpdate: (policy: unknown) => tracker.runAsync(() => upsertSystemSettingToNeon(db(), 'conversation_policy', policy)),
    mcp: {
      onUpsert: (s) => tracker.runAsync(() => upsertMcpServerToNeon(db(), s)),
      onDelete: (id) => tracker.runAsync(() => deleteMcpServerFromNeon(db(), id)),
    } satisfies McpStorageCallbacks,
    usage: {
      onInsert: (e: Parameters<typeof insertModelUsageToNeon>[1]) => tracker.runAsync(() => insertModelUsageToNeon(db(), e)),
    },
    roster: {
      onUpsert: (e: Parameters<typeof upsertRosterMemberToNeon>[1]) => tracker.runAsync(() => upsertRosterMemberToNeon(db(), e)),
      onDelete: (id: string) => tracker.runAsync(() => deleteRosterMemberFromNeon(db(), id)),
      onSyncReport: (r: unknown) => tracker.runAsync(() => upsertSystemSettingToNeon(db(), 'roster_sync_report', r)),
    },
    summaries: {
      onUpsert: (s: Parameters<typeof upsertSummaryToNeon>[1]) => tracker.runAsync(() => upsertSummaryToNeon(db(), s)),
      onDelete: (k: string) => tracker.runAsync(() => deleteSummaryFromNeon(db(), k)),
      onClearConversation: (cid: string) => tracker.runAsync(() => deleteConversationSummariesFromNeon(db(), cid)),
    },
    apiKeys: {
      onUpsert: (k: Parameters<typeof upsertApiKeyToNeon>[1]) => tracker.runAsync(() => upsertApiKeyToNeon(db(), k)),
      onUsage: (id: string, pt: number, ct: number, at: string) =>
        tracker.runAsync(() => incrementApiKeyUsageInNeon(db(), id, pt, ct, at)),
      onDelete: (id: string) => tracker.runAsync(() => deleteApiKeyFromNeon(db(), id)),
    },
    onGatewayResilienceUpdate: (cfg: unknown) =>
      tracker.runAsync(() => upsertSystemSettingToNeon(db(), 'gateway_resilience_config', cfg)),
    projectMemory: {
      onUpsertBlueprint: (bp: Parameters<typeof upsertBlueprintToNeon>[1]) =>
        tracker.runAsync(() => upsertBlueprintToNeon(db(), bp)),
      onDeleteBlueprint: (pid: string) =>
        tracker.runAsync(() => deleteBlueprintFromNeon(db(), pid)),
      onUpsertEntry: (e: Parameters<typeof upsertProjectMemoryToNeon>[1]) =>
        tracker.runAsync(() => upsertProjectMemoryToNeon(db(), e)),
      onDeleteEntry: (id: string) =>
        tracker.runAsync(() => deleteProjectMemoryFromNeon(db(), id)),
    },
    agentProfile: buildAgentProfileHooks(tracker),
  };
}

export async function hydrateLilyFromNeon(
  tracker: PersistenceTracker,
  stores: LilyCoreStores,
): Promise<boolean> {
  const bundle = await tracker.connect();
  if (!bundle) return false;

  const [mem, know, rest, usageRows, rosterRows, summaryRows, unverifiedRows, apiKeyRows, projectState] =
    await Promise.all([
      loadMemoryFromNeon(bundle.db, 250),
      loadKnowledgeFromNeon(bundle.db),
      loadAllStateFromNeon(bundle.db),
      loadModelUsageFromNeon(bundle.db, 5000),
      loadRosterFromNeon(bundle.db),
      loadSummariesFromNeon(bundle.db),
      loadUnverifiedDocsFromNeon(bundle.db),
      loadApiKeysFromNeon(bundle.db),
      loadProjectStateFromNeon(bundle.db),
    ]);

  if (mem.turns.length > 0 || mem.facts.length > 0) {
    stores.memory.hydrate({turns: mem.turns, facts: mem.facts});
  }
  if (know.length > 0) stores.knowledge.hydrate(know);
  if (
    Object.keys(rest.preferences).length > 0 ||
    rest.feedback.length > 0 ||
    rest.evaluations.length > 0
  ) {
    stores.learning.hydrate({
      preferences: rest.preferences,
      feedback: rest.feedback,
      evaluations: rest.evaluations,
    });
  }
  if (rest.tasks.length > 0) stores.tasks.hydrate(rest.tasks);
  if (rest.profiles.length > 0 || rest.activeProfileId || rest.autoSwapEnabled !== undefined) {
    stores.personality.hydrate({
      activeProfileId: rest.activeProfileId,
      profiles: rest.profiles,
      autoSwapEnabled: rest.autoSwapEnabled,
      taskRoleMeta: rest.taskRoleMeta,
    });
  } else {
    for (const p of stores.personality.listProfiles()) {
      await upsertPersonalityProfileToNeon(bundle.db, p);
    }
    await upsertSystemSettingToNeon(bundle.db, 'active_profile_id', stores.personality.getActiveProfileId());
    await upsertSystemSettingToNeon(bundle.db, 'task_role_meta', stores.personality.exportTaskRoleMeta());
  }
  if (rest.rolePermissionMode) {
    stores.roles?.hydratePermissionMode(rest.rolePermissionMode);
  }
  stores.conversation.hydrate({
    states: rest.dialogueStates.length > 0 ? rest.dialogueStates : undefined,
    policy: rest.conversationPolicy,
  });
  if (rest.mcpServers.length > 0) stores.mcp.hydrateServers(rest.mcpServers);
  if (usageRows.length > 0) stores.usageLogs?.hydrate(usageRows);
  if (rosterRows.length > 0 || rest.rosterSyncReport) {
    stores.roster?.hydrate(rosterRows, rest.rosterSyncReport);
  }
  if (summaryRows.length > 0) stores.summaries?.hydrate(summaryRows);
  if (unverifiedRows.length > 0 && stores.unverifiedDocs) {
    const changed = stores.unverifiedDocs.hydrate(unverifiedRows);
    for (const item of changed) {
      await upsertUnverifiedDocToNeon(bundle.db, item);
    }
  }
  if (apiKeyRows.length > 0) stores.apiKeys?.hydrate(apiKeyRows);
  if (rest.gatewayResilience) stores.resilience?.hydrate(rest.gatewayResilience);
  if (projectState.blueprints.length > 0 || projectState.entries.length > 0) {
    stores.projectMemory?.hydrate(projectState);
  }
  await hydrateAgentProfileFromNeon(bundle.db, stores.agentProfile);
  return true;
}

export async function syncKnowledgeUpsertNow(
  tracker: PersistenceTracker | undefined,
  entry: Parameters<typeof upsertKnowledgeToNeon>[1],
): Promise<void> {
  if (!tracker?.bundle) return;
  try {
    await upsertKnowledgeToNeon(tracker.bundle.db, entry);
    tracker.lastSyncAt = new Date().toISOString();
    tracker.lastError = null;
  } catch (error) {
    tracker.lastError =
      error instanceof Error ? error.message : 'Neon knowledge write failed.';
    throw error;
  }
}
