import type {McpSecretSyncer} from '../../Mcp/index.ts';
import type {ToolRegistry} from '../../Tools/index.ts';
import {prepareAuthorizedLlmTools} from '../agentToolWiring.ts';
import type {LlmToolDefinition} from '../ModelRouter/toolTypes.ts';
import type {RoleProfile} from '../Role/index.ts';
import type {OpenAiIncomingTool} from './openAiTypes.ts';
import type {ApiKeyScope, VerifiedApiKeyIdentity} from './types.ts';

export interface GatewayPreparedTools {
  declarations: LlmToolDefinition[];
  clientToolNames: Set<string>;
  serverRegistryByLlmName: Map<string, string>;
}

function roleForApiKeyScope(scope: ApiKeyScope): RoleProfile {
  return scope === 'read'
    ? {
        id: 'assistant',
        description: 'Gateway read-only scope',
        allowedCapabilities: ['tool', 'mcp'],
        canMutateState: false,
        allowProjectMemoryRead: true,
      }
    : {
        id: 'owner',
        description: 'Gateway read+write scope',
        allowedCapabilities: ['tool', 'mcp'],
        canMutateState: true,
        allowProjectMemoryRead: true,
      };
}

function parseClientTools(rawTools?: OpenAiIncomingTool[]): LlmToolDefinition[] {
  if (!Array.isArray(rawTools)) return [];
  const parsed: LlmToolDefinition[] = [];
  const seen = new Set<string>();
  for (const item of rawTools) {
    const fn = item?.function;
    const name = fn?.name?.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    parsed.push({
      name,
      description: fn?.description?.trim() || 'Client-declared coding tool.',
      parameters:
        fn?.parameters && typeof fn.parameters === 'object'
          ? fn.parameters
          : {type: 'object', properties: {}},
      accessLevel: 'write',
    });
  }
  return parsed;
}

export async function prepareGatewayTools(params: {
  key: VerifiedApiKeyIdentity;
  clientTools?: OpenAiIncomingTool[];
  tools?: ToolRegistry;
  mcpSync?: McpSecretSyncer;
}): Promise<GatewayPreparedTools> {
  const clientDecls = parseClientTools(params.clientTools);
  const clientToolNames = new Set(clientDecls.map((t) => t.name));
  const declarations: LlmToolDefinition[] = [...clientDecls];
  const serverRegistryByLlmName = new Map<string, string>();

  if (!params.key.allowTools || !params.tools) {
    return {declarations, clientToolNames, serverRegistryByLlmName};
  }

  const serverPrepared = await prepareAuthorizedLlmTools(
    params.tools,
    roleForApiKeyScope(params.key.scope),
    params.mcpSync,
  );

  for (const decl of serverPrepared.declarations) {
    if (clientToolNames.has(decl.name)) continue;
    const regName = serverPrepared.registryNameByLlmName.get(decl.name);
    if (!regName) continue;
    serverRegistryByLlmName.set(decl.name, regName);
    declarations.push(decl);
  }

  return {declarations, clientToolNames, serverRegistryByLlmName};
}

export function serializeGatewayToolResult(output: unknown): string {
  if (typeof output === 'string') return output.slice(0, 6000);
  if (
    output &&
    typeof output === 'object' &&
    typeof (output as {formattedText?: unknown}).formattedText === 'string'
  ) {
    return (output as {formattedText: string}).formattedText.slice(0, 6000);
  }
  try {
    return JSON.stringify(output ?? {ok: true}).slice(0, 6000);
  } catch {
    return String(output).slice(0, 6000);
  }
}

export async function runServerGatewayTool(params: {
  tools: ToolRegistry;
  registryName: string;
  args: Record<string, unknown>;
  key: VerifiedApiKeyIdentity;
}): Promise<string> {
  const res = await params.tools.execute(params.registryName, params.args, {
    channel: 'http',
    senderId: params.key.id,
    conversationId: `gateway:${params.key.id}`,
  });
  return serializeGatewayToolResult(
    res.ok ? res.output : {error: res.error ?? 'Server tool execution failed.'},
  );
}
