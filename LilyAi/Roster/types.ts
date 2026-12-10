export type RosterLinkSource = 'passive' | 'command' | 'chat' | 'mcp' | 'admin';

export interface RosterMemberEntry {
  discordUserId: string;
  discordUsername: string;
  trainerId: string | null;
  ingameName: string | null;
  guildId: string | null;
  linkSource: RosterLinkSource;
  linkedAt: string | null;
  lastSeenAt: string | null;
  lastSyncedAt: string | null;
  updatedAt: string;
}

export interface RosterSyncReport {
  lastRunAt: string | null;
  nextRunAt: string | null;
  running: boolean;
  discordChecked: number;
  discordUpdated: number;
  discordFallbackUsed: boolean;
  discordFallbackReason?: string;
  mcpChecked: number;
  mcpUpdated: number;
  errors: string[];
}

export interface RecordIncomingMemberInput {
  discordUserId: string;
  discordUsername?: string;
  guildId?: string;
  timestamp?: string;
}

export interface LinkSelfInput {
  discordUserId: string;
  discordUsername?: string;
  trainerId: string;
  ingameName?: string | null;
  guildId?: string | null;
  source?: RosterLinkSource;
}

export interface UpsertRosterMemberInput {
  discordUserId: string;
  discordUsername?: string;
  trainerId?: string | null;
  ingameName?: string | null;
  guildId?: string | null;
  linkSource?: RosterLinkSource;
  lastSyncedAt?: string | null;
}

export interface RosterStoreHooks {
  onUpsert?: (entry: RosterMemberEntry) => void;
  onDelete?: (discordUserId: string) => void;
  onSyncReport?: (report: RosterSyncReport) => void;
}

export interface RosterStoreOptions {
  persistDir?: string;
  hooks?: RosterStoreHooks;
}

export interface RosterStats {
  total: number;
  linked: number;
  unlinked: number;
}

export interface RosterStore {
  recordIncomingMember: (input: RecordIncomingMemberInput) => RosterMemberEntry;
  linkSelf: (input: LinkSelfInput) => RosterMemberEntry;
  upsertMember: (input: UpsertRosterMemberInput) => RosterMemberEntry;
  removeMember: (discordUserId: string) => boolean;
  getMember: (discordUserId: string) => RosterMemberEntry | undefined;
  findByTrainerId: (trainerId: string) => RosterMemberEntry | undefined;
  searchMembers: (query?: string, linkedFilter?: 'all' | 'linked' | 'unlinked') => RosterMemberEntry[];
  listMembers: () => RosterMemberEntry[];
  hydrate: (entries: RosterMemberEntry[], syncReport?: RosterSyncReport | null) => void;
  getStats: () => RosterStats;
  getSyncReport: () => RosterSyncReport;
  setSyncReport: (report: RosterSyncReport) => void;
}
