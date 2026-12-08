import {
  createConfinedJsonStore,
  type ConfinedJsonStore,
} from '../Memory/jsonPersistence.ts';

export interface KnowledgeEntry {
  id: string;
  title: string;
  content: string;
  tags: string[];
  source: string;
  updatedAt: string;
}

export interface AddKnowledgeInput {
  title: string;
  content: string;
  tags?: string[];
  source?: string;
}

export interface KnowledgeStoreHooks {
  onUpsert?: (entry: KnowledgeEntry) => void;
  onRemove?: (id: string) => void;
}

export interface KnowledgeStoreOptions {
  persistDir?: string;
  hooks?: KnowledgeStoreHooks;
}

export interface KnowledgeStore {
  hydrate: (docs: KnowledgeEntry[]) => void;
  addDocument: (input: AddKnowledgeInput) => KnowledgeEntry;
  searchDocuments: (query: string, limit?: number) => KnowledgeEntry[];
  listDocuments: () => KnowledgeEntry[];
  getDocument: (id: string) => KnowledgeEntry | undefined;
  removeDocument: (id: string) => boolean;
  getStats: () => {totalDocuments: number; persisted: boolean};
}

export function createKnowledgeStore(
  options: KnowledgeStoreOptions = {},
): KnowledgeStore {
  const store: ConfinedJsonStore<KnowledgeEntry[]> | null = options.persistDir
    ? createConfinedJsonStore<KnowledgeEntry[]>(
        options.persistDir,
        'knowledge.json',
        () => [],
      )
    : null;

  let entries: KnowledgeEntry[] = store ? store.load() : [];
  let seq = entries.length + 1;

  function flush(): void {
    store?.save(entries);
  }

  function hydrate(docs: KnowledgeEntry[]): void {
    entries = [...docs];
    seq = entries.length + 1;
  }

  function addDocument(input: AddKnowledgeInput): KnowledgeEntry {
    const cleanTitle = input.title.trim();
    const cleanContent = input.content.trim();
    if (!cleanTitle || !cleanContent) {
      throw new Error('Knowledge document "title" and "content" are required.');
    }
    const entry: KnowledgeEntry = {
      id: `doc-${seq++}-${Date.now().toString(36)}`,
      title: cleanTitle,
      content: cleanContent,
      tags: Array.isArray(input.tags)
        ? input.tags.map((t) => t.trim().toLowerCase()).filter(Boolean)
        : [],
      source: input.source?.trim() || 'manual',
      updatedAt: new Date().toISOString(),
    };
    entries.push(entry);
    flush();
    options.hooks?.onUpsert?.(entry);
    return entry;
  }

  function searchDocuments(query: string, limit = 5): KnowledgeEntry[] {
    const terms = query
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 2);
    if (terms.length === 0) {
      return entries.slice(-limit).reverse();
    }

    const scored = entries
      .map((doc) => {
        const titleLower = doc.title.toLowerCase();
        const contentLower = doc.content.toLowerCase();
        let score = 0;
        for (const term of terms) {
          if (titleLower.includes(term)) score += 3;
          if (doc.tags.some((tag) => tag.includes(term))) score += 2;
          if (contentLower.includes(term)) score += 1;
        }
        return {doc, score};
      })
      .filter((item) => item.score > 0);

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map((item) => item.doc);
  }

  function removeDocument(id: string): boolean {
    const before = entries.length;
    entries = entries.filter((e) => e.id !== id);
    if (entries.length === before) return false;
    flush();
    options.hooks?.onRemove?.(id);
    return true;
  }

  return {
    hydrate,
    addDocument,
    searchDocuments,
    listDocuments: () => [...entries],
    getDocument: (id) => entries.find((e) => e.id === id),
    removeDocument,
    getStats: () => ({totalDocuments: entries.length, persisted: Boolean(store)}),
  };
}
