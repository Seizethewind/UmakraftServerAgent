import type {MemoryCategory} from '../Memory/memoryTypes.ts';
import {isEmbeddingsAvailable} from './embeddingService.ts';
import {connectNeonDatabase, type NeonConnectionBundle} from './neonClient.ts';
import {loadAllStateFromNeon, queryNeonTableCounts, type PersistenceCounts} from './neonHydration.ts';
import {loadKnowledgeFromNeon, searchKnowledgeHybrid} from './neonKnowledgeRepo.ts';
import {queryEvaluationsFromNeon} from './neonLearningRepo.ts';
import {loadMemoryFromNeon, queryTurnsFromNeon, type HybridSearchHit} from './neonMemoryRepo.ts';
import {searchMemoryFactsHybrid} from './neonMemorySearch.ts';
import {loadProjectStateFromNeon, searchProjectMemoryHybrid} from './neonProjectMemoryRepo.ts';
import {loadRosterFromNeon} from './neonRosterRepo.ts';
import {loadSummariesFromNeon} from './neonSummaryRepo.ts';
import {loadUnverifiedDocsFromNeon} from './neonUnverifiedDocsRepo.ts';
import {isCryptoKeyConfigured} from './secretCipher.ts';

export type PersistenceDriverMode = 'neon' | 'json' | 'memory';
export type {PersistenceCounts};

export interface PersistenceStatusReport {
  mode: PersistenceDriverMode;
  neonConfigured: boolean;
  neonConnected: boolean;
  pgvectorEnabled: boolean;
  embeddingsEnabled: boolean;
  cryptoConfigured: boolean;
  fallbackDirConfigured: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
  counts: PersistenceCounts;
}

export interface LocalSnapshotReaders {
  getCounts: () => PersistenceCounts;
  searchLocal: (query: string, limit: number, filter?: {categories?: MemoryCategory[]; projectId?: string}) => HybridSearchHit[];
  exportLocalSnapshot: () => Record<string, unknown>;
}

export class PersistenceTracker {
  bundle: NeonConnectionBundle | null = null;
  lastSyncAt: string | null = null;
  lastError: string | null = null;
  readonly persistDir?: string;

  constructor(persistDir?: string) {
    this.persistDir = persistDir;
  }

  getMode(): PersistenceDriverMode {
    if (this.bundle) return 'neon';
    if (this.persistDir) return 'json';
    return 'memory';
  }

  async connect(): Promise<NeonConnectionBundle | null> {
    if (!process.env.DATABASE_URL?.trim()) return null;
    try {
      this.bundle = await connectNeonDatabase();
      this.lastSyncAt = new Date().toISOString();
      this.lastError = null;
      return this.bundle;
    } catch (error) {
      this.bundle = null;
      this.lastError = error instanceof Error ? error.message : 'Neon connection failed.';
      return null;
    }
  }

  runAsync(task: () => Promise<void>): void {
    if (!this.bundle) return;
    void task()
      .then(() => {
        this.lastSyncAt = new Date().toISOString();
        this.lastError = null;
      })
      .catch((error) => {
        this.lastError = error instanceof Error ? error.message : 'Neon write failed.';
      });
  }

  async getStatus(local: LocalSnapshotReaders): Promise<PersistenceStatusReport> {
    const neonConfigured = Boolean(process.env.DATABASE_URL?.trim());
    let counts = local.getCounts();
    if (this.bundle) {
      try {
        counts = await queryNeonTableCounts(this.bundle.db);
      } catch (error) {
        this.lastError = error instanceof Error ? error.message : 'Neon status query failed.';
      }
    }
    return {
      mode: this.getMode(),
      neonConfigured,
      neonConnected: Boolean(this.bundle),
      pgvectorEnabled: Boolean(this.bundle?.pgvectorEnabled),
      embeddingsEnabled: isEmbeddingsAvailable(),
      cryptoConfigured: isCryptoKeyConfigured(),
      fallbackDirConfigured: Boolean(this.persistDir),
      lastSyncAt: this.lastSyncAt,
      lastError: this.lastError,
      counts,
    };
  }

  async hybridSearch(
    query: string,
    limit: number,
    local: LocalSnapshotReaders,
    filter?: {categories?: MemoryCategory[]; projectId?: string},
  ): Promise<{mode: PersistenceDriverMode; hits: HybridSearchHit[]}> {
    if (!this.bundle) {
      return {mode: this.getMode(), hits: local.searchLocal(query, limit, filter)};
    }
    const includeKnowledge = !filter?.categories?.length || filter.categories.includes('project');
    const [kRes, fHits, pmRes] = await Promise.all([
      includeKnowledge
        ? searchKnowledgeHybrid(this.bundle.db, query, limit, this.bundle.pgvectorEnabled)
        : Promise.resolve({hits: [], entries: []}),
      searchMemoryFactsHybrid(this.bundle.db, query, limit, this.bundle.pgvectorEnabled, filter),
      searchProjectMemoryHybrid(this.bundle.db, {
        query, projectId: filter?.projectId, categories: filter?.categories, limit, pgvectorEnabled: this.bundle.pgvectorEnabled,
      }),
    ]);
    const combined = [...pmRes.hits, ...kRes.hits, ...fHits].sort((a, b) => b.combinedScore - a.combinedScore);
    return {mode: 'neon', hits: combined.slice(0, limit)};
  }

  async queryTurns(conversationId: string | undefined, limit: number, offset: number) {
    if (!this.bundle) return null;
    return queryTurnsFromNeon(this.bundle.db, {conversationId, limit, offset});
  }

  async queryEvaluations(limit: number, offset: number) {
    if (!this.bundle) return null;
    return queryEvaluationsFromNeon(this.bundle.db, limit, offset);
  }

  async buildSnapshot(local: LocalSnapshotReaders): Promise<Record<string, unknown>> {
    const baseLocal = local.exportLocalSnapshot();
    if (!this.bundle) return {exportedAt: new Date().toISOString(), driver: this.getMode(), ...baseLocal};
    const [mem, know, rest, evals, roster, memorySummaries, unverifiedDocs, projectMemory] = await Promise.all([
      loadMemoryFromNeon(this.bundle.db, 5000),
      loadKnowledgeFromNeon(this.bundle.db),
      loadAllStateFromNeon(this.bundle.db),
      queryEvaluationsFromNeon(this.bundle.db, 1000, 0),
      loadRosterFromNeon(this.bundle.db),
      loadSummariesFromNeon(this.bundle.db),
      loadUnverifiedDocsFromNeon(this.bundle.db),
      loadProjectStateFromNeon(this.bundle.db),
    ]);
    return {
      exportedAt: new Date().toISOString(),
      driver: 'neon',
      pgvectorEnabled: this.bundle.pgvectorEnabled,
      memory: mem,
      projectMemory,
      knowledge: know,
      dialogueStates: rest.dialogueStates,
      learning: {preferences: rest.preferences, feedback: rest.feedback, evaluations: evals.evaluations, totalEvaluations: evals.total},
      tasks: rest.tasks,
      personality: {activeProfileId: rest.activeProfileId ?? 'lily', profiles: rest.profiles},
      conversationPolicy: rest.conversationPolicy ?? baseLocal.conversationPolicy,
      mcpServers: baseLocal.mcpServers,
      memberRoster: roster,
      rosterSyncReport: rest.rosterSyncReport,
      memorySummaries,
      unverifiedDocs,
      agentProfile: baseLocal.agentProfile,
    };
  }
}
