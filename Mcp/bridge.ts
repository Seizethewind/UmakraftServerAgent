import type {
  McpBridge,
  McpCapability,
  McpInvocationResult,
  McpServerConfig,
} from './types.ts';

function buildCapabilityKey(serverId: string, name: string): string {
  return `${serverId}:${name}`;
}

export function createMcpBridge(): McpBridge {
  const servers = new Map<string, McpServerConfig>();
  const capabilities = new Map<string, McpCapability>();

  function registerServer(config: McpServerConfig): void {
    if (servers.has(config.id)) {
      throw new Error(`MCP server "${config.id}" is already registered.`);
    }
    servers.set(config.id, config);
  }

  function registerCapability(capability: McpCapability): void {
    if (!servers.has(capability.serverId)) {
      throw new Error(
        `MCP server "${capability.serverId}" must be registered before adding capabilities.`,
      );
    }
    const key = buildCapabilityKey(capability.serverId, capability.name);
    capabilities.set(key, capability);
  }

  function listServers(): ReadonlyArray<McpServerConfig> {
    return Array.from(servers.values());
  }

  function listCapabilities() {
    return Array.from(capabilities.values(), ({serverId, name, description}) => ({
      serverId,
      name,
      description,
    }));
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
      return {
        ok: true,
        serverId: capability.serverId,
        capabilityName: capability.name,
        output,
      };
    } catch (error) {
      return {
        ok: false,
        serverId: capability.serverId,
        capabilityName: capability.name,
        error: error instanceof Error ? error.message : 'MCP invocation failed.',
      };
    }
  }

  return {
    registerServer,
    registerCapability,
    listServers,
    listCapabilities,
    invoke,
  };
}
