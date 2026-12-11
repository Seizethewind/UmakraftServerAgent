export type ApiKeyScope = 'read' | 'read_write';
export type ApiKeyStatus = 'active' | 'revoked';

export interface PlatformApiKeyItem {
  id: string;
  name: string;
  prefix: string;
  scope: ApiKeyScope;
  injectKnowledge: boolean;
  allowTools: boolean;
  enforceLilyCharacter: boolean;
  status: ApiKeyStatus;
  requestCount: number;
  promptTokens: number;
  completionTokens: number;
  lastUsedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ActiveGatewayProvider {
  id: string;
  modelName: string;
  available: boolean;
  kind: 'deterministic' | 'external';
}

export interface CreateApiKeyPayload {
  name: string;
  scope: ApiKeyScope;
  injectKnowledge: boolean;
  allowTools: boolean;
  enforceLilyCharacter?: boolean;
}

export interface CreatedApiKeySecret {
  key: string;
  record: PlatformApiKeyItem;
}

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
  activeProvider: ActiveGatewayProvider | null;
  primaryModel: string;
}

