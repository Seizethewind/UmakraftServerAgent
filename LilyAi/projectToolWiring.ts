import type {ToolRegistry} from '../Tools/index.ts';
import {
  normalizeMemoryCategory,
  normalizeProjectId,
  type MemoryCategory,
  type MemoryStore,
  type ProjectBlueprintStore,
  type RollingSummaryStore,
} from './Memory/index.ts';
import {isUnrestrictedRole, type RoleManager, type RoleProfile} from './Role/index.ts';

export const OPERATOR_ONLY_READ_TOOLS = new Set<string>([
  'project_blueprint_read',
  'project_memory_recall',
  'coding_history_read',
]);

export function canRoleReadProjectMemory(role: RoleProfile): boolean {
  return isUnrestrictedRole(role) || Boolean(role.allowProjectMemoryRead);
}

function registerSafe(tools: ToolRegistry, def: Parameters<ToolRegistry['register']>[0]): void {
  if (!tools.list().some((t) => t.name === def.name)) tools.register(def);
}

function isCallerOperator(roles: RoleManager | undefined, ctx: {channel: string; senderId: string; conversationId: string}): boolean {
  if (ctx.channel === 'http') return true;
  if (!roles) return false;
  const resolved = roles.resolveRole({
    id: 'tool-check',
    channel: ctx.channel as 'discord' | 'telegram' | 'http',
    senderId: ctx.senderId,
    conversationId: ctx.conversationId,
    text: '',
    timestamp: new Date().toISOString(),
  });
  return canRoleReadProjectMemory(resolved);
}

export function registerProjectMemoryTools(deps: {
  tools: ToolRegistry;
  memory: MemoryStore;
  projectMemory?: ProjectBlueprintStore;
  summaries?: RollingSummaryStore;
  roles?: RoleManager;
}): void {
  const {tools, memory, projectMemory, summaries, roles} = deps;

  registerSafe(tools, {
    name: 'project_blueprint_read',
    description: 'Read canonical Project Blueprint specs (architecture, stack, conventions, key paths) per workspace or repository.',
    accessLevel: 'read',
    source: 'local',
    inputSchema: {
      type: 'object',
      properties: {projectId: {type: 'string', description: 'Optional repository or MCP server ID. Omit to list all project blueprints.'}},
    },
    execute: async (input, ctx) => {
      if (!isCallerOperator(roles, ctx)) return {error: 'Owner or operator role required to read Project Blueprints.'};
      if (!projectMemory) return {blueprints: []};
      const pid = typeof input.projectId === 'string' && input.projectId.trim() ? normalizeProjectId(input.projectId) : '';
      if (pid) {
        const bp = projectMemory.getBlueprint(pid);
        return bp ?? {error: `No blueprint found for project "${pid}".`};
      }
      return {blueprints: projectMemory.listBlueprints()};
    },
  });

  registerSafe(tools, {
    name: 'project_memory_recall',
    description: 'Search Project Memory entries (decisions, coding fixes, architecture notes) by keyword, category, and projectId.',
    accessLevel: 'read',
    source: 'local',
    inputSchema: {
      type: 'object',
      properties: {
        query: {type: 'string', description: 'Search text.'},
        projectId: {type: 'string', description: 'Optional project workspace ID.'},
        category: {type: 'string', description: 'Optional category: telegram, discord, coding_agent, webchat, project.'},
        limit: {type: 'number', description: 'Max items (default 8).'},
      },
    },
    execute: async (input, ctx) => {
      if (!isCallerOperator(roles, ctx)) return {error: 'Owner or operator role required to read Project Memory.'};
      if (!projectMemory) return {entries: []};
      const query = typeof input.query === 'string' ? input.query : '';
      const projectId = typeof input.projectId === 'string' && input.projectId.trim() ? normalizeProjectId(input.projectId) : undefined;
      const category = typeof input.category === 'string' && input.category.trim() ? normalizeMemoryCategory(input.category) : undefined;
      const limit = typeof input.limit === 'number' ? Math.min(20, Math.max(1, input.limit)) : 8;
      return {entries: projectMemory.searchMemoryEntries({query, projectId, category, limit})};
    },
  });

  registerSafe(tools, {
    name: 'coding_history_read',
    description: 'Read recent Coding Agent run logs, verified outcomes, and decisions across MCP workspaces.',
    accessLevel: 'read',
    source: 'local',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: {type: 'string', description: 'Optional MCP workspace or repository ID.'},
        query: {type: 'string', description: 'Optional keyword filter.'},
        limit: {type: 'number', description: 'Max entries (default 6).'},
      },
    },
    execute: async (input, ctx) => {
      if (!isCallerOperator(roles, ctx)) return {error: 'Owner or operator role required to read Coding Agent history.'};
      const projectId = typeof input.projectId === 'string' && input.projectId.trim() ? normalizeProjectId(input.projectId) : undefined;
      const query = typeof input.query === 'string' ? input.query : '';
      const limit = typeof input.limit === 'number' ? Math.min(20, Math.max(1, input.limit)) : 6;
      return {
        codingRuns: projectMemory?.searchMemoryEntries({query, projectId, category: 'coding_agent', limit}) ?? [],
        codingFacts: memory.recallFacts(query, {categories: ['coding_agent'], projectId, allowOperator: true}).slice(0, limit),
      };
    },
  });

  registerSafe(tools, {
    name: 'memory_search_unified',
    description: 'Search unified memory facts and rolling summaries filtered by category (telegram, discord, coding_agent, webchat, project).',
    accessLevel: 'read',
    source: 'local',
    inputSchema: {
      type: 'object',
      properties: {
        query: {type: 'string', description: 'Keyword filter.'},
        category: {type: 'string', description: 'Optional category: telegram, discord, coding_agent, webchat, project.'},
        projectId: {type: 'string', description: 'Optional project workspace ID.'},
      },
    },
    execute: async (input, ctx) => {
      const allowOp = isCallerOperator(roles, ctx);
      const requestedCat: MemoryCategory | undefined =
        typeof input.category === 'string' && input.category.trim() ? normalizeMemoryCategory(input.category) : undefined;
      if (!allowOp && (requestedCat === 'coding_agent' || requestedCat === 'project')) {
        return {error: `Owner or operator role required to inspect "${requestedCat}" memory.`};
      }
      const query = typeof input.query === 'string' ? input.query : undefined;
      const projectId = typeof input.projectId === 'string' && input.projectId.trim() ? normalizeProjectId(input.projectId) : undefined;
      const categories = requestedCat ? [requestedCat] : allowOp ? undefined : [normalizeMemoryCategory(ctx.channel)];
      const facts = memory.recallFacts(query, {categories, projectId, senderId: allowOp ? undefined : ctx.senderId, allowOperator: allowOp});
      const summs = (summaries?.listSummaries() ?? []).filter((s) => {
        if (!allowOp && s.senderId !== ctx.senderId) return false;
        if (categories?.length && s.category && !categories.includes(s.category)) return false;
        return !query || s.summaryText.toLowerCase().includes(query.toLowerCase());
      });
      return {facts: facts.slice(0, 15), summaries: summs.slice(0, 6)};
    },
  });
}
