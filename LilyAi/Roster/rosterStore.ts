import {createConfinedJsonStore} from '../Memory/jsonPersistence.ts';
import type {
  LinkSelfInput,
  RecordIncomingMemberInput,
  RosterMemberEntry,
  RosterStats,
  RosterStore,
  RosterStoreOptions,
  RosterSyncReport,
  UpsertRosterMemberInput,
} from './types.ts';

interface PersistedRosterPayload {
  members: RosterMemberEntry[];
  syncReport?: RosterSyncReport | null;
}

const DEFAULT_SYNC_REPORT: RosterSyncReport = {
  lastRunAt: null,
  nextRunAt: null,
  running: false,
  discordChecked: 0,
  discordUpdated: 0,
  discordFallbackUsed: false,
  mcpChecked: 0,
  mcpUpdated: 0,
  errors: [],
};

export function normalizeTrainerId(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed || null;
}

export function createRosterStore(options: RosterStoreOptions = {}): RosterStore {
  const members = new Map<string, RosterMemberEntry>();
  let syncReport: RosterSyncReport = {...DEFAULT_SYNC_REPORT};
  const disk = options.persistDir
    ? createConfinedJsonStore<PersistedRosterPayload>(options.persistDir, 'member-roster.json', () => ({members: []}))
    : null;

  const loaded = disk?.load();
  if (loaded && Array.isArray(loaded.members)) {
    for (const entry of loaded.members) {
      if (entry?.discordUserId) members.set(entry.discordUserId, {...entry});
    }
    if (loaded.syncReport) syncReport = {...DEFAULT_SYNC_REPORT, ...loaded.syncReport, running: false};
  }

  const persist = () => disk?.save({members: listMembers(), syncReport});

  function saveEntry(entry: RosterMemberEntry): RosterMemberEntry {
    members.set(entry.discordUserId, entry);
    persist();
    options.hooks?.onUpsert?.(entry);
    return entry;
  }

  function recordIncomingMember(input: RecordIncomingMemberInput): RosterMemberEntry {
    const discordUserId = input.discordUserId.trim();
    if (!discordUserId) throw new Error('discordUserId is required.');
    const existing = members.get(discordUserId);
    const now = input.timestamp?.trim() || new Date().toISOString();
    return saveEntry({
      discordUserId,
      discordUsername: input.discordUsername?.trim() || existing?.discordUsername || discordUserId,
      trainerId: existing?.trainerId ?? null,
      ingameName: existing?.ingameName ?? null,
      guildId: input.guildId?.trim() || existing?.guildId || null,
      linkSource: existing?.linkSource ?? 'passive',
      linkedAt: existing?.linkedAt ?? null,
      lastSeenAt: now,
      lastSyncedAt: existing?.lastSyncedAt ?? null,
      updatedAt: now,
    });
  }

  function upsertMember(input: UpsertRosterMemberInput): RosterMemberEntry {
    const discordUserId = input.discordUserId.trim();
    if (!discordUserId) throw new Error('Discord User ID is required.');
    const existing = members.get(discordUserId);
    const now = new Date().toISOString();
    const nextTrainerId =
      input.trainerId !== undefined ? normalizeTrainerId(input.trainerId) : (existing?.trainerId ?? null);
    if (nextTrainerId) {
      for (const other of members.values()) {
        if (other.trainerId === nextTrainerId && other.discordUserId !== discordUserId) {
          throw new Error(`Trainer ID "${nextTrainerId}" is already linked to ${other.discordUsername} (${other.discordUserId}).`);
        }
      }
    }
    const nextIgn = input.ingameName !== undefined
      ? (input.ingameName?.trim() || null)
      : nextTrainerId ? (existing?.ingameName ?? null) : null;
    return saveEntry({
      discordUserId,
      discordUsername: input.discordUsername?.trim() || existing?.discordUsername || discordUserId,
      trainerId: nextTrainerId,
      ingameName: nextIgn,
      guildId: input.guildId !== undefined ? (input.guildId?.trim() || null) : (existing?.guildId ?? null),
      linkSource: input.linkSource ?? existing?.linkSource ?? 'admin',
      linkedAt: nextTrainerId ? (existing?.trainerId === nextTrainerId && existing.linkedAt ? existing.linkedAt : now) : null,
      lastSeenAt: existing?.lastSeenAt ?? null,
      lastSyncedAt: input.lastSyncedAt !== undefined ? input.lastSyncedAt : (existing?.lastSyncedAt ?? null),
      updatedAt: now,
    });
  }

  function linkSelf(input: LinkSelfInput): RosterMemberEntry {
    const trainerId = normalizeTrainerId(input.trainerId);
    if (!trainerId || !/^[a-zA-Z0-9_-]{4,32}$/.test(trainerId)) {
      throw new Error('Provide a valid Trainer ID (4–32 letters or digits).');
    }
    return upsertMember({...input, trainerId, linkSource: input.source ?? 'chat'});
  }

  function removeMember(discordUserId: string): boolean {
    const id = discordUserId.trim();
    const deleted = members.delete(id);
    if (deleted) {
      persist();
      options.hooks?.onDelete?.(id);
    }
    return deleted;
  }

  function listMembers(): RosterMemberEntry[] {
    return Array.from(members.values()).sort((a, b) =>
      a.discordUsername.localeCompare(b.discordUsername, undefined, {sensitivity: 'base'}),
    );
  }

  function searchMembers(query?: string, linkedFilter: 'all' | 'linked' | 'unlinked' = 'all'): RosterMemberEntry[] {
    const q = query?.trim().toLowerCase() ?? '';
    return listMembers().filter((m) => {
      if (linkedFilter === 'linked' && !m.trainerId) return false;
      if (linkedFilter === 'unlinked' && m.trainerId) return false;
      if (!q) return true;
      return (
        m.discordUsername.toLowerCase().includes(q) ||
        m.discordUserId.toLowerCase().includes(q) ||
        (m.trainerId?.toLowerCase().includes(q) ?? false) ||
        (m.ingameName?.toLowerCase().includes(q) ?? false)
      );
    });
  }

  function getStats(): RosterStats {
    let linked = 0;
    for (const entry of members.values()) if (entry.trainerId) linked += 1;
    return {total: members.size, linked, unlinked: members.size - linked};
  }

  return {
    recordIncomingMember,
    linkSelf,
    upsertMember,
    removeMember,
    getMember: (id) => members.get(id.trim()),
    findByTrainerId: (tid) => {
      const target = normalizeTrainerId(tid);
      return target ? Array.from(members.values()).find((m) => m.trainerId === target) : undefined;
    },
    searchMembers,
    listMembers,
    hydrate: (entries, report) => {
      members.clear();
      for (const e of entries) if (e?.discordUserId) members.set(e.discordUserId, {...e});
      if (report) syncReport = {...DEFAULT_SYNC_REPORT, ...report, running: false};
      persist();
    },
    getStats,
    getSyncReport: () => ({...syncReport}),
    setSyncReport: (report) => {
      syncReport = {...report};
      persist();
      options.hooks?.onSyncReport?.(syncReport);
    },
  };
}
