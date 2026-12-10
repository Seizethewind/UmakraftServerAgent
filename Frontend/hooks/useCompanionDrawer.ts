import {useCallback, useEffect, useState} from 'react';
import type {ProfileId} from '../types/conversation.ts';

export type CompanionDrawerTab = 'summary' | 'facts' | 'traits';
export type PersonalityToneValue = 'concise' | 'warm' | 'technical' | 'playful';

export interface RollingSummarySnapshot {
  summaryKey: string;
  conversationId: string;
  senderId: string;
  summaryText: string;
  summarizedTurnCount: number;
  lastTurnTimestamp: string;
  updatedAt: string;
}

export interface MemoryFactItem {
  key: string;
  value: string;
  updatedAt: string;
}

export interface PersonalitySnapshot {
  id: ProfileId | string;
  name: string;
  roleTitle: string;
  tone: PersonalityToneValue;
  traits: string[];
  behaviorRules: string[];
}

export function useCompanionDrawer(conversationId = 'workspace-http', senderId = 'workspace-user') {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<CompanionDrawerTab>('summary');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState<RollingSummarySnapshot | null>(null);
  const [totalTurns, setTotalTurns] = useState(0);
  const [facts, setFacts] = useState<MemoryFactItem[]>([]);
  const [personality, setPersonality] = useState<PersonalitySnapshot | null>(null);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = `conversationId=${encodeURIComponent(conversationId)}&senderId=${encodeURIComponent(senderId)}`;
      const [sumRes, memRes, persRes] = await Promise.all([
        fetch(`/api/lilyai/memory/summary?${qs}`),
        fetch(`/api/lilyai/memory?conversationId=${encodeURIComponent(conversationId)}`),
        fetch('/api/lilyai/personality'),
      ]);
      if (sumRes.ok) {
        const sJson = (await sumRes.json()) as {data?: {summary: RollingSummarySnapshot | null; totalTurns: number}};
        setSummary(sJson.data?.summary ?? null);
        setTotalTurns(sJson.data?.totalTurns ?? 0);
      }
      if (memRes.ok) {
        const mJson = (await memRes.json()) as {data?: {facts?: MemoryFactItem[]}};
        setFacts(Array.isArray(mJson.data?.facts) ? mJson.data.facts : []);
      }
      if (persRes.ok) {
        const pJson = (await persRes.json()) as {data?: PersonalitySnapshot};
        if (pJson.data) setPersonality(pJson.data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load companion state.');
    } finally {
      setLoading(false);
    }
  }, [conversationId, senderId]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const summarizeNow = useCallback(async () => {
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/lilyai/memory/summary', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({conversationId, senderId}),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {data?: {summary: RollingSummarySnapshot | null; totalTurns: number}};
      setSummary(json.data?.summary ?? null);
      if (typeof json.data?.totalTurns === 'number') setTotalTurns(json.data.totalTurns);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to summarize conversation.');
    } finally {
      setSaving(false);
    }
  }, [conversationId, senderId]);

  const clearSummary = useCallback(async () => {
    setSaving(true);
    setError('');
    try {
      const qs = `conversationId=${encodeURIComponent(conversationId)}&senderId=${encodeURIComponent(senderId)}`;
      const res = await fetch(`/api/lilyai/memory/summary?${qs}`, {method: 'DELETE'});
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setSummary(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear summary.');
    } finally {
      setSaving(false);
    }
  }, [conversationId, senderId]);

  const saveFact = useCallback(async (key: string, value: string) => {
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/lilyai/memory/facts', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({key: key.trim(), value: value.trim()}),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save fact.');
    } finally {
      setSaving(false);
    }
  }, [refreshAll]);

  const deleteFact = useCallback(async (key: string) => {
    setSaving(true);
    setError('');
    try {
      const res = await fetch(`/api/lilyai/memory/facts/${encodeURIComponent(key)}`, {method: 'DELETE'});
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setFacts((prev) => prev.filter((item) => item.key !== key));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete fact.');
    } finally {
      setSaving(false);
    }
  }, []);

  const updateTraits = useCallback(async (patch: Partial<PersonalitySnapshot>) => {
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/lilyai/personality', {
        method: 'PATCH',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {data?: PersonalitySnapshot};
      if (json.data) setPersonality(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update companion traits.');
    } finally {
      setSaving(false);
    }
  }, []);

  return {
    drawerOpen, setDrawerOpen, activeTab, setActiveTab,
    loading, saving, error, summary, totalTurns, facts, personality,
    refreshAll, summarizeNow, clearSummary, saveFact, deleteFact, updateTraits,
  };
}
