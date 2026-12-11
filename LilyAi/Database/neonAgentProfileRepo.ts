import {count, eq} from 'drizzle-orm';
import {
  buildDefaultSpeakingVoice,
  DEFAULT_VISUAL_APPEARANCE_LOCK,
  isValidEmoteCategory,
  normalizeSpeakingVoice,
  type AgentProfileData,
  type AgentProfileStore,
  type AgentProfileStoreHooks,
  type AllowedImageMime,
  type AvatarFrame,
  type AvatarMode,
  type EmoteCategory,
  type EmotePoolItem,
  type StoredMediaRecord,
} from '../AgentProfile/index.ts';
import type {PersonalityTone} from '../Personality/profiles.ts';
import type {LilyNeonDb} from './neonClient.ts';
import type {PersistenceTracker} from './persistenceGateway.ts';
import {agentEmotePool, agentProfileTable} from './agentProfileSchema.ts';

export const AGENT_PROFILE_DDL_STATEMENTS: ReadonlyArray<string> = [
  `CREATE TABLE IF NOT EXISTS agent_profile (
    id TEXT PRIMARY KEY DEFAULT 'lily',
    name TEXT NOT NULL, role_title TEXT NOT NULL, bio TEXT NOT NULL,
    appearance_lock TEXT NOT NULL DEFAULT '', tone TEXT NOT NULL,
    traits JSONB NOT NULL, do_rules JSONB NOT NULL, dont_rules JSONB NOT NULL, instructions TEXT NOT NULL,
    avatar_media_id TEXT, avatar_mode TEXT NOT NULL DEFAULT 'default', avatar_frame TEXT NOT NULL DEFAULT 'circle',
    avatar_mime TEXT, avatar_byte_size INTEGER, avatar_data_base64 TEXT,
    updated_at TEXT NOT NULL
  )`,
  `ALTER TABLE agent_profile ADD COLUMN IF NOT EXISTS appearance_lock TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE agent_profile ADD COLUMN IF NOT EXISTS avatar_mode TEXT NOT NULL DEFAULT 'default'`,
  `ALTER TABLE agent_profile ADD COLUMN IF NOT EXISTS avatar_frame TEXT NOT NULL DEFAULT 'circle'`,
  `ALTER TABLE agent_profile ADD COLUMN IF NOT EXISTS speaking_voice JSONB`,
  `CREATE TABLE IF NOT EXISTS agent_emote_pool (
    id TEXT PRIMARY KEY, emotion TEXT NOT NULL, label TEXT NOT NULL, mime_type TEXT NOT NULL,
    byte_size INTEGER NOT NULL, data_base64 TEXT NOT NULL, source TEXT NOT NULL, created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_agent_emote_emotion ON agent_emote_pool (emotion, created_at ASC)`,
];

export async function upsertAgentProfileToNeon(
  db: LilyNeonDb,
  profile: AgentProfileData,
  avatarMedia: StoredMediaRecord | null,
): Promise<void> {
  const row = {
    id: profile.id, name: profile.name, roleTitle: profile.roleTitle, bio: profile.bio,
    appearanceLock: profile.appearanceLock, tone: profile.tone,
    traits: profile.traits, doRules: profile.doRules, dontRules: profile.dontRules, instructions: profile.instructions,
    speakingVoice: profile.speakingVoice,
    avatarMediaId: avatarMedia?.id ?? null, avatarMode: profile.avatarMode, avatarFrame: profile.avatarFrame,
    avatarMime: avatarMedia?.mimeType ?? null,
    avatarByteSize: avatarMedia?.byteSize ?? null, avatarDataBase64: avatarMedia?.dataBase64 ?? null,
    updatedAt: profile.updatedAt,
  };
  await db.insert(agentProfileTable).values(row).onConflictDoUpdate({target: agentProfileTable.id, set: row});
}

export async function insertAgentEmoteToNeon(db: LilyNeonDb, item: EmotePoolItem & {dataBase64: string}): Promise<void> {
  const row = {
    id: item.id, emotion: item.emotion, label: item.label, mimeType: item.mimeType,
    byteSize: item.byteSize, dataBase64: item.dataBase64, source: item.source, createdAt: item.createdAt,
  };
  await db.insert(agentEmotePool).values(row).onConflictDoUpdate({target: agentEmotePool.id, set: row});
}

