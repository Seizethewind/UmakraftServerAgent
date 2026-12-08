import type {ConversationEvaluation} from '../Conversation/index.ts';
import {
  createConfinedJsonStore,
  type ConfinedJsonStore,
} from '../Memory/jsonPersistence.ts';

export type FeedbackSignal = 'positive' | 'negative';

export interface FeedbackEntry {
  id: string;
  signal: FeedbackSignal;
  note: string;
  profileId: string;
  topic: string;
  senderId: string;
  timestamp: string;
}

export interface ConversationEvalRecord {
  id: string;
  conversationId: string;
  profileId: string;
  providerId: string;
  topic: string;
  style: string;
  evaluation: ConversationEvaluation;
  timestamp: string;
}

export interface RecordFeedbackInput {
  signal: FeedbackSignal;
  note?: string;
  profileId?: string;
  topic?: string;
  senderId?: string;
}

export interface RecordEvalInput {
  conversationId: string;
  profileId: string;
  providerId: string;
  topic: string;
  style: string;
  evaluation: ConversationEvaluation;
}

interface PersistedLearningState {
  preferences: Record<string, string>;
  feedback: FeedbackEntry[];
  evaluations?: ConversationEvalRecord[];
}

export interface LearningStoreHooks {
  onSetPreference?: (key: string, value: string) => void;
  onRemovePreference?: (key: string) => void;
  onRecordFeedback?: (entry: FeedbackEntry) => void;
  onRecordEvaluation?: (record: ConversationEvalRecord) => void;
}

export interface LearningStoreOptions {
  persistDir?: string;
  hooks?: LearningStoreHooks;
}

export interface LearningStore {
  hydrate: (data: Partial<PersistedLearningState>) => void;
  setPreference: (key: string, value: string) => {key: string; value: string};
  getPreference: (key: string) => string | undefined;
  getAllPreferences: () => Record<string, string>;
  removePreference: (key: string) => boolean;
  recordFeedback: (input: RecordFeedbackInput) => FeedbackEntry;
  listFeedback: (limit?: number) => FeedbackEntry[];
  recordEvaluation: (input: RecordEvalInput) => ConversationEvalRecord;
  listEvaluations: (limit?: number) => ConversationEvalRecord[];
  getStats: () => {
    totalPreferences: number;
    totalFeedback: number;
    positiveCount: number;
    negativeCount: number;
    totalEvaluations: number;
    persisted: boolean;
  };
}

export function createLearningStore(
  options: LearningStoreOptions = {},
): LearningStore {
  const store: ConfinedJsonStore<PersistedLearningState> | null = options.persistDir
    ? createConfinedJsonStore<PersistedLearningState>(
        options.persistDir,
        'learning.json',
        () => ({preferences: {}, feedback: [], evaluations: []}),
      )
    : null;

  const loaded = store ? store.load() : {preferences: {}, feedback: [], evaluations: []};
  const state: PersistedLearningState = {
    preferences: loaded.preferences ?? {},
    feedback: loaded.feedback ?? [],
    evaluations: loaded.evaluations ?? [],
  };
  let seq = state.feedback.length + 1;
  let evalSeq = (state.evaluations?.length ?? 0) + 1;

  const flush = () => store?.save(state);

  function hydrate(data: Partial<PersistedLearningState>): void {
    state.preferences = {...(data.preferences ?? {})};
    state.feedback = [...(data.feedback ?? [])];
    state.evaluations = [...(data.evaluations ?? [])];
    seq = state.feedback.length + 1;
    evalSeq = state.evaluations.length + 1;
  }

  function setPreference(key: string, value: string) {
    const cleanKey = key.trim().toLowerCase();
    const cleanVal = value.trim();
    if (!cleanKey || !cleanVal) throw new Error('Preference "key" and "value" are required.');
    state.preferences[cleanKey] = cleanVal;
    flush();
    options.hooks?.onSetPreference?.(cleanKey, cleanVal);
    return {key: cleanKey, value: cleanVal};
  }

  function removePreference(key: string): boolean {
    const cleanKey = key.trim().toLowerCase();
    if (!(cleanKey in state.preferences)) return false;
    delete state.preferences[cleanKey];
    flush();
    options.hooks?.onRemovePreference?.(cleanKey);
    return true;
  }

  function recordFeedback(input: RecordFeedbackInput): FeedbackEntry {
    const entry: FeedbackEntry = {
      id: `fb-${seq++}-${Date.now().toString(36)}`,
      signal: input.signal,
      note: input.note?.trim() ?? '',
      profileId: input.profileId ?? 'lily',
      topic: input.topic ?? 'general',
      senderId: input.senderId ?? 'user',
      timestamp: new Date().toISOString(),
    };
    state.feedback.push(entry);
    if (state.feedback.length > 100) state.feedback = state.feedback.slice(-100);
    flush();
    options.hooks?.onRecordFeedback?.(entry);
    return entry;
  }

  function recordEvaluation(input: RecordEvalInput): ConversationEvalRecord {
    const entry: ConversationEvalRecord = {
      id: `eval-${evalSeq++}-${Date.now().toString(36)}`,
      ...input,
      timestamp: new Date().toISOString(),
    };
    state.evaluations = state.evaluations ?? [];
    state.evaluations.push(entry);
    if (state.evaluations.length > 100) state.evaluations = state.evaluations.slice(-100);
    flush();
    options.hooks?.onRecordEvaluation?.(entry);
    return entry;
  }

  function getStats() {
    let positiveCount = 0;
    let negativeCount = 0;
    for (const item of state.feedback) {
      if (item.signal === 'positive') positiveCount += 1;
      else negativeCount += 1;
    }
    return {
      totalPreferences: Object.keys(state.preferences).length,
      totalFeedback: state.feedback.length,
      positiveCount,
      negativeCount,
      totalEvaluations: state.evaluations?.length ?? 0,
      persisted: Boolean(store),
    };
  }

  return {
    hydrate,
    setPreference,
    getPreference: (key) => state.preferences[key.trim().toLowerCase()],
    getAllPreferences: () => ({...state.preferences}),
    removePreference,
    recordFeedback,
    listFeedback: (limit = 20) => state.feedback.slice(-limit),
    recordEvaluation,
    listEvaluations: (limit = 20) => (state.evaluations ?? []).slice(-limit),
    getStats,
  };
}
