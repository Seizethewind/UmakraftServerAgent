import {useCallback, useEffect, useMemo, useState} from 'react';
import type {
  ActiveGatewayProvider,
  CreatedApiKeySecret,
  CreateApiKeyPayload,
  PlatformApiKeyItem,
} from '../types/gateway.ts';

async function parseKeysResponse<T>(res: Response, fallback: string): Promise<T> {
  const raw = await res.text();
  let parsed: {ok?: boolean; data?: T; error?: string} | null = null;
  if (raw) {
    try {
      parsed = JSON.parse(raw) as {ok?: boolean; data?: T; error?: string};
    } catch {
      throw new Error(`${fallback} (HTTP ${res.status})`);
    }
  }
  if (!res.ok || !parsed?.ok) {
    throw new Error(parsed?.error ?? `${fallback} (HTTP ${res.status})`);
  }
  return parsed.data as T;
}

export function useApiKeys() {
  const [keys, setKeys] = useState<PlatformApiKeyItem[]>([]);
  const [activeProvider, setActiveProvider] = useState<ActiveGatewayProvider | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [createdSecret, setCreatedSecret] = useState<CreatedApiKeySecret | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'revoked'>('all');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/lilyai/keys');
      const data = await parseKeysResponse<{
        keys: PlatformApiKeyItem[];
        activeProvider: ActiveGatewayProvider | null;
      }>(res, 'Failed to load API keys');
      setKeys(data.keys);
      setActiveProvider(data.activeProvider);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load API keys.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const createKey = useCallback(async (payload: CreateApiKeyPayload): Promise<boolean> => {
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/lilyai/keys', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(payload),
      });
      const created = await parseKeysResponse<CreatedApiKeySecret>(res, 'Failed to create API key');
      setCreatedSecret(created);
      setKeys((prev) => [created.record, ...prev]);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create API key.');
      return false;
    } finally {
      setSubmitting(false);
    }
  }, []);

  const revokeKey = useCallback(async (id: string) => {
    setBusyId(id);
    setError('');
    try {
      const res = await fetch(`/api/lilyai/keys/${encodeURIComponent(id)}/revoke`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: '{}',
      });
      const updated = await parseKeysResponse<PlatformApiKeyItem>(res, 'Failed to revoke API key');
      setKeys((prev) => prev.map((item) => (item.id === id ? updated : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke API key.');
    } finally {
      setBusyId(null);
    }
  }, []);

  const deleteKey = useCallback(async (id: string) => {
    setBusyId(id);
    setError('');
    try {
      const res = await fetch(`/api/lilyai/keys/${encodeURIComponent(id)}`, {method: 'DELETE'});
      await parseKeysResponse<unknown>(res, 'Failed to delete API key');
      setKeys((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete API key.');
    } finally {
      setBusyId(null);
    }
  }, []);

  const filteredKeys = useMemo(() => {
    const q = search.trim().toLowerCase();
    return keys.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return item.name.toLowerCase().includes(q) || item.prefix.toLowerCase().includes(q);
    });
  }, [keys, search, statusFilter]);

  return {
    keys,
    filteredKeys,
    activeProvider,
    loading,
    submitting,
    busyId,
    error,
    createdSecret,
    search,
    statusFilter,
    setSearch,
    setStatusFilter,
    clearCreatedSecret: () => setCreatedSecret(null),
    refresh,
    createKey,
    revokeKey,
    deleteKey,
  };
}
