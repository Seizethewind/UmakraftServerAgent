export type AppView = 'home' | 'monitor' | 'roster' | 'docs' | 'keys' | 'coding-agent' | 'memory' | 'roles' | 'agent-profile' | 'webchat' | 'config' | 'settings';

export type ProbeStatus = 'ok' | 'error' | 'unconfigured';

export interface ProbeServiceEntry {
  service: string;
  envVars: string[];
  status: ProbeStatus;
  latencyMs?: number;
  details?: Record<string, unknown>;
  error?: string;
}

export interface EnvProbePayload {
  ok: boolean;
  timestamp: string;
  allConfiguredWorking: boolean;
  results: ProbeServiceEntry[];
}

export interface HealthSnapshot {
  ok: boolean;
  service: string;
  mode: string;
  timestamp: string;
}

export type ConfiguredSystemId =
  | 'discord'
  | 'telegram'
  | 'mcp'
  | 'neon'
  | 'model'
  | 'inspector';

export interface ConfiguredSystemTile {
  id: ConfiguredSystemId;
  name: string;
  status: ProbeStatus;
  statusLabel: string;
  metaText: string;
  latencyMs?: number;
  details?: Record<string, unknown>;
  error?: string;
}
