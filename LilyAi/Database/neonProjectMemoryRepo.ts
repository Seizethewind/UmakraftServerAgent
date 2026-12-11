import {and, desc, eq, inArray, sql as drizzleSql} from 'drizzle-orm';
import type {MemoryCategory, ProjectBlueprint, ProjectMemoryEntry} from '../Memory/memoryTypes.ts';
import {embedText} from './embeddingService.ts';
import type {LilyNeonDb} from './neonClient.ts';
import type {HybridSearchHit} from './neonMemoryRepo.ts';
import {projectBlueprints, projectMemoryEntries} from './projectSchema.ts';

export function buildProjectMemoryDdl(pgvectorEnabled: boolean): string[] {
  const vecCol = pgvectorEnabled ? 'VECTOR(1536)' : 'TEXT';
  const base = [
    `ALTER TABLE memory_facts ADD COLUMN IF NOT EXISTS category TEXT`,
    `ALTER TABLE memory_facts ADD COLUMN IF NOT EXISTS project_id TEXT`,
    `ALTER TABLE memory_facts ADD COLUMN IF NOT EXISTS sender_id TEXT`,
    `ALTER TABLE memory_facts ADD COLUMN IF NOT EXISTS visibility TEXT`,
    `ALTER TABLE memory_summaries ADD COLUMN IF NOT EXISTS category TEXT`,
    `ALTER TABLE memory_summaries ADD COLUMN IF NOT EXISTS project_id TEXT`,
    `CREATE TABLE IF NOT EXISTS project_blueprints (
      project_id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      stack TEXT NOT NULL,
      architecture TEXT NOT NULL,
      conventions TEXT NOT NULL,
      key_paths TEXT NOT NULL,
      pending_proposal JSONB,
      version INTEGER NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS project_memory_entries (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      category TEXT NOT NULL,
      task_id TEXT,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      decisions JSONB NOT NULL,
      verified_outcome TEXT,
      embedding ${vecCol},
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_project_mem_pid ON project_memory_entries (project_id, updated_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_project_mem_fts ON project_memory_entries USING GIN (to_tsvector('english', title || ' ' || summary))`,
  ];
  if (pgvectorEnabled) {
    base.push(`CREATE INDEX IF NOT EXISTS idx_project_mem_vec ON project_memory_entries USING hnsw (embedding vector_cosine_ops)`);
  }
  return base;
}

export async function loadProjectStateFromNeon(
  db: LilyNeonDb,
): Promise<{blueprints: ProjectBlueprint[]; entries: ProjectMemoryEntry[]}> {
  const [bps, entries] = await Promise.all([
    db.select().from(projectBlueprints),
    db
      .select({
        id: projectMemoryEntries.id, projectId: projectMemoryEntries.projectId,
        category: projectMemoryEntries.category, taskId: projectMemoryEntries.taskId,
        title: projectMemoryEntries.title, summary: projectMemoryEntries.summary,
        decisions: projectMemoryEntries.decisions, verifiedOutcome: projectMemoryEntries.verifiedOutcome,
        createdAt: projectMemoryEntries.createdAt, updatedAt: projectMemoryEntries.updatedAt,
      })
      .from(projectMemoryEntries)
      .orderBy(desc(projectMemoryEntries.updatedAt))
      .limit(400),
  ]);
  return {
    blueprints: bps.map((b) => ({
      projectId: b.projectId, title: b.title, summary: b.summary, stack: b.stack,
      architecture: b.architecture, conventions: b.conventions, keyPaths: b.keyPaths,
      pendingProposal: b.pendingProposal ?? null, version: b.version, updatedAt: b.updatedAt,
    })),
    entries: entries.map((e) => ({
      id: e.id, projectId: e.projectId, category: e.category as MemoryCategory,
      taskId: e.taskId ?? undefined, title: e.title, summary: e.summary,
      decisions: Array.isArray(e.decisions) ? e.decisions : [],
      verifiedOutcome: e.verifiedOutcome ?? undefined, createdAt: e.createdAt, updatedAt: e.updatedAt,
    })),
  };
}

export async function upsertBlueprintToNeon(db: LilyNeonDb, bp: ProjectBlueprint): Promise<void> {
  await db
    .insert(projectBlueprints)
    .values({
      projectId: bp.projectId, title: bp.title, summary: bp.summary, stack: bp.stack,
      architecture: bp.architecture, conventions: bp.conventions, keyPaths: bp.keyPaths,
      pendingProposal: bp.pendingProposal ?? null, version: bp.version, updatedAt: bp.updatedAt,
    })
    .onConflictDoUpdate({
      target: projectBlueprints.projectId,
      set: {
        title: bp.title, summary: bp.summary, stack: bp.stack, architecture: bp.architecture,
        conventions: bp.conventions, keyPaths: bp.keyPaths, pendingProposal: bp.pendingProposal ?? null,
        version: bp.version, updatedAt: bp.updatedAt,
      },
    });
}

