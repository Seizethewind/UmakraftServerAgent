export type McpTransportKind = 'streamable-http' | 'sse' | 'http-rest' | 'stdio';
export type McpAuthType = 'none' | 'bearer' | 'header' | 'basic';

export interface McpMaskedAuth {
  type: McpAuthType;
  headerName?: string;
  envVar?: string;
  hasToken: boolean;
  tokenPreview?: string;
}

export interface McpServerItem {
  id: string;
  name: string;
  transport: McpTransportKind;
  endpoint: string;
  auth: McpMaskedAuth;
  timeoutMs: number;
  capabilityCount: number;
}

export interface McpCapabilityItem {
  serverId: string;
  name: string;
  description: string;
  inputSchema?: Record<string, unknown>;
}

export interface McpServerFormValues {
  id: string;
  name: string;
  transport: McpTransportKind;
  endpoint: string;
  authType: McpAuthType;
  headerName: string;
  token: string;
}
