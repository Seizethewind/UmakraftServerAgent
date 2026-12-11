export type PersistenceDriverMode = 'neon' | 'json' | 'memory';

export type SettingsTileId = 'neon' | 'backup' | 'search' | 'health';

export interface PersistenceCounts {
  memoryTurns: number;
  memoryFacts: number;
  dialogueStates: number;
  knowledgeEntries: number;
  learningPreferences: number;
  feedbackEntries: number;
  conversationEvaluations: number;
  tasks: number;
  personalityProfiles: number;
  mcpServers: number;
  memberRoster: number;
  unverifiedDocs: number;
  platformApiKeys: number;
  projectBlueprints?: number;
  projectMemoryEntries?: number;
}

export interface PersistenceStatusData {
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

export interface EmbeddingProbeReport {
  ok: boolean;
  provider: 'router' | 'gemini' | 'none';
  model: string;
  dimensions: number;
  rawDimensions?: number;
  latencyMs: number;
  error?: string;
}

export interface HybridSearchHit {
  source: 'knowledge' | 'memory_fact' | 'project_memory';
  id: string;
  title: string;
  snippet: string;
  category?: string;
  projectId?: string;
  semanticScore: number;
  keywordScore: number;
  combinedScore: number;
  updatedAt: string;
}
