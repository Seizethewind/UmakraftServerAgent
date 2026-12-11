import {
  ALL_TOOL_FOCUS_GROUPS,
  DEFAULT_PROFILES,
  type BuiltInProfileId,
  type PersonalityProfile,
  type PersonalityTone,
  type ToolFocusGroup,
} from './profiles.ts';

export type {PersonalityProfile, PersonalityTone, BuiltInProfileId, ToolFocusGroup};
export {ALL_TOOL_FOCUS_GROUPS};

export type TaskRoleMetaEntry = Pick<
  PersonalityProfile,
  'isBuiltIn' | 'enabled' | 'toolGroups' | 'triggerKeywords'
>;

export interface PersistedPersonalityState {
  activeProfileId: string;
  autoSwapEnabled: boolean;
  profiles: Record<string, PersonalityProfile>;
}

export interface PersonalityStoreHooks {
  onSwitchProfile?: (activeProfileId: string) => void;
  onUpdateProfile?: (profile: PersonalityProfile) => void;
  onDeleteProfile?: (profileId: string) => void;
  onAutoSwapChange?: (enabled: boolean) => void;
  onTaskRoleMetaChange?: (meta: Record<string, TaskRoleMetaEntry>) => void;
}

export interface PersonalityStoreOptions {
  persistDir?: string;
  initialProfileId?: string;
  hooks?: PersonalityStoreHooks;
}

export interface PersonalityManager {
  hydrate: (data: {
    activeProfileId?: string;
    profiles?: PersonalityProfile[];
    autoSwapEnabled?: boolean;
    taskRoleMeta?: Record<string, TaskRoleMetaEntry>;
  }) => void;
  getProfile: () => PersonalityProfile;
  getProfileById: (profileId: string) => PersonalityProfile | undefined;
  getActiveProfileId: () => string;
  isAutoSwapEnabled: () => boolean;
  setAutoSwapEnabled: (enabled: boolean) => boolean;
  listProfiles: () => PersonalityProfile[];
  switchProfile: (profileId: string) => PersonalityProfile | undefined;
  updateProfile: (patch: Partial<PersonalityProfile>) => PersonalityProfile;
  upsertTaskRole: (input: Partial<PersonalityProfile> & {id?: string; name: string}) => PersonalityProfile;
  deleteCustomRole: (profileId: string) => boolean;
  exportTaskRoleMeta: () => Record<string, TaskRoleMetaEntry>;
}

const VALID_GROUPS = new Set<string>(ALL_TOOL_FOCUS_GROUPS);
export const BUILTIN_ROLE_IDS = new Set<string>(Object.keys(DEFAULT_PROFILES));

export function cloneProfile(p: PersonalityProfile): PersonalityProfile {
  return {
    ...p,
    traits: [...p.traits],
    behaviorRules: [...p.behaviorRules],
    toolGroups: p.toolGroups ? [...p.toolGroups] : [],
    triggerKeywords: p.triggerKeywords ? [...p.triggerKeywords] : [],
  };
}

export function buildDefaultPersonalityState(): PersistedPersonalityState {
  return {
    activeProfileId: 'lily',
    autoSwapEnabled: true,
    profiles: Object.fromEntries(
      (Object.keys(DEFAULT_PROFILES) as BuiltInProfileId[]).map((k) => [k, cloneProfile(DEFAULT_PROFILES[k])]),
    ),
  };
}

export function normalizeRoleId(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || `role-${Date.now().toString(36)}`;
}

export function cleanToolGroups(raw?: unknown): ToolFocusGroup[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((g): g is ToolFocusGroup => typeof g === 'string' && VALID_GROUPS.has(g));
}

export function cleanStringList(raw?: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((s) => (typeof s === 'string' ? s.trim() : '')).filter(Boolean);
}
