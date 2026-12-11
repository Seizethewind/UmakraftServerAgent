import type {ChannelName} from '../types.ts';

export type MemoryCategory =
  | 'telegram'
  | 'discord'
  | 'coding_agent'
  | 'webchat'
  | 'project';

export type MemoryVisibility = 'shared' | 'operator' | 'personal';

export const MEMORY_CATEGORIES: ReadonlyArray<MemoryCategory> = [
  'telegram',
  'discord',
  'coding_agent',
  'webchat',
  'project',
];

export interface BlueprintProposal {
  summary?: string;
  stack?: string;
  architecture?: string;
  conventions?: string;
  keyPaths?: string;
  reason: string;
  sourceTaskId?: string;
  proposedAt: string;
}

export interface ProjectBlueprint {
  projectId: string;
  title: string;
  summary: string;
  stack: string;
  architecture: string;
  conventions: string;
  keyPaths: string;
  pendingProposal: BlueprintProposal | null;
  version: number;
  updatedAt: string;
}

export interface ProjectBlueprintPatch {
  title?: string;
  summary?: string;
  stack?: string;
  architecture?: string;
  conventions?: string;
  keyPaths?: string;
}

export interface ProjectMemoryEntry {
  id: string;
  projectId: string;
  category: MemoryCategory;
  taskId?: string;
  title: string;
  summary: string;
  decisions: string[];
  verifiedOutcome?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectBlueprintStoreHooks {
  onUpsertBlueprint?: (blueprint: ProjectBlueprint) => void;
  onDeleteBlueprint?: (projectId: string) => void;
  onUpsertEntry?: (entry: ProjectMemoryEntry) => void;
  onDeleteEntry?: (id: string) => void;
}

export interface ProjectBlueprintStoreOptions {
  persistDir?: string;
  maxEntries?: number;
  hooks?: ProjectBlueprintStoreHooks;
}

export interface ProjectBlueprintStore {
  hydrate: (data: {blueprints: ProjectBlueprint[]; entries: ProjectMemoryEntry[]}) => void;
  listBlueprints: () => ProjectBlueprint[];
  getBlueprint: (projectId: string) => ProjectBlueprint | undefined;
  upsertBlueprint: (projectId: string, patch: ProjectBlueprintPatch) => ProjectBlueprint;
  proposeBlueprintUpdate: (projectId: string, proposal: Omit<BlueprintProposal, 'proposedAt'>) => ProjectBlueprint;
  resolveBlueprintProposal: (projectId: string, action: 'approve' | 'dismiss') => ProjectBlueprint | undefined;
  deleteBlueprint: (projectId: string) => boolean;
  addMemoryEntry: (input: {
    projectId: string; category?: MemoryCategory; taskId?: string;
    title: string; summary: string; decisions?: string[]; verifiedOutcome?: string;
  }) => ProjectMemoryEntry;
  listMemoryEntries: (filter?: {projectId?: string; category?: MemoryCategory; limit?: number}) => ProjectMemoryEntry[];
  searchMemoryEntries: (params: {query: string; projectId?: string; category?: MemoryCategory; limit?: number}) => ProjectMemoryEntry[];
  deleteMemoryEntry: (id: string) => boolean;
  getStats: () => {totalBlueprints: number; totalProjectEntries: number; pendingProposals: number};
}

const VALID_CATEGORY_SET = new Set<string>(MEMORY_CATEGORIES);

export function normalizeMemoryCategory(
  raw: unknown,
  fallbackChannel?: ChannelName | 'gateway',
): MemoryCategory {
  if (typeof raw === 'string') {
    const clean = raw.trim().toLowerCase();
    if (VALID_CATEGORY_SET.has(clean)) return clean as MemoryCategory;
    if (clean === 'http') return 'webchat';
    if (clean === 'gateway') return 'coding_agent';
  }
  if (fallbackChannel === 'telegram') return 'telegram';
  if (fallbackChannel === 'discord') return 'discord';
  if (fallbackChannel === 'gateway') return 'coding_agent';
  if (fallbackChannel === 'http') return 'webchat';
  return 'project';
}

export function normalizeProjectId(raw: unknown, fallback = 'default'): string {
  if (typeof raw !== 'string') return fallback;
  const clean = raw.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return clean || fallback;
}

export function defaultCategoriesForChannel(channel: ChannelName): MemoryCategory[] {
  if (channel === 'telegram') return ['telegram', 'project'];
  if (channel === 'discord') return ['discord', 'project'];
  return ['webchat', 'project'];
}

export function scrubMemorySecrets(text: string): string {
  return text
    .replace(/\b(Bearer\s+)[A-Za-z0-9._-]{12,}/gi, '$1[REDACTED]')
    .replace(/\b(lily[-_][A-Za-z0-9]{10,}|ls_[A-Za-z0-9]{10,}|sk-[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9]{12,})\b/g, '[REDACTED_TOKEN]')
    .replace(/(postgres(?:ql)?:\/\/[^\s"'`]+)/gi, '[REDACTED_DB_URL]')
    .replace(/((?:api[_-]?key|token|secret|password)\s*[:=]\s*)([^\s,;'"`]{8,})/gi, '$1[REDACTED]');
}
