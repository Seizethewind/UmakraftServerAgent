import crypto from 'node:crypto';
import {
  createConfinedJsonStore,
  type ConfinedJsonStore,
} from '../Memory/jsonPersistence.ts';
import type {
  CreateUnverifiedDocInput,
  RewriteProgress,
  UnverifiedDoc,
  UnverifiedDocView,
  UpdateUnverifiedDocInput,
} from './types.ts';

export interface UnverifiedDocsHooks {
  onUpsert?: (doc: UnverifiedDoc) => void;
  onRemove?: (id: string) => void;
}

export interface UnverifiedDocsStoreOptions {
  persistDir?: string;
  hooks?: UnverifiedDocsHooks;
}

export interface UnverifiedDocsStore {
  hydrate: (docs: UnverifiedDoc[]) => UnverifiedDoc[];
  listDocs: () => UnverifiedDocView[];
  getDoc: (id: string) => UnverifiedDocView | undefined;
  createDoc: (input: CreateUnverifiedDocInput) => UnverifiedDoc;
  updateDoc: (id: string, patch: UpdateUnverifiedDocInput) => UnverifiedDoc | null;
  removeDoc: (id: string) => boolean;
  setProgress: (id: string, progress: RewriteProgress | null) => void;
  getStats: () => {
    total: number;
    rewriting: number;
    ready: number;
    failed: number;
    persisted: boolean;
  };
}

const INTERRUPTED_MESSAGE =
  'Rewrite was interrupted before completion (server restarted). Click Re-run AI Rewrite to retry.';

function normalizeTags(tags?: string[]): string[] {
  if (!Array.isArray(tags)) return [];
  return Array.from(new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean)));
}

function recoverInterruptedDocs(input: UnverifiedDoc[]): {
  recovered: UnverifiedDoc[];
  changed: UnverifiedDoc[];
} {
  const now = new Date().toISOString();
  const changed: UnverifiedDoc[] = [];
  const recovered = input.map((doc) => {
    if (doc.status !== 'rewriting') return {...doc};
    const next: UnverifiedDoc = {
      ...doc,
      status: 'failed',
      errorMessage: doc.errorMessage || INTERRUPTED_MESSAGE,
      updatedAt: now,
    };
    changed.push(next);
    return next;
  });
  return {recovered, changed};
}

export function createUnverifiedDocsStore(
  options: UnverifiedDocsStoreOptions = {},
): UnverifiedDocsStore {
  const store: ConfinedJsonStore<UnverifiedDoc[]> | null = options.persistDir
    ? createConfinedJsonStore<UnverifiedDoc[]>(
        options.persistDir,
        'unverified-docs.json',
        () => [],
      )
    : null;

  const initial = recoverInterruptedDocs(store ? store.load() : []);
  let docs: UnverifiedDoc[] = initial.recovered;
  if (initial.changed.length > 0) {
    store?.save(docs);
  }
  const progressMap = new Map<string, RewriteProgress>();

  function flush(): void {
    store?.save(docs);
  }

  function withProgress(doc: UnverifiedDoc): UnverifiedDocView {
    const progress = progressMap.get(doc.id);
    return progress ? {...doc, progress} : {...doc};
  }

  function hydrate(nextDocs: UnverifiedDoc[]): UnverifiedDoc[] {
    const {recovered, changed} = recoverInterruptedDocs(nextDocs);
    docs = recovered;
    progressMap.clear();
    flush();
    for (const item of changed) {
      options.hooks?.onUpsert?.(item);
    }
    return changed;
  }

  function createDoc(input: CreateUnverifiedDocInput): UnverifiedDoc {
    const now = new Date().toISOString();
    const doc: UnverifiedDoc = {
      id: `udoc-${crypto.randomUUID()}`,
      title: input.title.trim() || input.originalFilename.trim() || 'Untitled Document',
      originalFilename: input.originalFilename.trim(),
      sourceType: input.sourceType,
      pageCount: input.pageCount,
      rawText: input.rawText,
      rewrittenText: input.rewrittenText ?? '',
      tags: normalizeTags(input.tags),
      status: input.status ?? 'pending',
      errorMessage: input.errorMessage ?? null,
      createdAt: now,
      updatedAt: now,
    };
    docs.unshift(doc);
    flush();
    options.hooks?.onUpsert?.(doc);
    return doc;
  }

  function updateDoc(id: string, patch: UpdateUnverifiedDocInput): UnverifiedDoc | null {
    const idx = docs.findIndex((d) => d.id === id);
    if (idx === -1) return null;
    const prev = docs[idx];
    const updated: UnverifiedDoc = {
      ...prev,
      title: patch.title !== undefined ? patch.title.trim() || prev.title : prev.title,
      rewrittenText:
        patch.rewrittenText !== undefined ? patch.rewrittenText : prev.rewrittenText,
      tags: patch.tags !== undefined ? normalizeTags(patch.tags) : prev.tags,
      status: patch.status ?? prev.status,
      errorMessage:
        patch.errorMessage !== undefined ? patch.errorMessage : prev.errorMessage,
      updatedAt: new Date().toISOString(),
    };
    docs[idx] = updated;
    flush();
    options.hooks?.onUpsert?.(updated);
    return updated;
  }

  function removeDoc(id: string): boolean {
    const before = docs.length;
    docs = docs.filter((d) => d.id !== id);
    progressMap.delete(id);
    if (docs.length === before) return false;
    flush();
    options.hooks?.onRemove?.(id);
    return true;
  }

  function setProgress(id: string, progress: RewriteProgress | null): void {
    if (!progress) {
      progressMap.delete(id);
      return;
    }
    progressMap.set(id, progress);
  }

  return {
    hydrate,
    listDocs: () =>
      [...docs]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map(withProgress),
    getDoc: (id) => {
      const found = docs.find((d) => d.id === id);
      return found ? withProgress(found) : undefined;
    },
    createDoc,
    updateDoc,
    removeDoc,
    setProgress,
    getStats: () => ({
      total: docs.length,
      rewriting: docs.filter((d) => d.status === 'rewriting').length,
      ready: docs.filter((d) => d.status === 'ready').length,
      failed: docs.filter((d) => d.status === 'failed').length,
      persisted: Boolean(store),
    }),
  };
}
