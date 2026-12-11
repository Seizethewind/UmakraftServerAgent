import type {ChannelName} from '../types.ts';
import {createConfinedJsonStore, type ConfinedJsonStore} from './jsonPersistence.ts';
import {
  normalizeMemoryCategory,
  normalizeProjectId,
  scrubMemorySecrets,
  type MemoryCategory,
  type MemoryVisibility,
} from './memoryTypes.ts';

export interface MemoryTurn {
  channel: ChannelName;
  conversationId: string;
  senderId: string;
  senderName?: string;
  userText: string;
  replyText: string;
  topic: string;
  timestamp: string;
}

export interface MemoryFact {
  key: string;
  value: string;
  category?: MemoryCategory;
  projectId?: string;
  senderId?: string;
  visibility?: MemoryVisibility;
  updatedAt: string;
}

export interface MemoryFactFilter {
  categories?: MemoryCategory[];
  projectId?: string;
  senderId?: string;
  allowOperator?: boolean;
}

export interface MemoryFactMeta {
  category?: MemoryCategory;
  projectId?: string;
  senderId?: string;
  visibility?: MemoryVisibility;
}

interface PersistedMemoryState {
  turns: MemoryTurn[];
  facts: Record<string, MemoryFact>;
}

export interface MemoryStoreHooks {
  onRecordTurn?: (turn: MemoryTurn) => void;
  onRememberFact?: (fact: MemoryFact) => void;
  onForgetFact?: (key: string) => void;
  onClearConversation?: (conversationId: string) => void;
}

export interface MemoryStoreOptions {
  persistDir?: string;
  maxTurnsPerConversation?: number;
  hooks?: MemoryStoreHooks;
}

export interface MemoryStore {
  hydrate: (data: {turns: MemoryTurn[]; facts: MemoryFact[]}) => void;
  recordTurn: (turn: MemoryTurn) => void;
  getRecentTurns: (conversationId: string, limit?: number, senderId?: string) => MemoryTurn[];
  rememberFact: (key: string, value: string, meta?: MemoryFactMeta) => MemoryFact;
  recallFacts: (query?: string, filter?: MemoryFactFilter) => MemoryFact[];
  forgetFact: (key: string) => boolean;
  clearConversation: (conversationId: string) => void;
  getStats: () => {totalTurns: number; totalFacts: number; persisted: boolean};
}

function matchesFactFilter(fact: MemoryFact, filter?: MemoryFactFilter): boolean {
  if (!filter) return true;
  const cat = fact.category ?? 'project';
  const vis = fact.visibility ?? 'shared';
  if (filter.allowOperator === false && (vis === 'operator' || cat === 'coding_agent')) return false;
  if (vis === 'personal' && fact.senderId && filter.senderId && fact.senderId !== filter.senderId) return false;
  if (filter.categories?.length && !filter.categories.includes(cat)) return false;
  if (filter.projectId && (fact.projectId ?? 'default') !== normalizeProjectId(filter.projectId)) return false;
  return true;
}

export function createMemoryStore(options: MemoryStoreOptions = {}): MemoryStore {
  const maxTurns = options.maxTurnsPerConversation ?? 50;
  const store: ConfinedJsonStore<PersistedMemoryState> | null = options.persistDir
    ? createConfinedJsonStore<PersistedMemoryState>(options.persistDir, 'memory.json', () => ({turns: [], facts: {}}))
    : null;
  const state: PersistedMemoryState = store ? store.load() : {turns: [], facts: {}};
  const flush = () => store?.save(state);

  function hydrate(data: {turns: MemoryTurn[]; facts: MemoryFact[]}): void {
    state.turns = [...data.turns];
    state.facts = Object.fromEntries(data.facts.map((f) => [f.key, f]));
  }

  function recordTurn(turn: MemoryTurn): void {
    state.turns.push(turn);
    const sameConv = state.turns.filter((t) => t.conversationId === turn.conversationId);
    if (sameConv.length > maxTurns) {
      let remaining = sameConv.length - maxTurns;
      state.turns = state.turns.filter((t) => !(t.conversationId === turn.conversationId && remaining > 0 && (remaining-- > 0)));
    }
    flush();
    options.hooks?.onRecordTurn?.(turn);
  }

  function getRecentTurns(conversationId: string, limit = 8, senderId?: string): MemoryTurn[] {
    return state.turns
      .filter((t) => t.conversationId === conversationId && (senderId === undefined || t.senderId === senderId))
      .slice(-limit);
  }

  function rememberFact(key: string, value: string, meta?: MemoryFactMeta): MemoryFact {
    const cleanKey = key.trim().toLowerCase();
    const fact: MemoryFact = {
      key: cleanKey,
      value: scrubMemorySecrets(value).trim(),
      category: meta?.category ? normalizeMemoryCategory(meta.category) : 'project',
      projectId: meta?.projectId ? normalizeProjectId(meta.projectId) : 'default',
      senderId: meta?.senderId?.trim() || undefined,
      visibility: meta?.visibility ?? (meta?.category === 'coding_agent' ? 'operator' : 'shared'),
      updatedAt: new Date().toISOString(),
    };
    state.facts[cleanKey] = fact;
    flush();
    options.hooks?.onRememberFact?.(fact);
    return fact;
  }

  function recallFacts(query?: string, filter?: MemoryFactFilter): MemoryFact[] {
    const scoped = Object.values(state.facts).filter((f) => matchesFactFilter(f, filter));
    if (!query || !query.trim()) return scoped;
    const q = query.trim().toLowerCase();
    return scoped.filter((f) => f.key.includes(q) || f.value.toLowerCase().includes(q));
  }

  function forgetFact(key: string): boolean {
    const cleanKey = key.trim().toLowerCase();
    if (!(cleanKey in state.facts)) return false;
    delete state.facts[cleanKey];
    flush();
    options.hooks?.onForgetFact?.(cleanKey);
    return true;
  }

  function clearConversation(conversationId: string): void {
    state.turns = state.turns.filter((t) => t.conversationId !== conversationId);
    flush();
    options.hooks?.onClearConversation?.(conversationId);
  }

  return {
    hydrate, recordTurn, getRecentTurns, rememberFact, recallFacts, forgetFact, clearConversation,
    getStats: () => ({totalTurns: state.turns.length, totalFacts: Object.keys(state.facts).length, persisted: Boolean(store)}),
  };
}
