import {createConfinedJsonStore, type ConfinedJsonStore} from './jsonPersistence.ts';
import {
  normalizeMemoryCategory,
  normalizeProjectId,
  scrubMemorySecrets,
  type BlueprintProposal,
  type MemoryCategory,
  type ProjectBlueprint,
  type ProjectBlueprintPatch,
  type ProjectBlueprintStore,
  type ProjectBlueprintStoreHooks,
  type ProjectBlueprintStoreOptions,
  type ProjectMemoryEntry,
} from './memoryTypes.ts';

export type {ProjectBlueprintStore, ProjectBlueprintStoreHooks, ProjectBlueprintStoreOptions};

interface PersistedProjectState {
  blueprints: Record<string, ProjectBlueprint>;
  entries: ProjectMemoryEntry[];
}

function scrubPatch(patch: ProjectBlueprintPatch): ProjectBlueprintPatch {
  const out: ProjectBlueprintPatch = {};
  if (patch.title !== undefined) out.title = scrubMemorySecrets(patch.title).trim();
  if (patch.summary !== undefined) out.summary = scrubMemorySecrets(patch.summary).trim();
  if (patch.stack !== undefined) out.stack = scrubMemorySecrets(patch.stack).trim();
  if (patch.architecture !== undefined) out.architecture = scrubMemorySecrets(patch.architecture).trim();
  if (patch.conventions !== undefined) out.conventions = scrubMemorySecrets(patch.conventions).trim();
  if (patch.keyPaths !== undefined) out.keyPaths = scrubMemorySecrets(patch.keyPaths).trim();
  return out;
}

