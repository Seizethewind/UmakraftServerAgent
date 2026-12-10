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

export interface UpdateKnowledgeInput {
  title?: string;
  content?: string;
  tags?: string[];
}

export interface KnowledgeWriteOptions {
  skipHook?: boolean;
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
  addDocument: (input: AddKnowledgeInput, writeOpts?: KnowledgeWriteOptions) => KnowledgeEntry;
  updateDocument: (
    id: string,
    patch: UpdateKnowledgeInput,
    writeOpts?: KnowledgeWriteOptions,
  ) => KnowledgeEntry | null;
  searchDocuments: (query: string, limit?: number) => KnowledgeEntry[];
  listDocuments: () => KnowledgeEntry[];
  getDocument: (id: string) => KnowledgeEntry | undefined;
  removeDocument: (id: string, writeOpts?: KnowledgeWriteOptions) => boolean;
  getStats: () => {totalDocuments: number; persisted: boolean};
}

function normalizeTags(tags?: string[]): string[] {
  if (!Array.isArray(tags)) return [];
  return Array.from(new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean)));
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

  function addDocument(
    input: AddKnowledgeInput,
    writeOpts?: KnowledgeWriteOptions,
  ): KnowledgeEntry {
    const cleanTitle = input.title.trim();
    const cleanContent = input.content.trim();
    if (!cleanTitle || !cleanContent) {
      throw new Error('Knowledge document "title" and "content" are required.');
    }
    const entry: KnowledgeEntry = {
      id: `doc-${seq++}-${Date.now().toString(36)}`,
      title: cleanTitle,
      content: cleanContent,
      tags: normalizeTags(input.tags),
      source: input.source?.trim() || 'manual',
      updatedAt: new Date().toISOString(),
    };
    entries.push(entry);
    flush();
    if (!writeOpts?.skipHook) options.hooks?.onUpsert?.(entry);
    return entry;
  }

  function updateDocument(
    id: string,
    patch: UpdateKnowledgeInput,
    writeOpts?: KnowledgeWriteOptions,
  ): KnowledgeEntry | null {
    const idx = entries.findIndex((e) => e.id === id);
    if (idx === -1) return null;
    const prev = entries[idx];
    const cleanTitle = patch.title !== undefined ? patch.title.trim() : prev.title;
    const cleanContent = patch.content !== undefined ? patch.content.trim() : prev.content;
    if (!cleanTitle || !cleanContent) {
      throw new Error('Knowledge document "title" and "content" cannot be empty.');
    }
    const updated: KnowledgeEntry = {
      ...prev,
      title: cleanTitle,
      content: cleanContent,
      tags: patch.tags !== undefined ? normalizeTags(patch.tags) : prev.tags,
      updatedAt: new Date().toISOString(),
    };
    entries[idx] = updated;
    flush();
    if (!writeOpts?.skipHook) options.hooks?.onUpsert?.(updated);
    return updated;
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

  function removeDocument(id: string, writeOpts?: KnowledgeWriteOptions): boolean {
    const before = entries.length;
    entries = entries.filter((e) => e.id !== id);
    if (entries.length === before) return false;
    flush();
    if (!writeOpts?.skipHook) options.hooks?.onRemove?.(id);
    return true;
  }

  return {
    hydrate,
    addDocument,
    updateDocument,
    searchDocuments,
    listDocuments: () => [...entries],
    getDocument: (id) => entries.find((e) => e.id === id),
    removeDocument,
    getStats: () => ({totalDocuments: entries.length, persisted: Boolean(store)}),
  };
}
