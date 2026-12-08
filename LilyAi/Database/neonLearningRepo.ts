import {count, desc, eq} from 'drizzle-orm';
import type {ConversationEvaluation} from '../Conversation/types.ts';
import type {
  ConversationEvalRecord,
  FeedbackEntry,
  FeedbackSignal,
} from '../Learning/learningStore.ts';
import type {LilyNeonDb} from './neonClient.ts';
import {
  conversationEvaluations,
  feedbackEntries,
  learningPreferences,
} from './schema.ts';

export async function upsertPreferenceToNeon(
  db: LilyNeonDb,
  key: string,
  value: string,
): Promise<void> {
  const updatedAt = new Date().toISOString();
  await db
    .insert(learningPreferences)
    .values({key, value, updatedAt})
    .onConflictDoUpdate({
      target: learningPreferences.key,
      set: {value, updatedAt},
    });
}

export async function deletePreferenceFromNeon(
  db: LilyNeonDb,
  key: string,
): Promise<void> {
  await db.delete(learningPreferences).where(eq(learningPreferences.key, key));
}

export async function insertFeedbackToNeon(
  db: LilyNeonDb,
  entry: FeedbackEntry,
): Promise<void> {
  await db
    .insert(feedbackEntries)
    .values(entry)
    .onConflictDoNothing({target: feedbackEntries.id});
}

export async function insertEvaluationToNeon(
  db: LilyNeonDb,
  record: ConversationEvalRecord,
): Promise<void> {
  await db
    .insert(conversationEvaluations)
    .values({
      id: record.id,
      conversationId: record.conversationId,
      profileId: record.profileId,
      providerId: record.providerId,
      topic: record.topic,
      style: record.style,
      evaluation: record.evaluation as unknown as Record<string, unknown>,
      timestamp: record.timestamp,
    })
    .onConflictDoNothing({target: conversationEvaluations.id});
}

export async function queryEvaluationsFromNeon(
  db: LilyNeonDb,
  limit = 50,
  offset = 0,
): Promise<{evaluations: ConversationEvalRecord[]; total: number}> {
  const [totalRow] = await db
    .select({total: count()})
    .from(conversationEvaluations);
  const rows = await db
    .select()
    .from(conversationEvaluations)
    .orderBy(desc(conversationEvaluations.timestamp))
    .limit(limit)
    .offset(offset);

  return {
    total: Number(totalRow?.total ?? 0),
    evaluations: rows.map((r) => ({
      id: r.id,
      conversationId: r.conversationId,
      profileId: r.profileId,
      providerId: r.providerId,
      topic: r.topic,
      style: r.style,
      evaluation: r.evaluation as unknown as ConversationEvaluation,
      timestamp: r.timestamp,
    })),
  };
}

export async function loadLearningFromNeon(db: LilyNeonDb) {
  const [prefRows, feedbackRows, evalRes] = await Promise.all([
    db.select().from(learningPreferences),
    db.select().from(feedbackEntries).orderBy(desc(feedbackEntries.timestamp)).limit(200),
    queryEvaluationsFromNeon(db, 100, 0),
  ]);

  return {
    preferences: Object.fromEntries(prefRows.map((p) => [p.key, p.value])),
    feedback: feedbackRows.reverse().map((f): FeedbackEntry => ({
      id: f.id,
      signal: f.signal as FeedbackSignal,
      note: f.note,
      profileId: f.profileId,
      topic: f.topic,
      senderId: f.senderId,
      timestamp: f.timestamp,
    })),
    evaluations: evalRes.evaluations.reverse(),
    totalEvaluations: evalRes.total,
  };
}
