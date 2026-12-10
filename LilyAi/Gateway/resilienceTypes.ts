export type ModelCircuitStatus = 'healthy' | 'cooldown' | 'degraded';

export interface RouterResilienceConfig {
  fallbackModels: string[];
  stallTimeoutMs: number;
  requestTimeoutMs: number;
  maxContinuations: number;
  maxToolRounds: number;
  cooldownMs: number;
}

export interface ModelHealthStatus {
  modelId: string;
  status: ModelCircuitStatus;
  cooldownUntil: string | null;
  consecutiveFailures: number;
  totalFailovers: number;
  recoveredStreams: number;
  lastError: string | null;
  lastUsedAt: string | null;
}

export interface GatewayResilienceSnapshot {
  config: RouterResilienceConfig;
  modelHealth: ModelHealthStatus[];
}

export interface RouterResilienceStore {
  hydrate: (config?: Partial<RouterResilienceConfig> | null) => void;
  getConfig: () => RouterResilienceConfig;
  updateConfig: (patch: Partial<RouterResilienceConfig>) => RouterResilienceConfig;
  isCoolingDown: (modelId: string, now?: number) => boolean;
  recordSuccess: (modelId: string) => void;
  recordFailure: (modelId: string, errorMessage: string, cooldownOverrideMs?: number) => void;
  recordFailoverOut: (fromModelId: string) => void;
  recordRecoveredStream: (toModelId: string) => void;
  listHealth: (includeModels?: string[]) => ModelHealthStatus[];
  resetHealth: () => void;
}

export interface CodingTaskSession {
  taskId: string;
  keyId: string;
  repoMap: string;
  modifiedFiles: string[];
  notes: string[];
  updatedAt: string;
}

export interface CodingTaskSessionStore {
  get: (keyId: string, taskId: string) => CodingTaskSession | undefined;
  upsert: (input: {
    keyId: string;
    taskId: string;
    repoMap?: string;
    addFiles?: string[];
    addNote?: string;
  }) => CodingTaskSession;
  listByKey: (keyId: string) => CodingTaskSession[];
}
