import {eq, sql as drizzleSql} from 'drizzle-orm';
import type {KnowledgeEntry} from '../Knowledge/knowledgeStore.ts';
import {embedText} from './embeddingService.ts';
import type {LilyNeonDb} from './neonClient.ts';
import type {HybridSearchHit} from './neonMemoryRepo.ts';
import {knowledgeEntries} from './schema.ts';

export async function loadKnowledgeFromNeon(
  db: LilyNeonDb,
): Promise<KnowledgeEntry[]> {
  const rows = await db
    .select({
      id: knowledgeEntries.id,
      title: knowledgeEntries.title,
      content: knowledgeEntries.content,
      tags: knowledgeEntries.tags,
      source: knowledgeEntries.source,
      updatedAt: knowledgeEntries.updatedAt,
    })
    .from(knowledgeEntries);

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    content: r.content,
    tags: Array.isArray(r.tags) ? r.tags : [],
    source: r.source,
    updatedAt: r.updatedAt,
  }));
}

export async function upsertKnowledgeToNeon(
  db: LilyNeonDb,
  entry: KnowledgeEntry,
): Promise<void> {
  const textToEmbed = `${entry.title}\n${entry.tags.join(', ')}\n${entry.content}`;
  const embedding = await embedText(textToEmbed);

  await db
    .insert(knowledgeEntries)
    .values({
      id: entry.id,
      title: entry.title,
      content: entry.content,
      tags: entry.tags,
      source: entry.source,
      embedding: embedding ?? null,
      updatedAt: entry.updatedAt,
    })
    .onConflictDoUpdate({
      target: knowledgeEntries.id,
      set: {
        title: entry.title,
        content: entry.content,
        tags: entry.tags,
        source: entry.source,
        embedding: embedding ?? null,
        updatedAt: entry.updatedAt,
      },
    });
}

export async function deleteKnowledgeFromNeon(
  db: LilyNeonDb,
  id: string,
): Promise<void> {
  await db.delete(knowledgeEntries).where(eq(knowledgeEntries.id, id));
}

export async function searchKnowledgeHybrid(
  db: LilyNeonDb,
  query: string,
  limit: number,
  pgvectorEnabled: boolean,
): Promise<{hits: HybridSearchHit[]; entries: KnowledgeEntry[]}> {
  const clean = query.trim();
  if (!clean) {
    const recent = await loadKnowledgeFromNeon(db);
    const sliced = recent.slice(-limit).reverse();
    return {
      entries: sliced,
      hits: sliced.map((e) => ({
        source: 'knowledge',
        id: e.id,
        title: e.title,
        snippet: e.content.slice(0, 220),
        semanticScore: 0,
        keywordScore: 0,
        combinedScore: 0,
        updatedAt: e.updatedAt,
      })),
    };
  }

  const queryVec = pgvectorEnabled ? await embedText(clean) : null;
  const vecLit = queryVec ? `[${queryVec.join(',')}]` : null;

  const semanticExpr = vecLit
    ? drizzleSql<number>`CASE WHEN ${knowledgeEntries.embedding} IS NOT NULL THEN GREATEST(0, 1 - (${knowledgeEntries.embedding} <=> ${vecLit}::vector)) ELSE 0 END`
    : drizzleSql<number>`0`;

  const keywordExpr = drizzleSql<number>`ts_rank(to_tsvector('english', ${knowledgeEntries.title} || ' ' || ${knowledgeEntries.content}), plainto_tsquery('english', ${clean}))`;

  const rows = await db
    .select({
      id: knowledgeEntries.id,
      title: knowledgeEntries.title,
      content: knowledgeEntries.content,
      tags: knowledgeEntries.tags,
      source: knowledgeEntries.source,
      updatedAt: knowledgeEntries.updatedAt,
      semanticScore: semanticExpr,
      keywordScore: keywordExpr,
    })
    .from(knowledgeEntries)
    .orderBy(drizzleSql`(${semanticExpr} * 0.65 + ${keywordExpr} * 0.35) DESC`)
    .limit(limit);

  const lower = clean.toLowerCase();
  const filtered = rows.filter((r) => {
    const score = Number(r.semanticScore ?? 0) * 0.65 + Number(r.keywordScore ?? 0) * 0.35;
    return (
      score > 0 ||
      r.title.toLowerCase().includes(lower) ||
      r.content.toLowerCase().includes(lower)
    );
  });

  return {
    entries: filtered.map((r) => ({
      id: r.id,
      title: r.title,
      content: r.content,
      tags: Array.isArray(r.tags) ? r.tags : [],
      source: r.source,
      updatedAt: r.updatedAt,
    })),
    hits: filtered.map((r) => {
      const semantic = Number(r.semanticScore ?? 0);
      const keyword = Number(r.keywordScore ?? 0);
      return {
        source: 'knowledge' as const,
        id: r.id,
        title: r.title,
        snippet: r.content.slice(0, 220),
        semanticScore: Number(semantic.toFixed(4)),
        keywordScore: Number(keyword.toFixed(4)),
        combinedScore: Number((semantic * 0.65 + keyword * 0.35).toFixed(4)),
        updatedAt: r.updatedAt,
      };
    }),
  };
}
