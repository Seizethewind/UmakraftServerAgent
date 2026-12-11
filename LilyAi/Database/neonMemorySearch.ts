import {and, eq, inArray, or, sql as drizzleSql} from 'drizzle-orm';
import type {MemoryCategory, MemoryVisibility} from '../Memory/memoryTypes.ts';
import {embedText} from './embeddingService.ts';
import type {LilyNeonDb} from './neonClient.ts';
import type {HybridSearchHit} from './neonMemoryRepo.ts';
import {memoryFacts} from './schema.ts';

export async function searchMemoryFactsHybrid(
  db: LilyNeonDb,
  query: string,
  limit: number,
  pgvectorEnabled: boolean,
  filter?: {categories?: MemoryCategory[]; projectId?: string; allowOperator?: boolean; senderId?: string},
): Promise<HybridSearchHit[]> {
  const clean = query.trim();
  if (!clean) return [];
  const queryVec = pgvectorEnabled ? await embedText(clean) : null;
  const vecLit = queryVec ? `[${queryVec.join(',')}]` : null;

  const semanticExpr = vecLit
    ? drizzleSql<number>`CASE WHEN ${memoryFacts.embedding} IS NOT NULL THEN GREATEST(0, 1 - (${memoryFacts.embedding} <=> ${vecLit}::vector)) ELSE 0 END`
    : drizzleSql<number>`0`;
  const keywordExpr = drizzleSql<number>`ts_rank(to_tsvector('english', ${memoryFacts.key} || ' ' || ${memoryFacts.value}), plainto_tsquery('english', ${clean}))`;

  const conditions = [];
  if (filter?.categories?.length) {
    conditions.push(or(inArray(memoryFacts.category, filter.categories), drizzleSql`${memoryFacts.category} IS NULL`));
  }
  if (filter?.projectId) {
    conditions.push(eq(memoryFacts.projectId, filter.projectId));
  }
  if (filter?.allowOperator === false) {
    conditions.push(drizzleSql`COALESCE(${memoryFacts.visibility}, 'shared') != 'operator' AND COALESCE(${memoryFacts.category}, 'project') != 'coding_agent'`);
  }

  const rows = await db
    .select({
      key: memoryFacts.key,
      value: memoryFacts.value,
      category: memoryFacts.category,
      projectId: memoryFacts.projectId,
      senderId: memoryFacts.senderId,
      visibility: memoryFacts.visibility,
      updatedAt: memoryFacts.updatedAt,
      semanticScore: semanticExpr,
      keywordScore: keywordExpr,
    })
    .from(memoryFacts)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(drizzleSql`(${semanticExpr} * 0.65 + ${keywordExpr} * 0.35) DESC`)
    .limit(limit * 2);

  return rows
    .filter((r) => {
      const vis = (r.visibility as MemoryVisibility | null) ?? 'shared';
      return !(vis === 'personal' && r.senderId && filter?.senderId && r.senderId !== filter.senderId);
    })
    .map((r) => {
      const semantic = Number(r.semanticScore ?? 0);
      const keyword = Number(r.keywordScore ?? 0);
      return {
        source: 'memory_fact' as const,
        id: r.key,
        title: r.key,
        snippet: r.value,
        category: (r.category as MemoryCategory | null) ?? 'project',
        projectId: r.projectId ?? 'default',
        semanticScore: Number(semantic.toFixed(4)),
        keywordScore: Number(keyword.toFixed(4)),
        combinedScore: Number((semantic * 0.65 + keyword * 0.35).toFixed(4)),
        updatedAt: r.updatedAt,
      };
    })
    .filter((hit) => hit.combinedScore > 0 || hit.snippet.toLowerCase().includes(clean.toLowerCase()))
    .slice(0, limit);
}
