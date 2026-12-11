import {eq} from 'drizzle-orm';
import type {RollingMemorySummary} from '../Memory/rollingSummary.ts';
import type {MemoryCategory} from '../Memory/memoryTypes.ts';
import type {LilyNeonDb} from './neonClient.ts';
import {memorySummaries} from './schema.ts';

export const SUMMARY_DDL_STATEMENTS: ReadonlyArray<string> = [
  `CREATE TABLE IF NOT EXISTS memory_summaries (
    summary_key TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    category TEXT,
    project_id TEXT,
    summary_text TEXT NOT NULL,
    summarized_turn_count INTEGER NOT NULL,
    last_turn_timestamp TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_memory_summaries_conv
    ON memory_summaries (conversation_id, sender_id)`,
];

export async function loadSummariesFromNeon(
  db: LilyNeonDb,
): Promise<RollingMemorySummary[]> {
  const rows = await db.select().from(memorySummaries);
  return rows.map((row) => ({
    summaryKey: row.summaryKey,
    conversationId: row.conversationId,
    senderId: row.senderId,
    category: (row.category as MemoryCategory | null) ?? undefined,
    projectId: row.projectId ?? undefined,
    summaryText: row.summaryText,
    summarizedTurnCount: row.summarizedTurnCount,
    lastTurnTimestamp: row.lastTurnTimestamp,
    updatedAt: row.updatedAt,
  }));
}

export async function upsertSummaryToNeon(
  db: LilyNeonDb,
  summary: RollingMemorySummary,
): Promise<void> {
  await db
    .insert(memorySummaries)
    .values({
      summaryKey: summary.summaryKey,
      conversationId: summary.conversationId,
      senderId: summary.senderId,
      category: summary.category ?? null,
      projectId: summary.projectId ?? null,
      summaryText: summary.summaryText,
      summarizedTurnCount: summary.summarizedTurnCount,
      lastTurnTimestamp: summary.lastTurnTimestamp,
      updatedAt: summary.updatedAt,
    })
    .onConflictDoUpdate({
      target: memorySummaries.summaryKey,
      set: {
        category: summary.category ?? null,
        projectId: summary.projectId ?? null,
        summaryText: summary.summaryText,
        summarizedTurnCount: summary.summarizedTurnCount,
        lastTurnTimestamp: summary.lastTurnTimestamp,
        updatedAt: summary.updatedAt,
      },
    });
}

export async function deleteSummaryFromNeon(
  db: LilyNeonDb,
  summaryKey: string,
): Promise<void> {
  await db
    .delete(memorySummaries)
    .where(eq(memorySummaries.summaryKey, summaryKey));
}

export async function deleteConversationSummariesFromNeon(
  db: LilyNeonDb,
  conversationId: string,
): Promise<void> {
  await db
    .delete(memorySummaries)
    .where(eq(memorySummaries.conversationId, conversationId));
}
