import {desc} from 'drizzle-orm';
import type {ModelUsageEvent} from '../ModelRouter/index.ts';
import type {LilyNeonDb} from './neonClient.ts';
import {modelUsageLogs} from './schema.ts';

export async function insertModelUsageToNeon(
  db: LilyNeonDb,
  event: ModelUsageEvent,
): Promise<void> {
  await db
    .insert(modelUsageLogs)
    .values({
      id: event.id,
      channel: event.channel,
      providerId: event.providerId,
      modelName: event.modelName,
      promptTokens: event.promptTokens,
      completionTokens: event.completionTokens,
      latencyMs: event.latencyMs,
      timestamp: event.timestamp,
    })
    .onConflictDoNothing();
}

export async function loadModelUsageFromNeon(
  db: LilyNeonDb,
  limit = 5000,
): Promise<ModelUsageEvent[]> {
  const rows = await db
    .select()
    .from(modelUsageLogs)
    .orderBy(desc(modelUsageLogs.timestamp))
    .limit(limit);
  return rows.reverse().map((r) => ({
    id: r.id,
    channel: r.channel,
    providerId: r.providerId,
    modelName: r.modelName,
    promptTokens: r.promptTokens,
    completionTokens: r.completionTokens,
    latencyMs: r.latencyMs,
    timestamp: r.timestamp,
  }));
}
