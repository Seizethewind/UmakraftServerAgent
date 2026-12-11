import {createConfinedJsonStore, type ConfinedJsonStore} from './jsonPersistence.ts';
import type {MemoryStore, MemoryTurn} from './memoryStore.ts';
import {normalizeMemoryCategory, type MemoryCategory} from './memoryTypes.ts';
import type {ModelRouter} from '../ModelRouter/index.ts';

export interface RollingMemorySummary {
  summaryKey: string;
  conversationId: string;
  senderId: string;
  category?: MemoryCategory;
  projectId?: string;
  summaryText: string;
  summarizedTurnCount: number;
  lastTurnTimestamp: string;
  updatedAt: string;
}

export interface RollingSummaryStoreHooks {
  onUpsert?: (summary: RollingMemorySummary) => void;
  onDelete?: (summaryKey: string) => void;
  onClearConversation?: (conversationId: string) => void;
}

export interface RollingSummaryStoreOptions {
  persistDir?: string;
  hooks?: RollingSummaryStoreHooks;
}

export interface RollingSummaryStore {
  hydrate: (entries: RollingMemorySummary[]) => void;
  getSummary: (conversationId: string, senderId: string) => RollingMemorySummary | undefined;
  upsertSummary: (summary: RollingMemorySummary) => RollingMemorySummary;
  clearSummary: (conversationId: string, senderId?: string) => void;
  listSummaries: () => RollingMemorySummary[];
}

const VERBATIM_KEEP_COUNT = 6;
const MIN_OVERFLOW_BATCH = 4;

export function buildSummaryKey(conversationId: string, senderId: string): string {
  return `${conversationId.trim()}::${senderId.trim()}`;
}

export function createRollingSummaryStore(
  options: RollingSummaryStoreOptions = {},
): RollingSummaryStore {
  const summaries = new Map<string, RollingMemorySummary>();
  const disk: ConfinedJsonStore<RollingMemorySummary[]> | null = options.persistDir
    ? createConfinedJsonStore<RollingMemorySummary[]>(
        options.persistDir,
        'memory-summaries.json',
        () => [],
      )
    : null;

  const loaded = disk?.load();
  if (Array.isArray(loaded)) {
    for (const item of loaded) {
      if (item?.summaryKey) summaries.set(item.summaryKey, {...item});
    }
  }

  const flush = () => disk?.save(Array.from(summaries.values()));

  return {
    hydrate: (entries) => {
      summaries.clear();
      for (const item of entries) if (item?.summaryKey) summaries.set(item.summaryKey, {...item});
      flush();
    },
    getSummary: (conversationId, senderId) =>
      summaries.get(buildSummaryKey(conversationId, senderId)),
    upsertSummary: (summary) => {
      summaries.set(summary.summaryKey, summary);
      flush();
      options.hooks?.onUpsert?.(summary);
      return summary;
    },
    clearSummary: (conversationId, senderId) => {
      if (senderId !== undefined) {
        const key = buildSummaryKey(conversationId, senderId);
        if (summaries.delete(key)) {
          flush();
          options.hooks?.onDelete?.(key);
        }
        return;
      }
      let changed = false;
      for (const [key, item] of summaries.entries()) {
        if (item.conversationId === conversationId) {
          summaries.delete(key);
          changed = true;
        }
      }
      if (changed) {
        flush();
        options.hooks?.onClearConversation?.(conversationId);
      }
    },
    listSummaries: () => Array.from(summaries.values()),
  };
}

export function buildDeterministicSummary(
  previousSummary: string | undefined,
  batch: MemoryTurn[],
): string {
  const topics = Array.from(new Set(batch.map((t) => t.topic).filter((t) => t && t !== 'general')));
  const snippets = batch
    .slice(-5)
    .map((t) => `${t.senderName?.trim() || 'User'} mentioned "${t.userText.trim().slice(0, 90)}"`)
    .join('; ');
  const topicNote = topics.length > 0 ? `Topics covered: ${topics.join(', ')}. ` : '';
  const combined = previousSummary?.trim()
    ? `${previousSummary.trim()} Later: ${topicNote}${snippets}.`
    : `${topicNote}${snippets}.`;
  return combined.slice(0, 900);
}

export async function summarizeOverflowTurns(params: {
  summaries: RollingSummaryStore;
  memory: MemoryStore;
  modelRouter?: ModelRouter;
  conversationId: string;
  senderId: string;
  force?: boolean;
}): Promise<RollingMemorySummary | undefined> {
  const {summaries, memory, modelRouter, conversationId, senderId, force} = params;
  const allTurns = memory.getRecentTurns(conversationId, 50, senderId);
  const existing = summaries.getSummary(conversationId, senderId);

  const olderTurns =
    allTurns.length > VERBATIM_KEEP_COUNT
      ? allTurns.slice(0, allTurns.length - VERBATIM_KEEP_COUNT)
      : force
        ? allTurns
        : [];
  const unseenTurns = existing
    ? olderTurns.filter((t) => t.timestamp > existing.lastTurnTimestamp)
    : olderTurns;

  if (unseenTurns.length === 0) return existing;
  if (!force && unseenTurns.length < MIN_OVERFLOW_BATCH) return existing;

  const fallbackText = buildDeterministicSummary(existing?.summaryText, unseenTurns);
  let summaryText = fallbackText;

  if (modelRouter && modelRouter.getActiveProviderId() !== 'deterministic') {
    try {
      const digestLines = unseenTurns
        .slice(-12)
        .map((t) => `User: ${t.userText.slice(0, 140)} | Lily: ${t.replyText.slice(0, 140)}`)
        .join('\n');
      const prompt = existing?.summaryText
        ? `Previous summary:\n${existing.summaryText}\n\nCondense these newer turns into an updated 2-4 sentence factual memory summary:\n${digestLines}`
        : `Condense these conversation turns into a 2-4 sentence factual memory summary:\n${digestLines}`;
      const res = await modelRouter.generate({
        context: {
          message: {id: 'summary', channel: 'http', senderId, conversationId, text: prompt, timestamp: new Date().toISOString()},
          role: {id: 'assistant', description: 'Summarizer', allowedCapabilities: [], canMutateState: false},
          topic: {topic: 'general', confidence: 1, matchedKeywords: []},
          personality: {id: 'lily', name: 'LilyAi', roleTitle: 'Memory Summarizer', tone: 'concise', greeting: '', signOff: '', traits: [], behaviorRules: ['Summarize faithfully in 2-4 plain sentences with zero preamble.']},
          recentTurns: [],
          relevantFacts: [],
          relevantKnowledge: [],
          preferences: {},
          activeTasks: [],
          builtAt: new Date().toISOString(),
        },
        fallbackText,
        bypassCharacterLock: true,
      });
      if (res.text.trim()) summaryText = res.text.trim().slice(0, 900);
    } catch {
      summaryText = fallbackText;
    }
  }

  const lastTurn = unseenTurns[unseenTurns.length - 1]!;
  return summaries.upsertSummary({
    summaryKey: buildSummaryKey(conversationId, senderId),
    conversationId,
    senderId,
    category: normalizeMemoryCategory(lastTurn.channel),
    projectId: existing?.projectId ?? 'default',
    summaryText,
    summarizedTurnCount: (existing?.summarizedTurnCount ?? 0) + unseenTurns.length,
    lastTurnTimestamp: lastTurn.timestamp,
    updatedAt: new Date().toISOString(),
  });
}
