import {count, desc, eq, sql as drizzleSql} from 'drizzle-orm';
import type {MemoryFact, MemoryTurn} from '../Memory/memoryStore.ts';
import type {ChannelName} from '../types.ts';
import {embedText} from './embeddingService.ts';
import type {LilyNeonDb} from './neonClient.ts';
import {memoryFacts, memoryTurns} from './schema.ts';

export interface HybridSearchHit {
  source: 'knowledge' | 'memory_fact';
  id: string;
  title: string;
  snippet: string;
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
  const turnRows = await db
    .select()
    .from(memoryTurns)
    .orderBy(desc(memoryTurns.id))
    .limit(recentLimit);

  const factRows = await db
    .select({
      key: memoryFacts.key,
      value: memoryFacts.value,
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
    facts: factRows,
    totalTurns: Number(totalRow?.total ?? 0),
  };
}

export async function insertMemoryTurnToNeon(
  db: LilyNeonDb,
  turn: MemoryTurn,
): Promise<void> {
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

export async function upsertMemoryFactToNeon(
  db: LilyNeonDb,
  fact: MemoryFact,
): Promise<void> {
  const embedding = await embedText(`${fact.key}: ${fact.value}`);
  await db
    .insert(memoryFacts)
    .values({
      key: fact.key,
      value: fact.value,
      embedding: embedding ?? null,
      updatedAt: fact.updatedAt,
    })
    .onConflictDoUpdate({
      target: memoryFacts.key,
      set: {
        value: fact.value,
        embedding: embedding ?? null,
        updatedAt: fact.updatedAt,
      },
    });
}

export async function deleteMemoryFactFromNeon(
  db: LilyNeonDb,
  key: string,
): Promise<void> {
  await db.delete(memoryFacts).where(eq(memoryFacts.key, key));
}

export async function deleteConversationTurnsFromNeon(
  db: LilyNeonDb,
  conversationId: string,
): Promise<void> {
  await db
    .delete(memoryTurns)
    .where(eq(memoryTurns.conversationId, conversationId));
}

export async function queryTurnsFromNeon(
  db: LilyNeonDb,
  params: {conversationId?: string; limit: number; offset: number},
): Promise<{turns: MemoryTurn[]; total: number}> {
  const whereClause = params.conversationId
    ? eq(memoryTurns.conversationId, params.conversationId)
    : undefined;

  const [totalRow] = whereClause
    ? await db.select({total: count()}).from(memoryTurns).where(whereClause)
    : await db.select({total: count()}).from(memoryTurns);

  const rows = whereClause
    ? await db
        .select()
        .from(memoryTurns)
        .where(whereClause)
        .orderBy(desc(memoryTurns.id))
        .limit(params.limit)
        .offset(params.offset)
    : await db
        .select()
        .from(memoryTurns)
        .orderBy(desc(memoryTurns.id))
        .limit(params.limit)
        .offset(params.offset);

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

export async function searchMemoryFactsHybrid(
  db: LilyNeonDb,
  query: string,
  limit: number,
  pgvectorEnabled: boolean,
): Promise<HybridSearchHit[]> {
  const clean = query.trim();
  if (!clean) {
    return [];
  }
  const queryVec = pgvectorEnabled ? await embedText(clean) : null;
  const vecLit = queryVec ? `[${queryVec.join(',')}]` : null;

  const semanticExpr = vecLit
    ? drizzleSql<number>`CASE WHEN ${memoryFacts.embedding} IS NOT NULL THEN GREATEST(0, 1 - (${memoryFacts.embedding} <=> ${vecLit}::vector)) ELSE 0 END`
    : drizzleSql<number>`0`;

  const keywordExpr = drizzleSql<number>`ts_rank(to_tsvector('english', ${memoryFacts.key} || ' ' || ${memoryFacts.value}), plainto_tsquery('english', ${clean}))`;

  const rows = await db
    .select({
      key: memoryFacts.key,
      value: memoryFacts.value,
      updatedAt: memoryFacts.updatedAt,
      semanticScore: semanticExpr,
      keywordScore: keywordExpr,
    })
    .from(memoryFacts)
    .orderBy(drizzleSql`(${semanticExpr} * 0.65 + ${keywordExpr} * 0.35) DESC`)
    .limit(limit);

  return rows
    .map((r) => {
      const semantic = Number(r.semanticScore ?? 0);
      const keyword = Number(r.keywordScore ?? 0);
      return {
        source: 'memory_fact' as const,
        id: r.key,
        title: r.key,
        snippet: r.value,
        semanticScore: Number(semantic.toFixed(4)),
        keywordScore: Number(keyword.toFixed(4)),
        combinedScore: Number((semantic * 0.65 + keyword * 0.35).toFixed(4)),
        updatedAt: r.updatedAt,
      };
    })
    .filter((hit) => hit.combinedScore > 0 || hit.snippet.toLowerCase().includes(clean.toLowerCase()));
}
