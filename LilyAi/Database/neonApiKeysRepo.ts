import {desc, eq, sql as drizzleSql} from 'drizzle-orm';
import type {
  ApiKeyScope,
  ApiKeyStatus,
  PlatformApiKeyRecord,
} from '../Gateway/types.ts';
import type {LilyNeonDb} from './neonClient.ts';
import {platformApiKeys} from './schema.ts';

export const API_KEYS_DDL_STATEMENTS: ReadonlyArray<string> = [
  `CREATE TABLE IF NOT EXISTS platform_api_keys (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    prefix TEXT NOT NULL,
    key_hash TEXT NOT NULL,
    scope TEXT NOT NULL,
    inject_knowledge BOOLEAN NOT NULL DEFAULT TRUE,
    allow_tools BOOLEAN NOT NULL DEFAULT TRUE,
    enforce_lily_character BOOLEAN NOT NULL DEFAULT FALSE,
    status TEXT NOT NULL DEFAULT 'active',
    request_count INTEGER NOT NULL DEFAULT 0,
    prompt_tokens INTEGER NOT NULL DEFAULT 0,
    completion_tokens INTEGER NOT NULL DEFAULT 0,
    last_used_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `ALTER TABLE platform_api_keys ADD COLUMN IF NOT EXISTS enforce_lily_character BOOLEAN NOT NULL DEFAULT FALSE`,
  `CREATE INDEX IF NOT EXISTS idx_platform_api_keys_hash ON platform_api_keys (key_hash)`,
];

export async function loadApiKeysFromNeon(
  db: LilyNeonDb,
): Promise<PlatformApiKeyRecord[]> {
  const rows = await db
    .select()
    .from(platformApiKeys)
    .orderBy(desc(platformApiKeys.createdAt));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    keyHash: row.keyHash,
    scope: (row.scope === 'read' ? 'read' : 'read_write') as ApiKeyScope,
    injectKnowledge: Boolean(row.injectKnowledge),
    allowTools: Boolean(row.allowTools),
    enforceLilyCharacter: Boolean(row.enforceLilyCharacter),
    status: (row.status === 'revoked' ? 'revoked' : 'active') as ApiKeyStatus,
    requestCount: Math.max(0, Number(row.requestCount) || 0),
    promptTokens: Math.max(0, Number(row.promptTokens) || 0),
    completionTokens: Math.max(0, Number(row.completionTokens) || 0),
    lastUsedAt: row.lastUsedAt ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));
}

export async function upsertApiKeyToNeon(
  db: LilyNeonDb,
  record: PlatformApiKeyRecord,
): Promise<void> {
  await db
    .insert(platformApiKeys)
    .values({
      id: record.id,
      name: record.name,
      prefix: record.prefix,
      keyHash: record.keyHash,
      scope: record.scope,
      injectKnowledge: record.injectKnowledge,
      allowTools: record.allowTools,
      enforceLilyCharacter: record.enforceLilyCharacter,
      status: record.status,
      requestCount: record.requestCount,
      promptTokens: record.promptTokens,
      completionTokens: record.completionTokens,
      lastUsedAt: record.lastUsedAt,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    })
    .onConflictDoUpdate({
      target: platformApiKeys.id,
      set: {
        name: record.name,
        scope: record.scope,
        injectKnowledge: record.injectKnowledge,
        allowTools: record.allowTools,
        enforceLilyCharacter: record.enforceLilyCharacter,
        status: record.status,
        updatedAt: record.updatedAt,
      },
    });
}

export async function incrementApiKeyUsageInNeon(
  db: LilyNeonDb,
  id: string,
  promptTokens: number,
  completionTokens: number,
  lastUsedAt: string,
): Promise<void> {
  const safePrompt = Math.max(0, Math.floor(promptTokens));
  const safeCompletion = Math.max(0, Math.floor(completionTokens));
  await db
    .update(platformApiKeys)
    .set({
      requestCount: drizzleSql`${platformApiKeys.requestCount} + 1`,
      promptTokens: drizzleSql`${platformApiKeys.promptTokens} + ${safePrompt}`,
      completionTokens: drizzleSql`${platformApiKeys.completionTokens} + ${safeCompletion}`,
      lastUsedAt,
      updatedAt: lastUsedAt,
    })
    .where(eq(platformApiKeys.id, id));
}

export async function deleteApiKeyFromNeon(
  db: LilyNeonDb,
  id: string,
): Promise<void> {
  await db.delete(platformApiKeys).where(eq(platformApiKeys.id, id));
}