export function createProjectBlueprintStore(options: ProjectBlueprintStoreOptions = {}): ProjectBlueprintStore {
  const maxEntries = options.maxEntries ?? 400;
  const store: ConfinedJsonStore<PersistedProjectState> | null = options.persistDir
    ? createConfinedJsonStore<PersistedProjectState>(options.persistDir, 'project-memory.json', () => ({blueprints: {}, entries: []}))
    : null;

  const state: PersistedProjectState = store ? store.load() : {blueprints: {}, entries: []};
  if (!state.blueprints) state.blueprints = {};
  if (!Array.isArray(state.entries)) state.entries = [];

  const flush = () => store?.save(state);

  function hydrate(data: {blueprints: ProjectBlueprint[]; entries: ProjectMemoryEntry[]}): void {
    state.blueprints = Object.fromEntries(data.blueprints.map((b) => [b.projectId, {...b}]));
    state.entries = [...data.entries].slice(0, maxEntries);
    flush();
  }

  function listBlueprints(): ProjectBlueprint[] {
    return Object.values(state.blueprints).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  function getBlueprint(projectId: string): ProjectBlueprint | undefined {
    return state.blueprints[normalizeProjectId(projectId)];
  }

  function upsertBlueprint(projectId: string, patch: ProjectBlueprintPatch): ProjectBlueprint {
    const id = normalizeProjectId(projectId);
    const clean = scrubPatch(patch);
    const existing = state.blueprints[id];
    const next: ProjectBlueprint = {
      projectId: id,
      title: clean.title ?? existing?.title ?? id,
      summary: clean.summary ?? existing?.summary ?? '',
      stack: clean.stack ?? existing?.stack ?? '',
      architecture: clean.architecture ?? existing?.architecture ?? '',
      conventions: clean.conventions ?? existing?.conventions ?? '',
      keyPaths: clean.keyPaths ?? existing?.keyPaths ?? '',
      pendingProposal: existing?.pendingProposal ?? null,
      version: (existing?.version ?? 0) + 1,
      updatedAt: new Date().toISOString(),
    };
    state.blueprints[id] = next;
    flush();
    options.hooks?.onUpsertBlueprint?.(next);
    return next;
  }

  function proposeBlueprintUpdate(projectId: string, proposal: Omit<BlueprintProposal, 'proposedAt'>): ProjectBlueprint {
    const id = normalizeProjectId(projectId);
    const existing = state.blueprints[id] ?? {
      projectId: id, title: id, summary: '', stack: '', architecture: '', conventions: '', keyPaths: '',
      pendingProposal: null, version: 1, updatedAt: new Date().toISOString(),
    };
    const cleanOpt = (v?: string) => (v ? scrubMemorySecrets(v).trim() : undefined);
    const next: ProjectBlueprint = {
      ...existing,
      pendingProposal: {
        summary: cleanOpt(proposal.summary), stack: cleanOpt(proposal.stack),
        architecture: cleanOpt(proposal.architecture), conventions: cleanOpt(proposal.conventions),
        keyPaths: cleanOpt(proposal.keyPaths), reason: scrubMemorySecrets(proposal.reason).trim(),
        sourceTaskId: proposal.sourceTaskId, proposedAt: new Date().toISOString(),
      },
      updatedAt: new Date().toISOString(),
    };
    state.blueprints[id] = next;
    flush();
    options.hooks?.onUpsertBlueprint?.(next);
    return next;
  }

  function resolveBlueprintProposal(projectId: string, action: 'approve' | 'dismiss'): ProjectBlueprint | undefined {
    const id = normalizeProjectId(projectId);
    const existing = state.blueprints[id];
    if (!existing || !existing.pendingProposal) return existing;
    const p = existing.pendingProposal;
    const next: ProjectBlueprint = action === 'approve'
      ? {
          ...existing, summary: p.summary || existing.summary, stack: p.stack || existing.stack,
          architecture: p.architecture || existing.architecture, conventions: p.conventions || existing.conventions,
          keyPaths: p.keyPaths || existing.keyPaths, pendingProposal: null, version: existing.version + 1,
          updatedAt: new Date().toISOString(),
        }
      : {...existing, pendingProposal: null, updatedAt: new Date().toISOString()};
    state.blueprints[id] = next;
    flush();
    options.hooks?.onUpsertBlueprint?.(next);
    return next;
  }

  function deleteBlueprint(projectId: string): boolean {
    const id = normalizeProjectId(projectId);
    if (!(id in state.blueprints)) return false;
    delete state.blueprints[id];
    flush();
    options.hooks?.onDeleteBlueprint?.(id);
    return true;
  }

  function addMemoryEntry(input: {
    projectId: string; category?: MemoryCategory; taskId?: string;
    title: string; summary: string; decisions?: string[]; verifiedOutcome?: string;
  }): ProjectMemoryEntry {
    const now = new Date().toISOString();
    const entry: ProjectMemoryEntry = {
      id: `pmem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      projectId: normalizeProjectId(input.projectId), category: normalizeMemoryCategory(input.category ?? 'project'),
      taskId: input.taskId?.trim() || undefined, title: scrubMemorySecrets(input.title).trim().slice(0, 160),
      summary: scrubMemorySecrets(input.summary).trim().slice(0, 1800),
      decisions: (input.decisions ?? []).map((d) => scrubMemorySecrets(d).trim()).filter(Boolean).slice(0, 8),
      verifiedOutcome: input.verifiedOutcome ? scrubMemorySecrets(input.verifiedOutcome).trim().slice(0, 400) : undefined,
      createdAt: now, updatedAt: now,
    };
    state.entries = [entry, ...state.entries].slice(0, maxEntries);
    flush();
    options.hooks?.onUpsertEntry?.(entry);
    return entry;
  }

  function listMemoryEntries(filter: {projectId?: string; category?: MemoryCategory; limit?: number} = {}): ProjectMemoryEntry[] {
    const pid = filter.projectId ? normalizeProjectId(filter.projectId) : undefined;
    return state.entries.filter((e) => (!pid || e.projectId === pid) && (!filter.category || e.category === filter.category)).slice(0, filter.limit ?? 50);
  }

  function searchMemoryEntries(params: {query: string; projectId?: string; category?: MemoryCategory; limit?: number}): ProjectMemoryEntry[] {
    const q = params.query.trim().toLowerCase();
    const scoped = listMemoryEntries({projectId: params.projectId, category: params.category, limit: maxEntries});
    if (!q) return scoped.slice(0, params.limit ?? 10);
    const terms = q.split(/\s+/).filter(Boolean);
    return scoped.filter((e) => {
      const hay = `${e.title} ${e.summary} ${e.decisions.join(' ')} ${e.verifiedOutcome ?? ''}`.toLowerCase();
      return hay.includes(q) || terms.some((t) => hay.includes(t));
    }).slice(0, params.limit ?? 10);
  }

  function deleteMemoryEntry(id: string): boolean {
    const before = state.entries.length;
    state.entries = state.entries.filter((e) => e.id !== id);
    if (state.entries.length === before) return false;
    flush();
    options.hooks?.onDeleteEntry?.(id);
    return true;
  }

  function getStats() {
    const bps = Object.values(state.blueprints);
    return {totalBlueprints: bps.length, totalProjectEntries: state.entries.length, pendingProposals: bps.filter((b) => Boolean(b.pendingProposal)).length};
  }

  return {
    hydrate, listBlueprints, getBlueprint, upsertBlueprint, proposeBlueprintUpdate,
    resolveBlueprintProposal, deleteBlueprint, addMemoryEntry, listMemoryEntries,
    searchMemoryEntries, deleteMemoryEntry, getStats,
  };
}
