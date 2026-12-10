import {useCallback, useEffect, useMemo, useState} from 'react';
import type {
  RosterFilterMode,
  RosterMemberEntry,
  RosterStats,
  RosterSyncReport,
} from '../types/roster.ts';

interface ApiEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

interface RosterPayload {
  members: RosterMemberEntry[];
  stats: RosterStats;
  syncReport: RosterSyncReport;
}

export function useMemberRoster() {
  const [members, setMembers] = useState<RosterMemberEntry[]>([]);
  const [stats, setStats] = useState<RosterStats>({total: 0, linked: 0, unlinked: 0});
  const [syncReport, setSyncReport] = useState<RosterSyncReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<RosterFilterMode>('all');

  const loadRoster = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/lilyai/roster');
      const json = (await res.json()) as ApiEnvelope<RosterPayload>;
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error ?? 'Failed to load member roster.');
      }
      setMembers(json.data.members);
      setStats(json.data.stats);
      setSyncReport(json.data.syncReport);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load roster.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRoster();
  }, [loadRoster]);

  const upsertMember = useCallback(
    async (input: {
      discordUserId: string;
      discordUsername?: string;
      trainerId?: string | null;
      ingameName?: string | null;
    }): Promise<boolean> => {
      setSaving(true);
      setError('');
      try {
        const res = await fetch('/api/lilyai/roster', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify(input),
        });
        const json = (await res.json()) as ApiEnvelope<{entry: RosterMemberEntry}>;
        if (!res.ok || !json.ok) {
          throw new Error(json.error ?? 'Unable to save member entry.');
        }
        await loadRoster();
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Save failed.');
        return false;
      } finally {
        setSaving(false);
      }
    },
    [loadRoster],
  );

  const removeMember = useCallback(
    async (discordUserId: string): Promise<boolean> => {
      setSaving(true);
      setError('');
      try {
        const res = await fetch(
          `/api/lilyai/roster/${encodeURIComponent(discordUserId)}`,
          {method: 'DELETE'},
        );
        const json = (await res.json()) as ApiEnvelope<{removed: boolean}>;
        if (!res.ok || !json.ok) {
          throw new Error(json.error ?? 'Unable to remove member entry.');
        }
        await loadRoster();
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Remove failed.');
        return false;
      } finally {
        setSaving(false);
      }
    },
    [loadRoster],
  );

  const syncNow = useCallback(async () => {
    setSyncing(true);
    setError('');
    try {
      const res = await fetch('/api/lilyai/roster/sync', {method: 'POST'});
      const json = (await res.json()) as ApiEnvelope<RosterPayload>;
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error ?? 'Roster sync failed.');
      }
      setMembers(json.data.members);
      setStats(json.data.stats);
      setSyncReport(json.data.syncReport);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setSyncing(false);
    }
  }, []);

  const filteredMembers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter((m) => {
      if (filter === 'linked' && !m.trainerId) return false;
      if (filter === 'unlinked' && m.trainerId) return false;
      if (!q) return true;
      return (
        m.discordUsername.toLowerCase().includes(q) ||
        m.discordUserId.toLowerCase().includes(q) ||
        (m.trainerId?.toLowerCase().includes(q) ?? false) ||
        (m.ingameName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [members, query, filter]);

  return {
    members: filteredMembers,
    totalMembers: members.length,
    stats,
    syncReport,
    loading,
    syncing,
    saving,
    error,
    query,
    setQuery,
    filter,
    setFilter,
    loadRoster,
    upsertMember,
    removeMember,
    syncNow,
  };
}
