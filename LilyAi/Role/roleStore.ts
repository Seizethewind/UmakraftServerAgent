import type {CapabilityKind, NormalizedMessage} from '../types.ts';

export type RoleId = 'owner' | 'operator' | 'assistant' | 'guest';

export interface RoleProfile {
  id: RoleId;
  description: string;
  allowedCapabilities: ReadonlyArray<CapabilityKind>;
  canMutateState: boolean;
  allowProjectMemoryRead?: boolean;
}

export interface RoleManagerOptions {
  ownerIds?: string[];
  operatorIds?: string[];
  ownerIdsEnvVar?: string;
  operatorIdsEnvVar?: string;
}

export interface RoleManager {
  resolveRole: (message: NormalizedMessage) => RoleProfile;
  canInvoke: (role: RoleProfile, kind: CapabilityKind) => boolean;
  listRoles: () => ReadonlyArray<RoleProfile>;
}

const DEFAULT_ROLES: Record<RoleId, RoleProfile> = {
  owner: {
    id: 'owner',
    description: 'Full access across tools, MCP, Discord, Telegram, memory, and tasks.',
    allowedCapabilities: ['tool', 'mcp', 'discord', 'telegram'],
    canMutateState: true,
    allowProjectMemoryRead: true,
  },
  operator: {
    id: 'operator',
    description: 'Operational control across tools, MCP, Discord, and Telegram.',
    allowedCapabilities: ['tool', 'mcp', 'discord', 'telegram'],
    canMutateState: true,
    allowProjectMemoryRead: true,
  },
  assistant: {
    id: 'assistant',
    description: 'Standard assistant role with read/tool access.',
    allowedCapabilities: ['tool', 'mcp'],
    canMutateState: false,
    allowProjectMemoryRead: false,
  },
  guest: {
    id: 'guest',
    description: 'Read-only conversational role without privileged capability dispatch.',
    allowedCapabilities: [],
    canMutateState: false,
  },
};

function parseEnvIdList(envVar?: string): string[] {
  if (!envVar) return [];
  const raw = process.env[envVar] ?? '';
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function createRoleManager(
  options: RoleManagerOptions = {},
): RoleManager {
  const staticOwners = options.ownerIds ?? [];
  const staticOperators = options.operatorIds ?? [];

  function resolveRole(message: NormalizedMessage): RoleProfile {
    if (message.channel === 'http') {
      return DEFAULT_ROLES.owner;
    }
    const ownerSet = new Set([
      ...staticOwners,
      ...parseEnvIdList(options.ownerIdsEnvVar),
      ...parseEnvIdList('DISCORD_OWNER_IDS'),
    ]);
    const operatorSet = new Set([
      ...staticOperators,
      ...parseEnvIdList(options.operatorIdsEnvVar),
    ]);
    if (ownerSet.has(message.senderId)) {
      return DEFAULT_ROLES.owner;
    }
    if (operatorSet.has(message.senderId)) {
      return DEFAULT_ROLES.operator;
    }
    if (message.channel === 'telegram' || message.channel === 'discord') {
      return DEFAULT_ROLES.assistant;
    }
    return DEFAULT_ROLES.guest;
  }

  function canInvoke(role: RoleProfile, kind: CapabilityKind): boolean {
    return role.allowedCapabilities.includes(kind);
  }

  function listRoles(): ReadonlyArray<RoleProfile> {
    return Object.values(DEFAULT_ROLES);
  }

  return {
    resolveRole,
    canInvoke,
    listRoles,
  };
}
