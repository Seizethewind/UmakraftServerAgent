export type MemoryCategory =
  | 'telegram'
  | 'discord'
  | 'coding_agent'
  | 'webchat'
  | 'project';

export type MemoryCategoryFilter = 'all' | MemoryCategory;

export interface WorkspaceOption {
  projectId: string;
  label: string;
  source: 'mcp' | 'blueprint' | 'default';
}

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

export interface UnifiedFactItem {
  key: string;
  value: string;
  category?: MemoryCategory;
  projectId?: string;
  visibility?: 'shared' | 'operator' | 'personal';
  updatedAt: string;
}

export interface UnifiedSummaryItem {
  summaryKey: string;
  conversationId: string;
  senderId: string;
  category?: MemoryCategory;
  projectId?: string;
  summaryText: string;
  summarizedTurnCount: number;
  updatedAt: string;
}

export interface UnifiedMemoryPayload {
  workspaces: WorkspaceOption[];
  blueprints: ProjectBlueprint[];
  projectEntries: ProjectMemoryEntry[];
  facts: UnifiedFactItem[];
  summaries: UnifiedSummaryItem[];
  stats: {
    totalTurns: number;
    totalFacts: number;
    totalBlueprints: number;
    totalProjectEntries: number;
    pendingProposals: number;
    totalSummaries: number;
  };
}
