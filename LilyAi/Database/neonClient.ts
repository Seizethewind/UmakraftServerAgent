import {neon, type NeonQueryFunction} from '@neondatabase/serverless';
import {drizzle, type NeonHttpDatabase} from 'drizzle-orm/neon-http';
import {AGENT_PROFILE_DDL_STATEMENTS} from './neonAgentProfileRepo.ts';
import {API_KEYS_DDL_STATEMENTS} from './neonApiKeysRepo.ts';
import {buildProjectMemoryDdl} from './neonProjectMemoryRepo.ts';
import {ROSTER_DDL_STATEMENTS} from './neonRosterRepo.ts';
import {SUMMARY_DDL_STATEMENTS} from './neonSummaryRepo.ts';
import {UNVERIFIED_DOCS_DDL_STATEMENTS} from './neonUnverifiedDocsRepo.ts';
import * as schema from './schema.ts';

export type LilyNeonDb = NeonHttpDatabase<typeof schema>;

export interface NeonConnectionBundle {
  db: LilyNeonDb;
  sql: NeonQueryFunction<false, false>;
  pgvectorEnabled: boolean;
}

const CORE_DDL_STATEMENTS: ReadonlyArray<string> = [
  `CREATE TABLE IF NOT EXISTS memory_turns (
    id SERIAL PRIMARY KEY,
    channel TEXT NOT NULL,
    conversation_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    sender_name TEXT,
    user_text TEXT NOT NULL,
    reply_text TEXT NOT NULL,
    topic TEXT NOT NULL,
    timestamp TEXT NOT NULL
  )`,
  `ALTER TABLE memory_turns ADD COLUMN IF NOT EXISTS sender_name TEXT`,
  `CREATE INDEX IF NOT EXISTS idx_memory_turns_conv_id ON memory_turns (conversation_id, id DESC)`,
  `CREATE TABLE IF NOT EXISTS dialogue_states (
    conversation_id TEXT PRIMARY KEY,
    active_topic TEXT,
    topic_history JSONB NOT NULL,
    previous_intent TEXT,
    phase TEXT NOT NULL,
    speech_act TEXT NOT NULL,
    emotion TEXT NOT NULL,
    active_style TEXT NOT NULL,
    turn_count INTEGER NOT NULL,
    last_follow_up_question TEXT,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS learning_preferences (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS feedback_entries (
    id TEXT PRIMARY KEY,
    signal TEXT NOT NULL,
    note TEXT NOT NULL,
    profile_id TEXT NOT NULL,
    topic TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    timestamp TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS conversation_evaluations (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    profile_id TEXT NOT NULL,
    provider_id TEXT NOT NULL,
    topic TEXT NOT NULL,
    style TEXT NOT NULL,
    evaluation JSONB NOT NULL,
    timestamp TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_conv_evals_ts ON conversation_evaluations (timestamp DESC)`,
  `CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    status TEXT NOT NULL,
    channel TEXT NOT NULL,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS personality_profiles (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    role_title TEXT NOT NULL,
    tone TEXT NOT NULL,
    greeting TEXT NOT NULL,
    sign_off TEXT NOT NULL,
    traits JSONB NOT NULL,
    behavior_rules JSONB NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS system_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS mcp_servers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    transport TEXT NOT NULL,
    endpoint TEXT NOT NULL,
    encrypted_auth TEXT NOT NULL,
    default_headers JSONB,
    timeout_ms INTEGER,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS model_usage_logs (
    id TEXT PRIMARY KEY,
    channel TEXT NOT NULL,
    provider_id TEXT NOT NULL,
    model_name TEXT NOT NULL,
    prompt_tokens INTEGER NOT NULL,
    completion_tokens INTEGER NOT NULL,
    latency_ms INTEGER NOT NULL,
    timestamp TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_model_usage_ts ON model_usage_logs (timestamp DESC)`,
  `CREATE TABLE IF NOT EXISTS inbound_dedupe (
    dedupe_key TEXT PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
];

async function bootstrapTables(
  sql: NeonQueryFunction<false, false>,
): Promise<boolean> {
  let pgvectorEnabled = false;
  try {
    await sql.query('CREATE EXTENSION IF NOT EXISTS vector');
    pgvectorEnabled = true;
  } catch {
    pgvectorEnabled = false;
  }

  const vectorCol = pgvectorEnabled ? 'VECTOR(1536)' : 'TEXT';
  await sql.query(`CREATE TABLE IF NOT EXISTS memory_facts (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    embedding ${vectorCol},
    updated_at TEXT NOT NULL
  )`);
  await sql.query(`CREATE TABLE IF NOT EXISTS knowledge_entries (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    tags JSONB NOT NULL,
    source TEXT NOT NULL,
    embedding ${vectorCol},
    updated_at TEXT NOT NULL
  )`);

  for (const stmt of [
    ...CORE_DDL_STATEMENTS,
    ...ROSTER_DDL_STATEMENTS,
    ...SUMMARY_DDL_STATEMENTS,
    ...UNVERIFIED_DOCS_DDL_STATEMENTS,
    ...API_KEYS_DDL_STATEMENTS,
    ...AGENT_PROFILE_DDL_STATEMENTS,
    ...buildProjectMemoryDdl(pgvectorEnabled),
  ]) {
    await sql.query(stmt);
  }

  await sql.query(
    `CREATE INDEX IF NOT EXISTS idx_knowledge_fts ON knowledge_entries USING GIN (to_tsvector('english', title || ' ' || content))`,
  );
  await sql.query(
    `CREATE INDEX IF NOT EXISTS idx_memory_facts_fts ON memory_facts USING GIN (to_tsvector('english', key || ' ' || value))`,
  );

  if (pgvectorEnabled) {
    await sql.query(
      `CREATE INDEX IF NOT EXISTS idx_knowledge_vec ON knowledge_entries USING hnsw (embedding vector_cosine_ops)`,
    );
    await sql.query(
      `CREATE INDEX IF NOT EXISTS idx_memory_facts_vec ON memory_facts USING hnsw (embedding vector_cosine_ops)`,
    );
  }

  return pgvectorEnabled;
}

export async function connectNeonDatabase(
  databaseUrl = process.env.DATABASE_URL?.trim(),
): Promise<NeonConnectionBundle | null> {
  if (!databaseUrl) {
    return null;
  }
  const sql = neon(databaseUrl);
  const pgvectorEnabled = await bootstrapTables(sql);
  const db = drizzle({client: sql, schema});
  return {db, sql, pgvectorEnabled};
}
