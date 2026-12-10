import type {DiscordApi} from '../Discord/index.ts';
import type {McpBridge, McpSecretSyncer} from '../Mcp/index.ts';
import type {TelegramApi} from '../Telegram/index.ts';
import type {ToolRegistry} from '../Tools/index.ts';
import type {KnowledgeStore} from './Knowledge/index.ts';
import type {MemoryStore} from './Memory/index.ts';
import type {LlmToolDefinition} from './ModelRouter/toolTypes.ts';
import type {RoleProfile} from './Role/index.ts';
import {
  registerRosterAgentTools,
  type RosterStore,
  type RosterSyncService,
} from './Roster/index.ts';
import type {TaskManager} from './Task/index.ts';

export interface AgentToolWiringDeps {
  tools: ToolRegistry; mcp: McpBridge; mcpSync: McpSecretSyncer;
  memory: MemoryStore; knowledge: KnowledgeStore; tasks: TaskManager;
  discordApi: DiscordApi; telegramApi: TelegramApi;
  roster?: RosterStore; rosterSync?: RosterSyncService;
}

export interface PreparedLlmTools {
  declarations: LlmToolDefinition[];
  registryNameByLlmName: Map<string, string>;
}

function registerSafe(tools: ToolRegistry, def: Parameters<ToolRegistry['register']>[0]): void {
  if (!tools.list().some((t) => t.name === def.name)) tools.register(def);
}

const STR_PROP = (description: string) => ({type: 'string', description});

export function registerBuiltInAgentTools(deps: AgentToolWiringDeps): void {
  const {tools, mcp, mcpSync, memory, knowledge, tasks, discordApi, telegramApi} = deps;

  registerSafe(tools, {
    name: 'mcp_list_tools',
    description: 'List connected MCP servers and all available MCP tools and descriptions.',
    accessLevel: 'read',
    source: 'local',
    inputSchema: {type: 'object', properties: {}},
    execute: async () => {
      await mcpSync.ensureSynced();
      const mcpTools = tools.list().filter((t) => t.source === 'mcp');
      return {
        servers: mcp.listServers().map((s) => ({id: s.id, name: s.name, capabilityCount: s.capabilityCount})),
        toolCount: mcpTools.length,
        tools: mcpTools.map((t) => ({name: t.name, accessLevel: t.accessLevel, description: t.description})),
      };
    },
  });
  registerSafe(tools, {
    name: 'memory_recall',
    description: 'Recall stored long-term facts or preferences by optional keyword query.',
    accessLevel: 'read',
    source: 'local',
    inputSchema: {type: 'object', properties: {query: STR_PROP('Optional keyword filter.')}},
    execute: async (input) => memory.recallFacts(typeof input.query === 'string' ? input.query : undefined),
  });
  registerSafe(tools, {
    name: 'memory_remember',
    description: 'Save or update a long-term key/value fact in memory.',
    accessLevel: 'write',
    source: 'local',
    inputSchema: {type: 'object', properties: {key: STR_PROP('Fact key'), value: STR_PROP('Fact value')}, required: ['key', 'value']},
    execute: async (input) => memory.rememberFact(String(input.key ?? ''), String(input.value ?? '')),
  });
  registerSafe(tools, {
    name: 'knowledge_search',
    description: 'Search saved Knowledge notes by keyword query.',
    accessLevel: 'read',
    source: 'local',
    inputSchema: {type: 'object', properties: {query: STR_PROP('Search text')}, required: ['query']},
    execute: async (input) => knowledge.searchDocuments(String(input.query ?? ''), 5),
  });
  registerSafe(tools, {
    name: 'knowledge_add',
    description: 'Save a new Knowledge note with title and content.',
    accessLevel: 'write',
    source: 'local',
    inputSchema: {type: 'object', properties: {title: STR_PROP('Note title'), content: STR_PROP('Note body')}, required: ['title', 'content']},
    execute: async (input, ctx) =>
      knowledge.addDocument({title: String(input.title ?? ''), content: String(input.content ?? ''), source: ctx.channel}),
  });
  registerSafe(tools, {
    name: 'tasks_list',
    description: 'List active, queued, and completed LilyAi tasks.',
    accessLevel: 'read',
    source: 'local',
    inputSchema: {type: 'object', properties: {}},
    execute: async () => tasks.listTasks(),
  });
  registerSafe(tools, {
    name: 'tasks_create',
    description: 'Create a new tracked task.',
    accessLevel: 'write',
    source: 'local',
    inputSchema: {type: 'object', properties: {title: STR_PROP('Task title')}, required: ['title']},
    execute: async (input, ctx) =>
      tasks.createTask({title: String(input.title ?? ''), channel: ctx.channel as 'discord' | 'telegram' | 'http', createdBy: ctx.senderId}),
  });
  registerSafe(tools, {
    name: 'discord_channel_info',
    description: 'Get details for a Discord channel (defaults to current conversation channel).',
    accessLevel: 'read',
    source: 'local',
    inputSchema: {type: 'object', properties: {channelId: STR_PROP('Discord channel ID')}},
    execute: async (input, ctx) => discordApi.channels.getChannel(String(input.channelId ?? ctx.conversationId)),
  });
  registerSafe(tools, {
    name: 'discord_recent_messages',
    description: 'Read recent messages in a Discord channel.',
    accessLevel: 'read',
    source: 'local',
    inputSchema: {type: 'object', properties: {channelId: STR_PROP('Discord channel ID'), limit: {type: 'number'}}},
    execute: async (input, ctx) =>
      discordApi.messages.listMessages(String(input.channelId ?? ctx.conversationId), {
        limit: typeof input.limit === 'number' ? input.limit : 10,
      }),
  });
  registerSafe(tools, {
    name: 'discord_send_message',
    description: 'Send a message to a Discord channel.',
    accessLevel: 'write',
    source: 'local',
    inputSchema: {type: 'object', properties: {channelId: STR_PROP('Channel ID'), content: STR_PROP('Message text')}, required: ['content']},
    execute: async (input, ctx) =>
      discordApi.messages.sendMessage(String(input.channelId ?? ctx.conversationId), {content: String(input.content ?? '')}),
  });
  registerSafe(tools, {
    name: 'telegram_bot_info',
    description: 'Check connected Telegram bot status and identity.',
    accessLevel: 'read',
    source: 'local',
    inputSchema: {type: 'object', properties: {}},
    execute: async () => telegramApi.updates.getMe(),
  });
  registerSafe(tools, {
    name: 'telegram_send_message',
    description: 'Send a message to a Telegram chat.',
    accessLevel: 'write',
    source: 'local',
    inputSchema: {type: 'object', properties: {chatId: STR_PROP('Chat ID'), text: STR_PROP('Message text')}, required: ['text']},
    execute: async (input, ctx) =>
      telegramApi.messages.sendMessage(String(input.chatId ?? ctx.conversationId), {text: String(input.text ?? '')}),
  });
  if (deps.roster && deps.rosterSync) {
    registerRosterAgentTools({tools, roster: deps.roster, rosterSync: deps.rosterSync, mcpSync});
  }
}

