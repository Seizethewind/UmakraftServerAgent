import type {AgentProfileStore} from '../AgentProfile/index.ts';
import type {McpBridge} from '../../Mcp/types.ts';
import type {ConversationEngine} from '../Conversation/conversationEngine.ts';
import type {KnowledgeStore} from '../Knowledge/knowledgeStore.ts';
import type {LearningStore} from '../Learning/learningStore.ts';
import type {MemoryCategory, MemoryStore, ProjectBlueprintStore, RollingSummaryStore} from '../Memory/index.ts';
import type {PersonalityManager} from '../Personality/personalityStore.ts';
import type {RoleManager} from '../Role/index.ts';
import type {RosterStore} from '../Roster/types.ts';
import type {UnverifiedDocsStore} from '../Docs/unverifiedDocsStore.ts';
import type {ApiKeyStore} from '../Gateway/types.ts';
import type {RouterResilienceStore} from '../Gateway/resilienceTypes.ts';
import type {TaskManager} from '../Task/taskStore.ts';
import type {HybridSearchHit} from './neonMemoryRepo.ts';
import type {LocalSnapshotReaders} from './persistenceGateway.ts';
import type {UsageLogStore} from './usageAnalytics.ts';

export interface LilyCoreStores {
  memory: MemoryStore;
  summaries?: RollingSummaryStore;
  projectMemory?: ProjectBlueprintStore;
  knowledge: KnowledgeStore;
  learning: LearningStore;
  tasks: TaskManager;
  personality: PersonalityManager;
  conversation: ConversationEngine;
  mcp: McpBridge;
  usageLogs?: UsageLogStore;
  roster?: RosterStore;
  unverifiedDocs?: UnverifiedDocsStore;
  apiKeys?: ApiKeyStore;
  resilience?: RouterResilienceStore;
  agentProfile?: AgentProfileStore;
  roles?: RoleManager;
}

export function buildLocalSnapshotReaders(stores: LilyCoreStores): LocalSnapshotReaders {
  return {
    getCounts: () => {
      const m = stores.memory.getStats();
      const l = stores.learning.getStats();
      const pm = stores.projectMemory?.getStats();
      return {
        memoryTurns: m.totalTurns,
        memoryFacts: m.totalFacts,
        dialogueStates: stores.conversation.listStates().length,
        knowledgeEntries: stores.knowledge.getStats().totalDocuments,
        learningPreferences: l.totalPreferences,
        feedbackEntries: l.totalFeedback,
        conversationEvaluations: l.totalEvaluations,
        tasks: stores.tasks.getStats().total,
        personalityProfiles: stores.personality.listProfiles().length,
        mcpServers: stores.mcp.listServers().length,
        memberRoster: stores.roster?.getStats().total ?? 0,
        unverifiedDocs: stores.unverifiedDocs?.getStats().total ?? 0,
        platformApiKeys: stores.apiKeys?.listRecords().length ?? 0,
        projectBlueprints: pm?.totalBlueprints ?? 0,
        projectMemoryEntries: pm?.totalProjectEntries ?? 0,
        agentEmotes: stores.agentProfile?.getStats().totalEmotes ?? 0,
      };
    },
    searchLocal: (
      query: string,
      limit: number,
      filter?: {categories?: MemoryCategory[]; projectId?: string},
    ): HybridSearchHit[] => {
      const includeKnowledge = !filter?.categories?.length || filter.categories.includes('project');
      const docs = includeKnowledge
        ? stores.knowledge.searchDocuments(query, limit).map((d) => ({
            source: 'knowledge' as const,
            id: d.id,
            title: d.title,
            snippet: d.content.slice(0, 220),
            category: 'project' as const,
            projectId: 'default',
            semanticScore: 0,
            keywordScore: 1,
            combinedScore: 0.35,
            updatedAt: d.updatedAt,
          }))
        : [];
      const facts = stores.memory
        .recallFacts(query, {categories: filter?.categories, projectId: filter?.projectId})
        .slice(0, limit)
        .map((f) => ({
          source: 'memory_fact' as const,
          id: f.key,
          title: f.key,
          snippet: f.value,
          category: f.category ?? ('project' as const),
          projectId: f.projectId ?? 'default',
          semanticScore: 0,
          keywordScore: 1,
          combinedScore: 0.35,
          updatedAt: f.updatedAt,
        }));
      const pmEntries = (stores.projectMemory?.searchMemoryEntries({
        query,
        projectId: filter?.projectId,
        category: filter?.categories?.length === 1 ? filter.categories[0] : undefined,
        limit,
      }) ?? [])
        .filter((e) => !filter?.categories?.length || filter.categories.includes(e.category))
        .map((e) => ({
          source: 'project_memory' as const,
          id: e.id,
          title: e.title,
          snippet: e.summary.slice(0, 220),
          category: e.category,
          projectId: e.projectId,
          semanticScore: 0,
          keywordScore: 1,
          combinedScore: 0.4,
          updatedAt: e.updatedAt,
        }));
      return [...pmEntries, ...docs, ...facts].slice(0, limit);
    },
    exportLocalSnapshot: () => ({
      memory: {facts: stores.memory.recallFacts(), stats: stores.memory.getStats()},
      projectMemory: {
        blueprints: stores.projectMemory?.listBlueprints() ?? [],
        entries: stores.projectMemory?.listMemoryEntries({limit: 400}) ?? [],
      },
      knowledge: stores.knowledge.listDocuments(),
      dialogueStates: stores.conversation.listStates(),
      learning: {
        preferences: stores.learning.getAllPreferences(),
        feedback: stores.learning.listFeedback(200),
        evaluations: stores.learning.listEvaluations(200),
      },
      tasks: stores.tasks.listTasks(),
      personality: {activeProfileId: stores.personality.getActiveProfileId(), profiles: stores.personality.listProfiles()},
      rolePermissionMode: stores.roles?.getPermissionMode(),
      conversationPolicy: stores.conversation.getPolicy(),
      mcpServers: stores.mcp.listServers(),
      memberRoster: stores.roster?.listMembers() ?? [],
      memorySummaries: stores.summaries?.listSummaries() ?? [],
      unverifiedDocs: stores.unverifiedDocs?.listDocs() ?? [],
      platformApiKeys: stores.apiKeys?.listKeys() ?? [],
      agentProfile: stores.agentProfile ? {
        profile: stores.agentProfile.getProfile(),
        emotes: stores.agentProfile.listEmotes(),
      } : undefined,
    }),
  };
}