export async function deleteAgentEmoteFromNeon(db: LilyNeonDb, id: string): Promise<void> {
  await db.delete(agentEmotePool).where(eq(agentEmotePool.id, id));
}

export async function countAgentEmotesFromNeon(db: LilyNeonDb): Promise<number> {
  const rows = await db.select({c: count()}).from(agentEmotePool);
  return Number(rows[0]?.c ?? 0);
}

export async function loadAgentProfileFromNeon(db: LilyNeonDb): Promise<{
  profile: AgentProfileData | null;
  avatarMedia: StoredMediaRecord | null;
  emotes: Array<EmotePoolItem & {dataBase64: string}>;
}> {
  const [profileRows, emoteRows] = await Promise.all([
    db.select().from(agentProfileTable).where(eq(agentProfileTable.id, 'lily')),
    db.select().from(agentEmotePool),
  ]);
  const row = profileRows[0];
  const fallbackMode: AvatarMode = row?.avatarMediaId ? 'custom' : 'default';
  const avatarMode: AvatarMode =
    row?.avatarMode === 'custom' || row?.avatarMode === 'svg' || row?.avatarMode === 'default'
      ? row.avatarMode
      : fallbackMode;
  const avatarFrame: AvatarFrame = row?.avatarFrame === 'square' ? 'square' : 'circle';
  const profile: AgentProfileData | null = row
    ? {
        id: 'lily', name: row.name, roleTitle: row.roleTitle, bio: row.bio,
        appearanceLock: row.appearanceLock?.trim() ? row.appearanceLock : DEFAULT_VISUAL_APPEARANCE_LOCK,
        tone: row.tone as PersonalityTone,
        traits: Array.isArray(row.traits) ? row.traits : [],
        doRules: Array.isArray(row.doRules) ? row.doRules : [],
        dontRules: Array.isArray(row.dontRules) ? row.dontRules : [],
        instructions: row.instructions, avatarMediaId: row.avatarMediaId ?? null,
        avatarMode, avatarFrame,
        speakingVoice: normalizeSpeakingVoice(row.speakingVoice, buildDefaultSpeakingVoice()),
        updatedAt: row.updatedAt,
      }
    : null;
  const avatarMedia: StoredMediaRecord | null =
    row?.avatarMediaId && row.avatarMime && row.avatarDataBase64
      ? {id: row.avatarMediaId, mimeType: row.avatarMime as AllowedImageMime, byteSize: Number(row.avatarByteSize ?? 0), dataBase64: row.avatarDataBase64}
      : null;
  const emotes = emoteRows
    .filter((e) => isValidEmoteCategory(e.emotion))
    .map((e) => ({
      id: e.id, emotion: e.emotion as EmoteCategory, label: e.label, mimeType: e.mimeType as AllowedImageMime,
      byteSize: Number(e.byteSize), source: (e.source === 'ai' ? 'ai' : 'upload') as 'upload' | 'ai',
      createdAt: e.createdAt, dataBase64: e.dataBase64,
    }));
  return {profile, avatarMedia, emotes};
}

export function buildAgentProfileHooks(tracker: PersistenceTracker): AgentProfileStoreHooks {
  const db = () => tracker.bundle!.db;
  return {
    onSaveProfile: (profile, avatarMedia) => tracker.runAsync(() => upsertAgentProfileToNeon(db(), profile, avatarMedia)),
    onAddEmote: (item) => tracker.runAsync(() => insertAgentEmoteToNeon(db(), item)),
    onDeleteEmote: (id) => tracker.runAsync(() => deleteAgentEmoteFromNeon(db(), id)),
  };
}

export async function hydrateAgentProfileFromNeon(db: LilyNeonDb, store?: AgentProfileStore): Promise<void> {
  if (!store) return;
  const loaded = await loadAgentProfileFromNeon(db);
  if (loaded.profile || loaded.emotes.length > 0) {
    store.hydrate({profile: loaded.profile ?? undefined, avatarMedia: loaded.avatarMedia, emotes: loaded.emotes});
  } else {
    const state = store.exportFullState();
    await upsertAgentProfileToNeon(db, state.profile, state.avatarMedia);
  }
}
