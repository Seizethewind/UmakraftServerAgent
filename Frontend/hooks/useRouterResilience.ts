import {useCallback, useEffect, useState} from 'react';
import type {
  GatewayResilienceSnapshot,
  ModelHealthStatus,
  RouterResilienceConfig,
} from '../types/gateway.ts';

async function parseJson<T>(res: Response, fallback: string): Promise<T> {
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

export function useRouterResilience() {
  const [savedConfig, setSavedConfig] = useState<RouterResilienceConfig | null>(null);
  const [draft, setDraft] = useState<RouterResilienceConfig | null>(null);
  const [health, setHealth] = useState<ModelHealthStatus[]>([]);
  const [primaryModel, setPrimaryModel] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const applySnapshot = useCallback((snap: GatewayResilienceSnapshot) => {
    setSavedConfig(snap.config);
    setDraft(snap.config);
    setHealth(snap.modelHealth);
    setPrimaryModel(snap.primaryModel);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/lilyai/gateway/resilience');
      const snap = await parseJson<GatewayResilienceSnapshot>(res, 'Failed to load router failover config');
      applySnapshot(snap);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load router failover config.');
    } finally {
      setLoading(false);
    }
  }, [applySnapshot]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const addFallbackModel = useCallback((rawModel: string) => {
    const clean = rawModel.trim();
    if (!clean) return;
    setNotice('');
    setDraft((prev) => {
      if (!prev || prev.fallbackModels.includes(clean)) return prev;
      return {...prev, fallbackModels: [...prev.fallbackModels, clean].slice(0, 12)};
    });
  }, []);

  const removeFallbackModel = useCallback((modelId: string) => {
    setNotice('');
    setDraft((prev) =>
      prev ? {...prev, fallbackModels: prev.fallbackModels.filter((m) => m !== modelId)} : prev,
    );
  }, []);

  const moveFallbackModel = useCallback((index: number, delta: -1 | 1) => {
    setNotice('');
    setDraft((prev) => {
      if (!prev) return prev;
      const target = index + delta;
      if (target < 0 || target >= prev.fallbackModels.length) return prev;
      const next = [...prev.fallbackModels];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return {...prev, fallbackModels: next};
    });
  }, []);

  const setField = useCallback(
    <K extends Exclude<keyof RouterResilienceConfig, 'fallbackModels'>>(
      key: K,
      value: number,
    ) => {
      setNotice('');
      setDraft((prev) => (prev ? {...prev, [key]: value} : prev));
    },
    [],
  );

  const saveConfig = useCallback(async () => {
    if (!draft) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/lilyai/gateway/resilience', {
        method: 'PUT',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(draft),
      });
      const snap = await parseJson<GatewayResilienceSnapshot>(res, 'Failed to save failover config');
      applySnapshot(snap);
      setNotice('Router failover configuration saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save failover config.');
    } finally {
      setSaving(false);
    }
  }, [draft, applySnapshot]);

  const resetHealth = useCallback(async () => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/lilyai/gateway/resilience/reset-health', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: '{}',
      });
      const snap = await parseJson<GatewayResilienceSnapshot>(res, 'Failed to reset circuit health');
      applySnapshot(snap);
      setNotice('Circuit cooldowns cleared.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset circuit health.');
    } finally {
      setSaving(false);
    }
  }, [applySnapshot]);

  const dirty = Boolean(draft && savedConfig && JSON.stringify(draft) !== JSON.stringify(savedConfig));

  return {
    draft,
    health,
    primaryModel,
    loading,
    saving,
    dirty,
    notice,
    error,
    refresh,
    addFallbackModel,
    removeFallbackModel,
    moveFallbackModel,
    setField,
    saveConfig,
    resetHealth,
  };
}
