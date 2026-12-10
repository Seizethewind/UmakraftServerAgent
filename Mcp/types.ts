export type McpTransportKind =
  | 'streamable-http'
  | 'sse'
  | 'http-rest'
  | 'stdio';

export type McpAuthType = 'none' | 'bearer' | 'header' | 'basic';

export type McpHttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface McpAuthConfig {
  type: McpAuthType;
  token?: string;
  headerName?: string;
  envVar?: string;
}

export interface McpMaskedAuthView {
  type: McpAuthType;
  headerName?: string;
  envVar?: string;
  hasToken: boolean;
  tokenPreview?: string;
}

export interface McpServerConfig {
  id: string;
  name: string;
  transport: McpTransportKind;
  endpoint: string;
  auth?: McpAuthConfig;
  defaultHeaders?: Record<string, string>;
  timeoutMs?: number;
}

export interface McpMaskedServerView {
  id: string;
  name: string;
  transport: McpTransportKind;
  endpoint: string;
  auth: McpMaskedAuthView;
  defaultHeaders?: Record<string, string>;
  timeoutMs: number;
  capabilityCount: number;
}

export interface McpCapability {
  serverId: string;
  name: string;
  description: string;
  inputSchema?: Record<string, unknown>;
  invoke: (args: Record<string, unknown>) => Promise<unknown>;
}

export interface McpInvocationResult {
  ok: boolean;
  serverId: string;
  capabilityName: string;
  output?: unknown;
  error?: string;
}

export interface McpHttpRequestInput {
  method?: McpHttpMethod;
  path?: string;
  query?: Record<string, string | number | boolean>;
  headers?: Record<string, string>;
  body?: unknown;
}

export interface McpJsonRpcRequestInput {
  rpcMethod: string;
  params?: Record<string, unknown>;
}

export interface McpEndpointResponse {
  ok: boolean;
  status: number;
  headers: Record<string, string>;
  data: unknown;
}

export interface McpStorageCallbacks {
  onUpsert?: (server: McpServerConfig) => void;
  onDelete?: (serverId: string) => void;
}

export interface McpBridgeOptions {
  persistDir?: string;
  storage?: McpStorageCallbacks;
}

export interface McpBridge {
  hydrateServers: (servers: ReadonlyArray<McpServerConfig>) => void;
  registerServer: (config: McpServerConfig) => McpMaskedServerView;
  updateServer: (
    serverId: string,
    patch: Partial<Omit<McpServerConfig, 'id'>>,
  ) => McpMaskedServerView;
  removeServer: (serverId: string) => boolean;
  getServer: (serverId: string) => McpMaskedServerView | undefined;
  listServers: () => ReadonlyArray<McpMaskedServerView>;
  registerCapability: (capability: McpCapability) => void;
  listCapabilities: () => ReadonlyArray<
    Pick<McpCapability, 'serverId' | 'name' | 'description' | 'inputSchema'>
  >;
  pingServer: (serverId: string) => Promise<McpEndpointResponse>;
  discoverTools: (serverId: string) => Promise<{
    serverId: string;
    discoveredCount: number;
    capabilities: ReadonlyArray<
      Pick<McpCapability, 'serverId' | 'name' | 'description' | 'inputSchema'>
    >;
  }>;
  requestHttp: (
    serverId: string,
    input: McpHttpRequestInput,
  ) => Promise<McpEndpointResponse>;
  requestRpc: (
    serverId: string,
    input: McpJsonRpcRequestInput,
  ) => Promise<unknown>;
  invoke: (
    capabilityKey: string,
    args: Record<string, unknown>,
  ) => Promise<McpInvocationResult>;
}