function toSafeLlmName(name: string, used: Set<string>): string {
  let candidate = name.replace(/[^a-zA-Z0-9_-]/g, '__').slice(0, 64) || 'tool';
  let idx = 2;
  while (used.has(candidate)) {
    const suffix = `_${idx++}`;
    candidate = `${candidate.slice(0, 64 - suffix.length)}${suffix}`;
  }
  used.add(candidate);
  return candidate;
}

export async function prepareAuthorizedLlmTools(
  tools: ToolRegistry,
  role: RoleProfile,
  mcpSync?: McpSecretSyncer,
): Promise<PreparedLlmTools> {
  if (mcpSync) {
    await Promise.race([
      mcpSync.ensureSynced().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 2500)),
    ]);
  }
  const registryNameByLlmName = new Map<string, string>();
  const used = new Set<string>();
  const declarations: LlmToolDefinition[] = [];
  const allowWrite = role.id === 'owner' || role.id === 'operator';
  if (role.id === 'guest') return {declarations, registryNameByLlmName};

  for (const tool of tools.list()) {
    if (tool.name === 'tool.dispatch') continue;
    const isSelfService = tool.name === 'roster_link_self';
    if (tool.accessLevel === 'write' && !allowWrite && !isSelfService) continue;
    const llmName = toSafeLlmName(tool.name, used);
    registryNameByLlmName.set(llmName, tool.name);
    declarations.push({
      name: llmName,
      description: tool.description,
      parameters: tool.inputSchema && typeof tool.inputSchema === 'object' ? tool.inputSchema : {type: 'object', properties: {}},
      accessLevel: tool.accessLevel,
    });
  }
  return {declarations, registryNameByLlmName};
}
