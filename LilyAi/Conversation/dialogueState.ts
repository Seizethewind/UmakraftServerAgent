import {
  createConfinedJsonStore,
  type ConfinedJsonStore,
} from '../Memory/jsonPersistence.ts';
import type {DialoguePhase, DialogueState, IntentAnalysis} from './types.ts';

interface PersistedDialogueMap {
  states: Record<string, DialogueState>;
}

export interface DialogueStateHooks {
  onUpsert?: (state: DialogueState) => void;
  onClear?: (conversationId: string) => void;
}

export interface DialogueStateManager {
  hydrate: (states: DialogueState[]) => void;
  getState: (conversationId: string) => DialogueState | undefined;
  listStates: () => DialogueState[];
  advanceUserTurn: (conversationId: string, analysis: IntentAnalysis) => DialogueState;
  recordAssistantTurn: (conversationId: string, replyText: string) => DialogueState | undefined;
  clearState: (conversationId: string) => boolean;
}

function extractFollowUpQuestion(replyText: string): string | null {
  const matches = replyText.match(/[^.!?\n]*\?/g);
  if (!matches || matches.length === 0) return null;
  return matches[matches.length - 1].trim();
}

function resolvePhase(
  existing: DialogueState | undefined,
  analysis: IntentAnalysis,
): DialoguePhase {
  if (analysis.speechAct === 'closing') return 'closing';
  if (!existing || existing.turnCount === 0) return 'opening';
  if (analysis.speechAct === 'returning_topic') return 'returning';
  if (existing.activeTopic === analysis.inferredTopic) return 'continuing';
  if (existing.topicHistory.includes(analysis.inferredTopic)) return 'returning';
  return existing.turnCount > 0 ? 'continuing' : 'opening';
}

export function createDialogueStateManager(options: {
  persistDir?: string;
  hooks?: DialogueStateHooks;
} = {}): DialogueStateManager {
  const store: ConfinedJsonStore<PersistedDialogueMap> | null = options.persistDir
    ? createConfinedJsonStore<PersistedDialogueMap>(
        options.persistDir,
        'dialogue-state.json',
        () => ({states: {}}),
      )
    : null;

  const data: PersistedDialogueMap = store ? store.load() : {states: {}};

  function flush(): void {
    store?.save(data);
  }

  function hydrate(states: DialogueState[]): void {
    data.states = Object.fromEntries(states.map((s) => [s.conversationId, structuredClone(s)]));
  }

  function advanceUserTurn(
    conversationId: string,
    analysis: IntentAnalysis,
  ): DialogueState {
    const existing = data.states[conversationId];
    const phase = resolvePhase(existing, analysis);
    const history = existing ? [...existing.topicHistory] : [];

    if (
      existing?.activeTopic &&
      existing.activeTopic !== analysis.inferredTopic &&
      !history.includes(existing.activeTopic)
    ) {
      history.push(existing.activeTopic);
    }
    if (!history.includes(analysis.inferredTopic)) {
      history.push(analysis.inferredTopic);
    }

    const updated: DialogueState = {
      conversationId,
      activeTopic: analysis.inferredTopic,
      topicHistory: history.slice(-12),
      previousIntent: analysis.intent,
      phase,
      speechAct: analysis.speechAct,
      emotion: analysis.emotion,
      activeStyle: analysis.styleRecommendation,
      turnCount: (existing?.turnCount ?? 0) + 1,
      lastFollowUpQuestion: existing?.lastFollowUpQuestion ?? null,
      updatedAt: new Date().toISOString(),
    };

    data.states[conversationId] = updated;
    flush();
    options.hooks?.onUpsert?.(structuredClone(updated));
    return structuredClone(updated);
  }

  function recordAssistantTurn(
    conversationId: string,
    replyText: string,
  ): DialogueState | undefined {
    const existing = data.states[conversationId];
    if (!existing) return undefined;
    existing.lastFollowUpQuestion = extractFollowUpQuestion(replyText);
    existing.updatedAt = new Date().toISOString();
    flush();
    options.hooks?.onUpsert?.(structuredClone(existing));
    return structuredClone(existing);
  }

  function clearState(conversationId: string): boolean {
    if (!(conversationId in data.states)) return false;
    delete data.states[conversationId];
    flush();
    options.hooks?.onClear?.(conversationId);
    return true;
  }

  return {
    hydrate,
    getState: (id) => (data.states[id] ? structuredClone(data.states[id]) : undefined),
    listStates: () => Object.values(data.states).map((s) => structuredClone(s)),
    advanceUserTurn,
    recordAssistantTurn,
    clearState,
  };
}
