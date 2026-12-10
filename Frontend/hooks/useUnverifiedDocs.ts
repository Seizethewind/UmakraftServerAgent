import {useCallback, useEffect, useState} from 'react';
import type {
  KnowledgeDocItem,
  UnverifiedDoc,
  UnverifiedDocsStats,
} from '../types/docs.ts';
import {
  deleteKnowledgeDoc,
  deleteUnverifiedDoc,
  fetchDocsQueue,
  fetchDocsQueueSummary,
  patchKnowledgeDoc,
  patchUnverifiedDoc,
  triggerDocRewrite,
  uploadDocFile,
  verifyAndPublishDoc,
} from './docsApi.ts';

const EMPTY_STATS: UnverifiedDocsStats = {
  total: 0,
  rewriting: 0,
  ready: 0,
  failed: 0,
  persisted: false,
};

export function useUnverifiedDocs() {
  const [docs, setDocs] = useState<UnverifiedDoc[]>([]);
  const [knowledgeDocs, setKnowledgeDocs] = useState<KnowledgeDocItem[]>([]);
  const [stats, setStats] = useState<UnverifiedDocsStats>(EMPTY_STATS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const payload = await fetchDocsQueue();
      const nextDocs = payload.docs ?? [];
      setDocs(nextDocs);
      setStats(payload.stats ?? EMPTY_STATS);
      setKnowledgeDocs(payload.knowledge ?? []);
      setSelectedId((prev) =>
        prev && nextDocs.some((d) => d.id === prev) ? prev : (nextDocs[0]?.id ?? null),
      );
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Docs endpoint.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const pollQueue = useCallback(async () => {
    try {
      const summary = await fetchDocsQueueSummary();
      let needsFullRefresh = false;
      setStats(summary.stats ?? EMPTY_STATS);
      setDocs((prev) => {
        const prevMap = new Map(prev.map((d) => [d.id, d]));
        if (prev.length !== summary.docs.length) needsFullRefresh = true;
        return summary.docs.map((item) => {
          const existing = prevMap.get(item.id);
          if (!existing || (existing.status === 'rewriting' && item.status !== 'rewriting')) {
            needsFullRefresh = true;
          }
          return {
            ...item,
            rawText: existing?.rawText ?? '',
            rewrittenText: existing?.rewrittenText ?? '',
          };
        });
      });
      if (needsFullRefresh) await refresh(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to poll Docs queue.');
    }
  }, [refresh]);

  useEffect(() => {
    void refresh(false);
  }, [refresh]);

  const hasRewriting = docs.some((d) => d.status === 'rewriting');
  useEffect(() => {
    if (!hasRewriting) return;
    const timer = window.setInterval(() => void pollQueue(), 1200);
    return () => window.clearInterval(timer);
  }, [hasRewriting, pollQueue]);

  const runAction = useCallback(
    async <T,>(fn: () => Promise<T>, fallbackError: string): Promise<T | null> => {
      setSaving(true);
      setError('');
      try {
        const res = await fn();
        await refresh(true);
        return res;
      } catch (err) {
        setError(err instanceof Error ? err.message : fallbackError);
        return null;
      } finally {
        setSaving(false);
      }
    },
    [refresh],
  );

  const uploadFile = useCallback(
    async (params: {file: File; title?: string; tags?: string[]}) => {
      setUploading(true);
      setError('');
      try {
        const created = await uploadDocFile(params);
        setSelectedId(created.id);
        await refresh(true);
        return created;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to upload document.');
        return null;
      } finally {
        setUploading(false);
      }
    },
    [refresh],
  );

  const updateDraft = useCallback(
    async (id: string, patch: {title?: string; rewrittenText?: string; tags?: string[]}) =>
      Boolean(await runAction(async () => (await patchUnverifiedDoc(id, patch)) && true, 'Failed to save draft.')),
    [runAction],
  );

  const reRewriteDraft = useCallback(
    async (id: string) =>
      Boolean(await runAction(async () => (await triggerDocRewrite(id)) && true, 'Failed to restart rewrite.')),
    [runAction],
  );

  const verifyDraft = useCallback(
    async (id: string, override?: {title?: string; rewrittenText?: string; tags?: string[]}) =>
      Boolean(await runAction(async () => { await verifyAndPublishDoc(id, override); return true; }, 'Failed to publish document.')),
    [runAction],
  );

  const discardDraft = useCallback(
    async (id: string) =>
      Boolean(await runAction(async () => { await deleteUnverifiedDoc(id); return true; }, 'Failed to discard draft.')),
    [runAction],
  );

  const updatePublishedDoc = useCallback(
    async (id: string, patch: {title?: string; content?: string; tags?: string[]}) =>
      Boolean(await runAction(async () => (await patchKnowledgeDoc(id, patch)) && true, 'Failed to update published document.')),
    [runAction],
  );

  const deletePublishedDoc = useCallback(
    async (id: string) =>
      Boolean(await runAction(async () => { await deleteKnowledgeDoc(id); return true; }, 'Failed to delete published document.')),
    [runAction],
  );

  return {
    docs,
    knowledgeDocs,
    stats,
    selectedDoc: docs.find((d) => d.id === selectedId) ?? null,
    selectedId,
    setSelectedId,
    loading,
    uploading,
    saving,
    error,
    refresh,
    uploadFile,
    updateDraft,
    reRewriteDraft,
    verifyDraft,
    discardDraft,
    updatePublishedDoc,
    deletePublishedDoc,
  };
}
