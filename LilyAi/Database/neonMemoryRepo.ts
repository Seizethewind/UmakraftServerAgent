import {count, desc, eq} from 'drizzle-orm';
import type {MemoryFact, MemoryTurn} from '../Memory/memoryStore.ts';
import type {MemoryCategory, MemoryVisibility} from '../Memory/memoryTypes.ts';
import type {ChannelName} from '../types.ts';
import {embedText} from './embeddingService.ts';
import type {LilyNeonDb} from './neonClient.ts';
import {memoryFacts, memoryTurns} from './schema.ts';

export interface HybridSearchHit {
  source: 'knowledge' | 'memory_fact' | 'project_memory';
  id: string;
  title: string;
  snippet: string;
  category?: MemoryCategory;
  projectId?: string;
  semanticScore: number;
  keywordScore: number;
  combinedScore: number;
  updatedAt: string;
}

export async function loadMemoryFromNeon(
  db: LilyNeonDb,
  recentLimit = 250,
): Promise<{turns: MemoryTurn[]; facts: MemoryFact[]; totalTurns: number}> {
  const [totalRow] = await db.select({total: count()}).from(memoryTurns);
  const turnRows = await db.select().from(memoryTurns).orderBy(desc(memoryTurns.id)).limit(recentLimit);
  const factRows = await db
    .select({
      key: memoryFacts.key,
      value: memoryFacts.value,
      category: memoryFacts.category,
      projectId: memoryFacts.projectId,
      senderId: memoryFacts.senderId,
      visibility: memoryFacts.visibility,
      updatedAt: memoryFacts.updatedAt,
    })
    .from(memoryFacts);

  return {
    turns: turnRows.reverse().map((r) => ({
      channel: r.channel as ChannelName,
      conversationId: r.conversationId,
      senderId: r.senderId,
      senderName: r.senderName ?? undefined,
      userText: r.userText,
      replyText: r.replyText,
      topic: r.topic,
      timestamp: r.timestamp,
    })),
    facts: factRows.map((r) => ({
      key: r.key,
      value: r.value,
      category: (r.category as MemoryCategory | null) ?? 'project',
      projectId: r.projectId ?? 'default',
      senderId: r.senderId ?? undefined,
      visibility: (r.visibility as MemoryVisibility | null) ?? 'shared',
      updatedAt: r.updatedAt,
    })),
    totalTurns: Number(totalRow?.total ?? 0),
  };
}

export async function insertMemoryTurnToNeon(db: LilyNeonDb, turn: MemoryTurn): Promise<void> {
  await db.insert(memoryTurns).values({
    channel: turn.channel,
    conversationId: turn.conversationId,
    senderId: turn.senderId,
    senderName: turn.senderName ?? null,
    userText: turn.userText,
    replyText: turn.replyText,
    topic: turn.topic,
    timestamp: turn.timestamp,
  });
}

export async function upsertMemoryFactToNeon(db: LilyNeonDb, fact: MemoryFact): Promise<void> {
  const embedding = await embedText(`${fact.key}: ${fact.value}`);
  await db
    .insert(memoryFacts)
    .values({
      key: fact.key,
      value: fact.value,
      category: fact.category ?? 'project',
      projectId: fact.projectId ?? 'default',
      senderId: fact.senderId ?? null,
      visibility: fact.visibility ?? 'shared',
      embedding: embedding ?? null,
      updatedAt: fact.updatedAt,
    })
    .onConflictDoUpdate({
      target: memoryFacts.key,
      set: {
        value: fact.value,
        category: fact.category ?? 'project',
        projectId: fact.projectId ?? 'default',
        senderId: fact.senderId ?? null,
        visibility: fact.visibility ?? 'shared',
        embedding: embedding ?? null,
        updatedAt: fact.updatedAt,
      },
    });
}

export async function deleteMemoryFactFromNeon(db: LilyNeonDb, key: string): Promise<void> {
  await db.delete(memoryFacts).where(eq(memoryFacts.key, key));
}

export async function deleteConversationTurnsFromNeon(db: LilyNeonDb, conversationId: string): Promise<void> {
  await db.delete(memoryTurns).where(eq(memoryTurns.conversationId, conversationId));
}

export async function queryTurnsFromNeon(
  db: LilyNeonDb,
  params: {conversationId?: string; limit: number; offset: number},
): Promise<{turns: MemoryTurn[]; total: number}> {
  const whereClause = params.conversationId ? eq(memoryTurns.conversationId, params.conversationId) : undefined;
  const [totalRow] = whereClause
    ? await db.select({total: count()}).from(memoryTurns).where(whereClause)
    : await db.select({total: count()}).from(memoryTurns);
  const rows = whereClause
    ? await db.select().from(memoryTurns).where(whereClause).orderBy(desc(memoryTurns.id)).limit(params.limit).offset(params.offset)
    : await db.select().from(memoryTurns).orderBy(desc(memoryTurns.id)).limit(params.limit).offset(params.offset);

  return {
    total: Number(totalRow?.total ?? 0),
    turns: rows.map((r) => ({
      channel: r.channel as ChannelName,
      conversationId: r.conversationId,
      senderId: r.senderId,
      senderName: r.senderName ?? undefined,
      userText: r.userText,
      replyText: r.replyText,
      topic: r.topic,
      timestamp: r.timestamp,
    })),
  };
}
