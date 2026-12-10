import type {ChannelName} from '../types.ts';
import {createConfinedJsonStore, type ConfinedJsonStore} from './jsonPersistence.ts';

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
  updatedAt: string;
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
  rememberFact: (key: string, value: string) => MemoryFact;
  recallFacts: (query?: string) => MemoryFact[];
  forgetFact: (key: string) => boolean;
  clearConversation: (conversationId: string) => void;
  getStats: () => {totalTurns: number; totalFacts: number; persisted: boolean};
}

export function createMemoryStore(
  options: MemoryStoreOptions = {},
): MemoryStore {
  const maxTurns = options.maxTurnsPerConversation ?? 50;
  const store: ConfinedJsonStore<PersistedMemoryState> | null = options.persistDir
    ? createConfinedJsonStore<PersistedMemoryState>(
        options.persistDir,
        'memory.json',
        () => ({turns: [], facts: {}}),
      )
    : null;

  const state: PersistedMemoryState = store ? store.load() : {turns: [], facts: {}};

  function flush(): void {
    if (store) {
      store.save(state);
    }
  }

  function hydrate(data: {turns: MemoryTurn[]; facts: MemoryFact[]}): void {
    state.turns = [...data.turns];
    state.facts = Object.fromEntries(data.facts.map((f) => [f.key, f]));
  }

  function recordTurn(turn: MemoryTurn): void {
    state.turns.push(turn);
    const sameConv = state.turns.filter(
      (t) => t.conversationId === turn.conversationId,
    );
    if (sameConv.length > maxTurns) {
      const dropCount = sameConv.length - maxTurns;
      let removed = 0;
      state.turns = state.turns.filter((t) => {
        if (t.conversationId === turn.conversationId && removed < dropCount) {
          removed += 1;
          return false;
        }
        return true;
      });
    }
    flush();
    options.hooks?.onRecordTurn?.(turn);
  }

  function getRecentTurns(
    conversationId: string,
    limit = 8,
    senderId?: string,
  ): MemoryTurn[] {
    return state.turns
      .filter(
        (t) =>
          t.conversationId === conversationId &&
          (senderId === undefined || t.senderId === senderId),
      )
      .slice(-limit);
  }

  function rememberFact(key: string, value: string): MemoryFact {
    const cleanKey = key.trim().toLowerCase();
    const fact: MemoryFact = {
      key: cleanKey,
      value: value.trim(),
      updatedAt: new Date().toISOString(),
    };
    state.facts[cleanKey] = fact;
    flush();
    options.hooks?.onRememberFact?.(fact);
    return fact;
  }

  function recallFacts(query?: string): MemoryFact[] {
    const all = Object.values(state.facts);
    if (!query || !query.trim()) {
      return all;
    }
    const q = query.trim().toLowerCase();
    return all.filter(
      (f) => f.key.includes(q) || f.value.toLowerCase().includes(q),
    );
  }

  function forgetFact(key: string): boolean {
    const cleanKey = key.trim().toLowerCase();
    if (!(cleanKey in state.facts)) {
      return false;
    }
    delete state.facts[cleanKey];
    flush();
    options.hooks?.onForgetFact?.(cleanKey);
    return true;
  }

  function clearConversation(conversationId: string): void {
    state.turns = state.turns.filter(
      (t) => t.conversationId !== conversationId,
    );
    flush();
    options.hooks?.onClearConversation?.(conversationId);
  }

  function getStats() {
    return {
      totalTurns: state.turns.length,
      totalFacts: Object.keys(state.facts).length,
      persisted: Boolean(store),
    };
  }

  return {
    hydrate,
    recordTurn,
    getRecentTurns,
    rememberFact,
    recallFacts,
    forgetFact,
    clearConversation,
    getStats,
  };
}
