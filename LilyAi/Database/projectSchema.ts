import {integer, jsonb, pgTable, text, vector} from 'drizzle-orm/pg-core';
import type {BlueprintProposal} from '../Memory/memoryTypes.ts';

export const projectBlueprints = pgTable('project_blueprints', {
  projectId: text('project_id').primaryKey(),
  title: text('title').notNull(),
  summary: text('summary').notNull(),
  stack: text('stack').notNull(),
  architecture: text('architecture').notNull(),
  conventions: text('conventions').notNull(),
  keyPaths: text('key_paths').notNull(),
  pendingProposal: jsonb('pending_proposal').$type<BlueprintProposal | null>(),
  version: integer('version').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const projectMemoryEntries = pgTable('project_memory_entries', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull(),
  category: text('category').notNull(),
  taskId: text('task_id'),
  title: text('title').notNull(),
  summary: text('summary').notNull(),
  decisions: jsonb('decisions').$type<string[]>().notNull(),
  verifiedOutcome: text('verified_outcome'),
  embedding: vector('embedding', {dimensions: 1536}),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});