export async function deleteBlueprintFromNeon(db: LilyNeonDb, projectId: string): Promise<void> {
  await db.delete(projectBlueprints).where(eq(projectBlueprints.projectId, projectId));
}

export async function upsertProjectMemoryToNeon(db: LilyNeonDb, entry: ProjectMemoryEntry): Promise<void> {
  const emb = await embedText(`${entry.title}\n${entry.summary}\n${entry.decisions.join('; ')}`);
  await db
    .insert(projectMemoryEntries)
    .values({
      id: entry.id, projectId: entry.projectId, category: entry.category, taskId: entry.taskId ?? null,
      title: entry.title, summary: entry.summary, decisions: entry.decisions,
      verifiedOutcome: entry.verifiedOutcome ?? null, embedding: emb ?? null,
      createdAt: entry.createdAt, updatedAt: entry.updatedAt,
    })
    .onConflictDoUpdate({
      target: projectMemoryEntries.id,
      set: {
        title: entry.title, summary: entry.summary, decisions: entry.decisions,
        verifiedOutcome: entry.verifiedOutcome ?? null, embedding: emb ?? null, updatedAt: entry.updatedAt,
      },
    });
}

export async function deleteProjectMemoryFromNeon(db: LilyNeonDb, id: string): Promise<void> {
  await db.delete(projectMemoryEntries).where(eq(projectMemoryEntries.id, id));
}

export async function searchProjectMemoryHybrid(
  db: LilyNeonDb,
  params: {query: string; projectId?: string; categories?: MemoryCategory[]; limit: number; pgvectorEnabled: boolean},
): Promise<{hits: HybridSearchHit[]; entries: ProjectMemoryEntry[]}> {
  const clean = params.query.trim();
  const conds = [];
  if (params.projectId) conds.push(eq(projectMemoryEntries.projectId, params.projectId));
  if (params.categories?.length) conds.push(inArray(projectMemoryEntries.category, params.categories));
  const whereClause = conds.length > 0 ? and(...conds) : undefined;

  const queryVec = clean && params.pgvectorEnabled ? await embedText(clean) : null;
  const vecLit = queryVec ? `[${queryVec.join(',')}]` : null;
  const semanticExpr = vecLit
    ? drizzleSql<number>`CASE WHEN ${projectMemoryEntries.embedding} IS NOT NULL THEN GREATEST(0, 1 - (${projectMemoryEntries.embedding} <=> ${vecLit}::vector)) ELSE 0 END`
    : drizzleSql<number>`0`;
  const keywordExpr = clean
    ? drizzleSql<number>`ts_rank(to_tsvector('english', ${projectMemoryEntries.title} || ' ' || ${projectMemoryEntries.summary}), plainto_tsquery('english', ${clean}))`
    : drizzleSql<number>`0`;

  const rows = await db
    .select({
      id: projectMemoryEntries.id, projectId: projectMemoryEntries.projectId, category: projectMemoryEntries.category,
      taskId: projectMemoryEntries.taskId, title: projectMemoryEntries.title, summary: projectMemoryEntries.summary,
      decisions: projectMemoryEntries.decisions, verifiedOutcome: projectMemoryEntries.verifiedOutcome,
      createdAt: projectMemoryEntries.createdAt, updatedAt: projectMemoryEntries.updatedAt,
      semanticScore: semanticExpr, keywordScore: keywordExpr,
    })
    .from(projectMemoryEntries)
    .where(whereClause)
    .orderBy(clean ? drizzleSql`(${semanticExpr} * 0.65 + ${keywordExpr} * 0.35) DESC` : desc(projectMemoryEntries.updatedAt))
    .limit(params.limit);

  const lower = clean.toLowerCase();
  const filtered = clean
    ? rows.filter((r) => Number(r.semanticScore ?? 0) + Number(r.keywordScore ?? 0) > 0 || `${r.title} ${r.summary}`.toLowerCase().includes(lower))
    : rows;

  return {
    entries: filtered.map((r) => ({
      id: r.id, projectId: r.projectId, category: r.category as MemoryCategory, taskId: r.taskId ?? undefined,
      title: r.title, summary: r.summary, decisions: Array.isArray(r.decisions) ? r.decisions : [],
      verifiedOutcome: r.verifiedOutcome ?? undefined, createdAt: r.createdAt, updatedAt: r.updatedAt,
    })),
    hits: filtered.map((r) => {
      const sem = Number(r.semanticScore ?? 0);
      const kw = Number(r.keywordScore ?? 0);
      return {
        source: 'project_memory', id: r.id, title: r.title, snippet: r.summary.slice(0, 220),
        category: r.category as MemoryCategory, projectId: r.projectId,
        semanticScore: Number(sem.toFixed(4)), keywordScore: Number(kw.toFixed(4)),
        combinedScore: Number((sem * 0.65 + kw * 0.35).toFixed(4)), updatedAt: r.updatedAt,
      };
    }),
  };
}
