import {count, eq} from 'drizzle-orm';
import type {
  RosterLinkSource,
  RosterMemberEntry,
} from '../Roster/types.ts';
import type {LilyNeonDb} from './neonClient.ts';
import {memberRoster} from './schema.ts';

export const ROSTER_DDL_STATEMENTS: ReadonlyArray<string> = [
  `CREATE TABLE IF NOT EXISTS member_roster (
    discord_user_id TEXT PRIMARY KEY,
    discord_username TEXT NOT NULL,
    trainer_id TEXT,
    ingame_name TEXT,
    guild_id TEXT,
    link_source TEXT NOT NULL,
    linked_at TEXT,
    last_seen_at TEXT,
    last_synced_at TEXT,
    updated_at TEXT NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_member_roster_trainer_id
    ON member_roster (trainer_id)
    WHERE trainer_id IS NOT NULL`,
];

export async function loadRosterFromNeon(
  db: LilyNeonDb,
): Promise<RosterMemberEntry[]> {
  const rows = await db.select().from(memberRoster);
  return rows.map((row) => ({
    discordUserId: row.discordUserId,
    discordUsername: row.discordUsername,
    trainerId: row.trainerId ?? null,
    ingameName: row.ingameName ?? null,
    guildId: row.guildId ?? null,
    linkSource: (row.linkSource as RosterLinkSource) || 'passive',
    linkedAt: row.linkedAt ?? null,
    lastSeenAt: row.lastSeenAt ?? null,
    lastSyncedAt: row.lastSyncedAt ?? null,
    updatedAt: row.updatedAt,
  }));
}

export async function upsertRosterMemberToNeon(
  db: LilyNeonDb,
  entry: RosterMemberEntry,
): Promise<void> {
  await db
    .insert(memberRoster)
    .values({
      discordUserId: entry.discordUserId,
      discordUsername: entry.discordUsername,
      trainerId: entry.trainerId,
      ingameName: entry.ingameName,
      guildId: entry.guildId,
      linkSource: entry.linkSource,
      linkedAt: entry.linkedAt,
      lastSeenAt: entry.lastSeenAt,
      lastSyncedAt: entry.lastSyncedAt,
      updatedAt: entry.updatedAt,
    })
    .onConflictDoUpdate({
      target: memberRoster.discordUserId,
      set: {
        discordUsername: entry.discordUsername,
        trainerId: entry.trainerId,
        ingameName: entry.ingameName,
        guildId: entry.guildId,
        linkSource: entry.linkSource,
        linkedAt: entry.linkedAt,
        lastSeenAt: entry.lastSeenAt,
        lastSyncedAt: entry.lastSyncedAt,
        updatedAt: entry.updatedAt,
      },
    });
}

export async function deleteRosterMemberFromNeon(
  db: LilyNeonDb,
  discordUserId: string,
): Promise<void> {
  await db
    .delete(memberRoster)
    .where(eq(memberRoster.discordUserId, discordUserId));
}

export async function countRosterFromNeon(db: LilyNeonDb): Promise<number> {
  const rows = await db.select({c: count()}).from(memberRoster);
  return Number(rows[0]?.c ?? 0);
}
