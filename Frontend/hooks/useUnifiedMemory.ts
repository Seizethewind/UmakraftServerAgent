import {useCallback, useEffect, useState} from 'react';
import type {
  MemoryCategory,
  MemoryCategoryFilter,
  ProjectBlueprint,
  UnifiedMemoryPayload,
} from '../types/memory.ts';

export function useUnifiedMemory() {
  const [workspaceId, setWorkspaceId] = useState<string>('all');
  const [category, setCategory] = useState<MemoryCategoryFilter>('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [data, setData] = useState<UnifiedMemoryPayload | null>(null);

  const refresh = useCallback(async (opts?: {q?: string; cat?: MemoryCategoryFilter; pid?: string}) => {
    const q = opts?.q ?? query;
    const cat = opts?.cat ?? category;
    const pid = opts?.pid ?? workspaceId;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (cat !== 'all') params.set('category', cat);
      if (pid !== 'all') params.set('projectId', pid);
      const res = await fetch(`/api/lilyai/memory/unified?${params.toString()}`);
      const json = (await res.json()) as {ok: boolean; data?: UnifiedMemoryPayload; error?: string};
      if (!res.ok || !json.ok || !json.data) throw new Error(json.error ?? `HTTP ${res.status}`);
      setData(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load unified memory.');
    } finally {
      setLoading(false);
    }
  }, [query, category, workspaceId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function saveBlueprint(
    projectId: string,
    patch: Pick<ProjectBlueprint, 'title' | 'summary' | 'stack' | 'architecture' | 'conventions' | 'keyPaths'>,
  ) {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/lilyai/projects/blueprints/${encodeURIComponent(projectId)}`, {
        method: 'PUT',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(patch),
      });
      const json = (await res.json()) as {ok: boolean; error?: string};
      if (!res.ok || !json.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      setNotice(`Saved Project Blueprint for "${projectId}".`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save blueprint.');
    } finally {
      setSaving(false);
    }
  }

  async function resolveProposal(projectId: string, action: 'approve' | 'dismiss') {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/lilyai/projects/blueprints/${encodeURIComponent(projectId)}/proposal`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({action}),
      });
      const json = (await res.json()) as {ok: boolean; error?: string};
      if (!res.ok || !json.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      setNotice(action === 'approve' ? 'Blueprint proposal approved and merged.' : 'Blueprint proposal dismissed.');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process proposal.');
    } finally {
      setSaving(false);
    }
  }

  async function addProjectEntry(input: {
    projectId: string;
    category: MemoryCategory;
    title: string;
    summary: string;
    verifiedOutcome?: string;
  }) {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/lilyai/projects/memory', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(input),
      });
      const json = (await res.json()) as {ok: boolean; error?: string};
      if (!res.ok || !json.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      setNotice(`Logged "${input.title}" to ${input.projectId}.`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to log project entry.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteProjectEntry(id: string) {
    setSaving(true);
    setError('');
    try {
      const res = await fetch(`/api/lilyai/projects/memory/${encodeURIComponent(id)}`, {method: 'DELETE'});
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete entry.');
    } finally {
      setSaving(false);
    }
  }

  async function saveFact(key: string, value: string, cat: MemoryCategory, projectId: string) {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/lilyai/memory/facts', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({key, value, category: cat, projectId}),
      });
      const json = (await res.json()) as {ok: boolean; error?: string};
      if (!res.ok || !json.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      setNotice(`Saved fact "${key}".`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save fact.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteFact(key: string) {
    setSaving(true);
    setError('');
    try {
      const res = await fetch(`/api/lilyai/memory/facts/${encodeURIComponent(key)}`, {method: 'DELETE'});
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete fact.');
    } finally {
      setSaving(false);
    }
  }

  return {
    workspaceId, setWorkspaceId, category, setCategory, query, setQuery,
    loading, saving, error, notice, data, refresh,
    saveBlueprint, resolveProposal, addProjectEntry, deleteProjectEntry, saveFact, deleteFact,
  };
}
