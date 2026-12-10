import {executeAuthenticatedFetch} from './httpTransport.ts';
import {createMcpJsonRpcClient} from './jsonRpcClient.ts';
import {createMcpServerRegistry} from './serverRegistry.ts';
import type {
  McpBridge,
  McpBridgeOptions,
  McpCapability,
  McpEndpointResponse,
  McpHttpRequestInput,
  McpInvocationResult,
  McpJsonRpcRequestInput,
  McpMaskedServerView,
  McpServerConfig,
} from './types.ts';
import {
  assertHttpMethod,
  McpPortError,
  resolveOriginLockedUrl,
} from './validators.ts';

export function createMcpBridge(options: McpBridgeOptions = {}): McpBridge {
  const registry = createMcpServerRegistry(options.persistDir, options.storage);
  const capabilities = new Map<string, McpCapability>();
  const rpcClient = createMcpJsonRpcClient();

  function countServerCapabilities(serverId: string): number {
    let count = 0;
    for (const cap of capabilities.values()) {
      if (cap.serverId === serverId) {
        count += 1;
      }
    }
    return count;
  }

  function registerCapability(capability: McpCapability): void {
    if (!registry.has(capability.serverId)) {
      throw new McpPortError(
        `MCP server "${capability.serverId}" must be registered before adding capabilities.`,
        400,
      );
    }
    capabilities.set(`${capability.serverId}:${capability.name}`, capability);
  }

  function ensureDefaultHttpCapability(serverId: string): void {
    registerCapability({
      serverId,
      name: 'http',
      description: `Execute HTTP request against registered MCP endpoint "${serverId}".`,
      invoke: (args) => requestHttp(serverId, args as McpHttpRequestInput),
    });
  }

  function registerServer(config: McpServerConfig): McpMaskedServerView {
    const view = registry.register(config, countServerCapabilities);
    ensureDefaultHttpCapability(view.id);
    return {
      ...view,
      capabilityCount: countServerCapabilities(view.id),
    };
  }

  function removeServer(serverId: string): boolean {
    if (!registry.remove(serverId)) {
      return false;
    }
    for (const [key, cap] of capabilities.entries()) {
      if (cap.serverId === serverId) {
        capabilities.delete(key);
      }
    }
    return true;
  }

  async function requestHttp(
    serverId: string,
    input: McpHttpRequestInput,
  ): Promise<McpEndpointResponse> {
    const server = registry.getRaw(serverId);
    const method = assertHttpMethod(input.method);
    const url = resolveOriginLockedUrl(server.endpoint, input.path, input.query);
    return executeAuthenticatedFetch(url, {
      method,
      headers: input.headers,
      defaultHeaders: server.defaultHeaders,
      auth: server.auth,
      body: input.body,
      timeoutMs: server.timeoutMs,
    });
  }

  async function requestRpc(
    serverId: string,
    input: McpJsonRpcRequestInput,
  ): Promise<unknown> {
    const server = registry.getRaw(serverId);
    return rpcClient.requestRpc(server, input.rpcMethod, input.params);
  }

  async function pingServer(serverId: string): Promise<McpEndpointResponse> {
    const server = registry.getRaw(serverId);
    if (server.transport === 'streamable-http' || server.transport === 'sse') {
      const result = await rpcClient.initialize(server);
      return {ok: true, status: 200, headers: {}, data: result};
    }
    return executeAuthenticatedFetch(server.endpoint, {
      method: 'GET',
      defaultHeaders: server.defaultHeaders,
      auth: server.auth,
      timeoutMs: server.timeoutMs,
    });
  }

  async function discoverTools(serverId: string) {
    const server = registry.getRaw(serverId);
    await rpcClient.initialize(server);
    const tools = await rpcClient.listTools(server);
    for (const [key, cap] of capabilities.entries()) {
      if (cap.serverId === serverId && cap.name !== 'http') capabilities.delete(key);
    }
    const discovered = tools.map((tool) => {
      registerCapability({
        serverId,
        name: tool.name,
        description: tool.description ?? `MCP tool "${tool.name}" on "${serverId}".`,
        inputSchema: tool.inputSchema,
        invoke: (args) => rpcClient.callTool(server, tool.name, args),
      });
      return {
        serverId,
        name: tool.name,
        description: tool.description ?? `MCP tool "${tool.name}" on "${serverId}".`,
        inputSchema: tool.inputSchema,
      };
    });
    return {serverId, discoveredCount: discovered.length, capabilities: discovered};
  }

  async function invoke(
    capabilityKey: string,
    args: Record<string, unknown>,
  ): Promise<McpInvocationResult> {
    const capability = capabilities.get(capabilityKey);
    if (!capability) {
      return {
        ok: false,
        serverId: 'unknown',
        capabilityName: capabilityKey,
        error: `MCP capability "${capabilityKey}" is not registered.`,
      };
    }
    try {
      const output = await capability.invoke(args);
      return {ok: true, serverId: capability.serverId, capabilityName: capability.name, output};
    } catch (error) {
      return {
        ok: false,
        serverId: capability.serverId,
        capabilityName: capability.name,
        error: error instanceof Error ? error.message : 'MCP invocation failed.',
      };
    }
  }

  registry.loadSaved((server) => ensureDefaultHttpCapability(server.id));

  return {
    hydrateServers: (servers) =>
      registry.hydrate(servers, (server) => ensureDefaultHttpCapability(server.id)),
    registerServer,
    updateServer: (serverId, patch) =>
      registry.update(serverId, patch, countServerCapabilities),
    removeServer,
    getServer: (serverId) => registry.getView(serverId, countServerCapabilities),
    listServers: () => registry.listViews(countServerCapabilities),
    registerCapability,
    listCapabilities: () =>
      Array.from(
        capabilities.values(),
        ({serverId, name, description, inputSchema}) => ({
          serverId,
          name,
          description,
          inputSchema,
        }),
      ),
    pingServer,
    discoverTools,
    requestHttp,
    requestRpc,
    invoke,
  };
}
