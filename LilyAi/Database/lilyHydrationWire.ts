import type {McpStorageCallbacks} from '../../Mcp/types.ts';
import {
  deleteDialogueStateFromNeon,
  deleteMcpServerFromNeon,
  deleteTaskFromNeon,
  upsertDialogueStateToNeon,
  upsertMcpServerToNeon,
  upsertPersonalityProfileToNeon,
  upsertSystemSettingToNeon,
  upsertTaskToNeon,
} from './neonConfigRepos.ts';
import {loadAllStateFromNeon} from './neonHydration.ts';
import {
  deleteKnowledgeFromNeon,
  loadKnowledgeFromNeon,
  upsertKnowledgeToNeon,
} from './neonKnowledgeRepo.ts';
import {
  deletePreferenceFromNeon,
  insertEvaluationToNeon,
  insertFeedbackToNeon,
  upsertPreferenceToNeon,
} from './neonLearningRepo.ts';
import {
  deleteConversationTurnsFromNeon,
  deleteMemoryFactFromNeon,
  insertMemoryTurnToNeon,
  loadMemoryFromNeon,
  upsertMemoryFactToNeon,
} from './neonMemoryRepo.ts';
import {insertModelUsageToNeon, loadModelUsageFromNeon} from './neonUsageRepo.ts';
import type {PersistenceTracker} from './persistenceGateway.ts';
import type {LilyCoreStores} from './snapshotReaders.ts';

export function buildStorePersistenceHooks(tracker: PersistenceTracker) {
  return {
    memory: {
      onRecordTurn: (turn: Parameters<typeof insertMemoryTurnToNeon>[1]) =>
        tracker.runAsync(() => insertMemoryTurnToNeon(tracker.bundle!.db, turn)),
      onRememberFact: (fact: Parameters<typeof upsertMemoryFactToNeon>[1]) =>
        tracker.runAsync(() => upsertMemoryFactToNeon(tracker.bundle!.db, fact)),
      onForgetFact: (key: string) =>
        tracker.runAsync(() => deleteMemoryFactFromNeon(tracker.bundle!.db, key)),
      onClearConversation: (conversationId: string) =>
        tracker.runAsync(() =>
          deleteConversationTurnsFromNeon(tracker.bundle!.db, conversationId),
        ),
    },
    knowledge: {
      onUpsert: (entry: Parameters<typeof upsertKnowledgeToNeon>[1]) =>
        tracker.runAsync(() => upsertKnowledgeToNeon(tracker.bundle!.db, entry)),
      onRemove: (id: string) =>
        tracker.runAsync(() => deleteKnowledgeFromNeon(tracker.bundle!.db, id)),
    },
    learning: {
      onSetPreference: (key: string, value: string) =>
        tracker.runAsync(() => upsertPreferenceToNeon(tracker.bundle!.db, key, value)),
      onRemovePreference: (key: string) =>
        tracker.runAsync(() => deletePreferenceFromNeon(tracker.bundle!.db, key)),
      onRecordFeedback: (entry: Parameters<typeof insertFeedbackToNeon>[1]) =>
        tracker.runAsync(() => insertFeedbackToNeon(tracker.bundle!.db, entry)),
      onRecordEvaluation: (record: Parameters<typeof insertEvaluationToNeon>[1]) =>
        tracker.runAsync(() => insertEvaluationToNeon(tracker.bundle!.db, record)),
    },
    tasks: {
      onUpsert: (task: Parameters<typeof upsertTaskToNeon>[1]) =>
        tracker.runAsync(() => upsertTaskToNeon(tracker.bundle!.db, task)),
      onDelete: (taskId: string) =>
        tracker.runAsync(() => deleteTaskFromNeon(tracker.bundle!.db, taskId)),
    },
    personality: {
      onSwitchProfile: (activeProfileId: string) =>
        tracker.runAsync(() =>
          upsertSystemSettingToNeon(tracker.bundle!.db, 'active_profile_id', activeProfileId),
        ),
      onUpdateProfile: (profile: Parameters<typeof upsertPersonalityProfileToNeon>[1]) =>
        tracker.runAsync(() => upsertPersonalityProfileToNeon(tracker.bundle!.db, profile)),
    },
    dialogue: {
      onUpsert: (state: Parameters<typeof upsertDialogueStateToNeon>[1]) =>
        tracker.runAsync(() => upsertDialogueStateToNeon(tracker.bundle!.db, state)),
      onClear: (conversationId: string) =>
        tracker.runAsync(() => deleteDialogueStateFromNeon(tracker.bundle!.db, conversationId)),
    },
    onPolicyUpdate: (policy: unknown) =>
      tracker.runAsync(() =>
        upsertSystemSettingToNeon(tracker.bundle!.db, 'conversation_policy', policy),
      ),
    mcp: {
      onUpsert: (server) =>
        tracker.runAsync(() => upsertMcpServerToNeon(tracker.bundle!.db, server)),
      onDelete: (serverId) =>
        tracker.runAsync(() => deleteMcpServerFromNeon(tracker.bundle!.db, serverId)),
    } satisfies McpStorageCallbacks,
    usage: {
      onInsert: (event: Parameters<typeof insertModelUsageToNeon>[1]) =>
        tracker.runAsync(() => insertModelUsageToNeon(tracker.bundle!.db, event)),
    },
  };
}

export async function hydrateLilyFromNeon(
  tracker: PersistenceTracker,
  stores: LilyCoreStores,
): Promise<boolean> {
  const bundle = await tracker.connect();
  if (!bundle) return false;

  const [mem, know, rest, usageRows] = await Promise.all([
    loadMemoryFromNeon(bundle.db, 250),
    loadKnowledgeFromNeon(bundle.db),
    loadAllStateFromNeon(bundle.db),
    loadModelUsageFromNeon(bundle.db, 5000),
  ]);

  if (mem.turns.length > 0 || mem.facts.length > 0) {
    stores.memory.hydrate({turns: mem.turns, facts: mem.facts});
  }
  if (know.length > 0) {
    stores.knowledge.hydrate(know);
  }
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
  if (rest.tasks.length > 0) {
    stores.tasks.hydrate(rest.tasks);
  }
  if (rest.profiles.length > 0 || rest.activeProfileId) {
    stores.personality.hydrate({
      activeProfileId: rest.activeProfileId,
      profiles: rest.profiles,
    });
  } else {
    for (const p of stores.personality.listProfiles()) {
      await upsertPersonalityProfileToNeon(bundle.db, p);
    }
    await upsertSystemSettingToNeon(
      bundle.db,
      'active_profile_id',
      stores.personality.getActiveProfileId(),
    );
  }
  stores.conversation.hydrate({
    states: rest.dialogueStates.length > 0 ? rest.dialogueStates : undefined,
    policy: rest.conversationPolicy,
  });
  if (rest.mcpServers.length > 0) {
    stores.mcp.hydrateServers(rest.mcpServers);
  }
  if (usageRows.length > 0) {
    stores.usageLogs?.hydrate(usageRows);
  }
  return true;
}
