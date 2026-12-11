import {createConfinedJsonStore, type ConfinedJsonStore} from '../Memory/jsonPersistence.ts';
import type {CapabilityKind, NormalizedMessage} from '../types.ts';

export type RoleId = 'auto' | 'owner' | 'operator' | 'assistant' | 'guest';
export type RolePermissionMode = 'auto' | 'strict';

export interface RoleProfile {
  id: RoleId;
  description: string;
  allowedCapabilities: ReadonlyArray<CapabilityKind>;
  canMutateState: boolean;
  allowProjectMemoryRead?: boolean;
  unrestricted?: boolean;
}

export interface RoleManagerOptions {
  ownerIds?: string[];
  operatorIds?: string[];
  ownerIdsEnvVar?: string;
  operatorIdsEnvVar?: string;
  permissionMode?: RolePermissionMode;
  persistDir?: string;
  onPermissionModeChange?: (mode: RolePermissionMode) => void;
}

export interface RoleManager {
  resolveRole: (message: NormalizedMessage) => RoleProfile;
  canInvoke: (role: RoleProfile, kind: CapabilityKind) => boolean;
  listRoles: () => ReadonlyArray<RoleProfile>;
  getPermissionMode: () => RolePermissionMode;
  setPermissionMode: (mode: RolePermissionMode) => RolePermissionMode;
  hydratePermissionMode: (mode?: RolePermissionMode) => void;
}

export function isUnrestrictedRole(role: RoleProfile | undefined): boolean {
  return Boolean(role && (role.unrestricted || role.id === 'auto' || role.id === 'owner' || role.id === 'operator'));
}

const DEFAULT_ROLES: Record<RoleId, RoleProfile> = {
  auto: {
    id: 'auto',
    description: 'Auto permission mode with unrestricted tool, MCP, channel, and role access.',
    allowedCapabilities: ['tool', 'mcp', 'discord', 'telegram'],
    canMutateState: true,
    allowProjectMemoryRead: true,
    unrestricted: true,
  },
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
  const initialMode: RolePermissionMode = options.permissionMode === 'strict' ? 'strict' : 'auto';
  const store: ConfinedJsonStore<{permissionMode: RolePermissionMode}> | null = options.persistDir
    ? createConfinedJsonStore<{permissionMode: RolePermissionMode}>(options.persistDir, 'role-permissions.json', () => ({permissionMode: initialMode}))
    : null;
  let permissionMode: RolePermissionMode = store
    ? (store.load().permissionMode === 'strict' ? 'strict' : 'auto')
    : initialMode;

  function resolveRole(message: NormalizedMessage): RoleProfile {
    if (permissionMode === 'auto') {
      return DEFAULT_ROLES.auto;
    }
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
    if (permissionMode === 'auto' || role.unrestricted) return true;
    return role.allowedCapabilities.includes(kind);
  }

  function listRoles(): ReadonlyArray<RoleProfile> {
    return Object.values(DEFAULT_ROLES);
  }

  function getPermissionMode(): RolePermissionMode {
    return permissionMode;
  }

  function setPermissionMode(mode: RolePermissionMode): RolePermissionMode {
    permissionMode = mode === 'strict' ? 'strict' : 'auto';
    store?.save({permissionMode});
    options.onPermissionModeChange?.(permissionMode);
    return permissionMode;
  }

  function hydratePermissionMode(mode?: RolePermissionMode): void {
    if (mode === 'auto' || mode === 'strict') {
      permissionMode = mode;
      store?.save({permissionMode});
    }
  }

  return {
    resolveRole,
    canInvoke,
    listRoles,
    getPermissionMode,
    setPermissionMode,
    hydratePermissionMode,
  };
}
