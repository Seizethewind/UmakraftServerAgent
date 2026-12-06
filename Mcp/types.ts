export type McpTransportKind = 'stdio' | 'sse' | 'streamable-http';

export interface McpServerConfig {
  id: string;
  name: string;
  transport: McpTransportKind;
  endpoint: string;
}

export interface McpCapability {
  serverId: string;
  name: string;
  description: string;
  invoke: (args: Record<string, unknown>) => Promise<unknown>;
}

export interface McpInvocationResult {
  ok: boolean;
  serverId: string;
  capabilityName: string;
  output?: unknown;
  error?: string;
}

export interface McpBridge {
  registerServer: (config: McpServerConfig) => void;
  registerCapability: (capability: McpCapability) => void;
  listServers: () => ReadonlyArray<McpServerConfig>;
  listCapabilities: () => ReadonlyArray<Pick<McpCapability, 'serverId' | 'name' | 'description'>>;
  invoke: (
    capabilityKey: string,
    args: Record<string, unknown>,
  ) => Promise<McpInvocationResult>;
}
