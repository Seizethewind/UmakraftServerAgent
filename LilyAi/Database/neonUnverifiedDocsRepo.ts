import {desc, eq} from 'drizzle-orm';
import type {
  DocSourceType,
  UnverifiedDoc,
  UnverifiedDocStatus,
} from '../Docs/types.ts';
import type {LilyNeonDb} from './neonClient.ts';
import {unverifiedDocs} from './schema.ts';

export const UNVERIFIED_DOCS_DDL_STATEMENTS: ReadonlyArray<string> = [
  `CREATE TABLE IF NOT EXISTS unverified_docs (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    original_filename TEXT NOT NULL,
    source_type TEXT NOT NULL,
    page_count INTEGER,
    raw_text TEXT NOT NULL,
    rewritten_text TEXT NOT NULL,
    tags JSONB NOT NULL,
    status TEXT NOT NULL,
    error_message TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_unverified_docs_updated ON unverified_docs (updated_at DESC)`,
];

export async function loadUnverifiedDocsFromNeon(
  db: LilyNeonDb,
): Promise<UnverifiedDoc[]> {
  const rows = await db
    .select()
    .from(unverifiedDocs)
    .orderBy(desc(unverifiedDocs.updatedAt));

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    originalFilename: row.originalFilename,
    sourceType: (row.sourceType as DocSourceType) || 'txt',
    pageCount: row.pageCount ?? null,
    rawText: row.rawText,
    rewrittenText: row.rewrittenText,
    tags: Array.isArray(row.tags) ? row.tags : [],
    status: (row.status as UnverifiedDocStatus) || 'pending',
    errorMessage: row.errorMessage ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));
}

export async function upsertUnverifiedDocToNeon(
  db: LilyNeonDb,
  doc: UnverifiedDoc,
): Promise<void> {
  await db
    .insert(unverifiedDocs)
    .values({
      id: doc.id,
      title: doc.title,
      originalFilename: doc.originalFilename,
      sourceType: doc.sourceType,
      pageCount: doc.pageCount,
      rawText: doc.rawText,
      rewrittenText: doc.rewrittenText,
      tags: doc.tags,
      status: doc.status,
      errorMessage: doc.errorMessage,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    })
    .onConflictDoUpdate({
      target: unverifiedDocs.id,
      set: {
        title: doc.title,
        originalFilename: doc.originalFilename,
        sourceType: doc.sourceType,
        pageCount: doc.pageCount,
        rawText: doc.rawText,
        rewrittenText: doc.rewrittenText,
        tags: doc.tags,
        status: doc.status,
        errorMessage: doc.errorMessage,
        updatedAt: doc.updatedAt,
      },
    });
}

export async function deleteUnverifiedDocFromNeon(
  db: LilyNeonDb,
  id: string,
): Promise<void> {
  await db.delete(unverifiedDocs).where(eq(unverifiedDocs.id, id));
}
