import crypto from 'node:crypto';
import {executeAuthenticatedFetch} from './httpTransport.ts';
import type {McpServerConfig} from './types.ts';
import {McpPortError} from './validators.ts';

export interface McpDiscoveredTool {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface McpJsonRpcClient {
  requestRpc: (
    server: McpServerConfig,
    rpcMethod: string,
    params?: Record<string, unknown>,
  ) => Promise<unknown>;
  initialize: (server: McpServerConfig) => Promise<unknown>;
  listTools: (server: McpServerConfig) => Promise<McpDiscoveredTool[]>;
  callTool: (
    server: McpServerConfig,
    name: string,
    args?: Record<string, unknown>,
  ) => Promise<unknown>;
}

interface JsonRpcEnvelope {
  result?: unknown;
  error?: {code?: number; message?: string};
}

function extractRpcEnvelope(data: unknown): JsonRpcEnvelope | null {
  if (typeof data === 'object' && data !== null) {
    return data as JsonRpcEnvelope;
  }
  if (typeof data !== 'string') {
    return null;
  }

  const sseLines = data
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trim())
    .filter((payload) => payload && payload !== '[DONE]');

  if (sseLines.length > 0) {
    let lastParsed: JsonRpcEnvelope | null = null;
    for (const payload of sseLines) {
      try {
        lastParsed = JSON.parse(payload) as JsonRpcEnvelope;
      } catch {
        // Ignore non-JSON SSE keepalive events
      }
    }
    return lastParsed;
  }

  try {
    return JSON.parse(data) as JsonRpcEnvelope;
  } catch {
    return null;
  }
}

export function createMcpJsonRpcClient(): McpJsonRpcClient {
  async function requestRpc(
    server: McpServerConfig,
    rpcMethod: string,
    params?: Record<string, unknown>,
  ): Promise<unknown> {
    const cleanMethod = rpcMethod.trim();
    if (!cleanMethod) {
      throw new McpPortError('JSON-RPC method name is required.', 400);
    }

    const response = await executeAuthenticatedFetch(server.endpoint, {
      method: 'POST',
      headers: {
        Accept: 'application/json, text/event-stream',
        'Content-Type': 'application/json',
      },
      defaultHeaders: server.defaultHeaders,
      auth: server.auth,
      timeoutMs: server.timeoutMs,
      body: {
        jsonrpc: '2.0',
        id: crypto.randomUUID(),
        method: cleanMethod,
        ...(params !== undefined ? {params} : {}),
      },
    });

    const envelope = extractRpcEnvelope(response.data);
    if (!response.ok) {
      const msg =
        envelope?.error?.message ??
        `MCP JSON-RPC "${cleanMethod}" failed with HTTP ${response.status}.`;
      throw new McpPortError(msg, response.status >= 400 ? response.status : 502);
    }

    if (envelope?.error) {
      throw new McpPortError(
        envelope.error.message ?? `MCP JSON-RPC "${cleanMethod}" returned an error.`,
        502,
      );
    }

    if (envelope && 'result' in envelope) {
      return envelope.result;
    }
    return response.data;
  }

  async function initialize(server: McpServerConfig): Promise<unknown> {
    return requestRpc(server, 'initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: {name: 'LilyAi-MCP-Port', version: '1.0.0'},
    });
  }

  async function listTools(server: McpServerConfig): Promise<McpDiscoveredTool[]> {
    const result = (await requestRpc(server, 'tools/list', {})) as
      | {tools?: unknown[]}
      | undefined;
    if (!result || !Array.isArray(result.tools)) {
      return [];
    }
    return result.tools
      .filter((t): t is Record<string, unknown> => typeof t === 'object' && t !== null)
      .map((t) => ({
        name: String(t.name ?? ''),
        description:
          typeof t.description === 'string' ? t.description : undefined,
        inputSchema:
          typeof t.inputSchema === 'object' && t.inputSchema !== null
            ? (t.inputSchema as Record<string, unknown>)
            : undefined,
      }))
      .filter((t) => Boolean(t.name));
  }

  async function callTool(
    server: McpServerConfig,
    name: string,
    args: Record<string, unknown> = {},
  ): Promise<unknown> {
    return requestRpc(server, 'tools/call', {name, arguments: args});
  }

  return {requestRpc, initialize, listTools, callTool};
}
