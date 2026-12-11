import type {KnowledgeEntry, KnowledgeStore} from '../Knowledge/knowledgeStore.ts';
import type {MemoryFact, MemoryStore} from '../Memory/memoryStore.ts';
import {
  defaultCategoriesForChannel,
  type MemoryCategory,
  type ProjectBlueprintStore,
} from '../Memory/index.ts';
import type {RoleId} from '../Role/roleStore.ts';
import type {ChannelName} from '../types.ts';
import {searchKnowledgeHybrid} from './neonKnowledgeRepo.ts';
import {searchMemoryFactsHybrid} from './neonMemorySearch.ts';
import type {PersistenceTracker} from './persistenceGateway.ts';

export interface HybridRecallParams {
  query: string;
  channel?: ChannelName;
  roleId?: RoleId;
  senderId?: string;
  projectId?: string;
  allowProjectRead?: boolean;
}

export function buildAgentHybridRecall(params: {
  tracker: PersistenceTracker;
  memory: MemoryStore;
  knowledge: KnowledgeStore;
  projectMemory?: ProjectBlueprintStore;
}) {
  const {tracker, memory, knowledge, projectMemory} = params;
  return async (
    input: string | HybridRecallParams,
  ): Promise<{facts: MemoryFact[]; knowledge: KnowledgeEntry[]}> => {
    const opts: HybridRecallParams = typeof input === 'string' ? {query: input} : input;
    const allowOperator =
      opts.allowProjectRead ?? (opts.roleId === 'owner' || opts.roleId === 'operator' || !opts.roleId);
    const categories: MemoryCategory[] | undefined = opts.channel
      ? defaultCategoriesForChannel(opts.channel).filter((c) => allowOperator || c !== 'project')
      : undefined;

    const localFilter = {categories, projectId: opts.projectId, senderId: opts.senderId, allowOperator};
    const localFacts = () => memory.recallFacts(opts.query, localFilter);
    const localKnowledge = () => knowledge.searchDocuments(opts.query, 3);

    const projectDocs: KnowledgeEntry[] =
      allowOperator && projectMemory
        ? projectMemory
            .searchMemoryEntries({query: opts.query, projectId: opts.projectId, limit: 2})
            .map((e) => ({
              id: e.id,
              title: `[Project Memory · ${e.projectId}] ${e.title}`,
              content: `${e.summary}${e.verifiedOutcome ? ` Outcome: ${e.verifiedOutcome}` : ''}`,
              tags: [e.category, e.projectId],
              source: 'project_memory',
              updatedAt: e.updatedAt,
            }))
        : [];

    if (!tracker.bundle) {
      return {facts: localFacts(), knowledge: [...projectDocs, ...localKnowledge()].slice(0, 4)};
    }

    try {
      const [knowRes, factHits] = await Promise.all([
        searchKnowledgeHybrid(tracker.bundle.db, opts.query, 3, tracker.bundle.pgvectorEnabled),
        searchMemoryFactsHybrid(tracker.bundle.db, opts.query, 5, tracker.bundle.pgvectorEnabled, {
          categories,
          projectId: opts.projectId,
          allowOperator,
          senderId: opts.senderId,
        }),
      ]);
      const facts: MemoryFact[] = factHits.map((h) => ({
        key: h.id,
        value: h.snippet,
        category: h.category,
        projectId: h.projectId,
        updatedAt: h.updatedAt,
      }));
      const mergedKnowledge = [...projectDocs, ...(knowRes.entries.length > 0 ? knowRes.entries : localKnowledge())];
      return {
        facts: facts.length > 0 ? facts : localFacts(),
        knowledge: mergedKnowledge.slice(0, 4),
      };
    } catch {
      return {facts: localFacts(), knowledge: [...projectDocs, ...localKnowledge()].slice(0, 4)};
    }
  };
}
