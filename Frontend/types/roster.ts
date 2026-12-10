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

export interface RosterStats {
  total: number;
  linked: number;
  unlinked: number;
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

export type RosterFilterMode = 'all' | 'linked' | 'unlinked';
