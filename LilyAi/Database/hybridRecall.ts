import type {KnowledgeEntry, KnowledgeStore} from '../Knowledge/knowledgeStore.ts';
import type {MemoryFact, MemoryStore} from '../Memory/memoryStore.ts';
import {searchKnowledgeHybrid} from './neonKnowledgeRepo.ts';
import {searchMemoryFactsHybrid} from './neonMemoryRepo.ts';
import type {PersistenceTracker} from './persistenceGateway.ts';

export function buildAgentHybridRecall(params: {
  tracker: PersistenceTracker;
  memory: MemoryStore;
  knowledge: KnowledgeStore;
}) {
  const {tracker, memory, knowledge} = params;
  return async (
    query: string,
  ): Promise<{facts: MemoryFact[]; knowledge: KnowledgeEntry[]}> => {
    if (!tracker.bundle) {
      return {
        facts: memory.recallFacts(query),
        knowledge: knowledge.searchDocuments(query, 3),
      };
    }
    try {
      const [knowRes, factHits] = await Promise.all([
        searchKnowledgeHybrid(
          tracker.bundle.db,
          query,
          3,
          tracker.bundle.pgvectorEnabled,
        ),
        searchMemoryFactsHybrid(
          tracker.bundle.db,
          query,
          5,
          tracker.bundle.pgvectorEnabled,
        ),
      ]);
      const facts: MemoryFact[] = factHits.map((h) => ({
        key: h.id,
        value: h.snippet,
        updatedAt: h.updatedAt,
      }));
      return {
        facts: facts.length > 0 ? facts : memory.recallFacts(query),
        knowledge:
          knowRes.entries.length > 0
            ? knowRes.entries
            : knowledge.searchDocuments(query, 3),
      };
    } catch {
      return {
        facts: memory.recallFacts(query),
        knowledge: knowledge.searchDocuments(query, 3),
      };
    }
  };
}
