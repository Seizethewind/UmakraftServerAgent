import {createConfinedJsonStore, type ConfinedJsonStore} from '../Memory/jsonPersistence.ts';
import {
  BUILTIN_ROLE_IDS,
  buildDefaultPersonalityState,
  cleanStringList,
  cleanToolGroups,
  cloneProfile,
  normalizeRoleId,
  type PersistedPersonalityState,
  type PersonalityManager,
  type PersonalityStoreOptions,
  type TaskRoleMetaEntry,
} from './personalityTypes.ts';
import {DEFAULT_PROFILES, type BuiltInProfileId, type PersonalityProfile} from './profiles.ts';

export type {
  BuiltInProfileId,
  PersonalityManager,
  PersonalityProfile,
  PersonalityStoreHooks,
  PersonalityStoreOptions,
  PersonalityTone,
  TaskRoleMetaEntry,
  ToolFocusGroup,
} from './personalityTypes.ts';
export {ALL_TOOL_FOCUS_GROUPS} from './profiles.ts';

export function createPersonalityManager(options: PersonalityStoreOptions | Partial<PersonalityProfile> = {}): PersonalityManager {
  const isStoreOpts = 'persistDir' in options || 'initialProfileId' in options || 'hooks' in options;
  const persistDir = isStoreOpts ? (options as PersonalityStoreOptions).persistDir : undefined;
  const hooks = isStoreOpts ? (options as PersonalityStoreOptions).hooks : undefined;

  const store: ConfinedJsonStore<PersistedPersonalityState> | null = persistDir
    ? createConfinedJsonStore<PersistedPersonalityState>(persistDir, 'personality.json', buildDefaultPersonalityState)
    : null;
  const state: PersistedPersonalityState = store ? store.load() : buildDefaultPersonalityState();
  if (typeof state.autoSwapEnabled !== 'boolean') state.autoSwapEnabled = true;

  for (const key of Object.keys(DEFAULT_PROFILES) as BuiltInProfileId[]) {
    const def = DEFAULT_PROFILES[key];
    const existing = state.profiles[key];
    state.profiles[key] = existing
      ? {
          ...cloneProfile(def),
          ...cloneProfile(existing),
          isBuiltIn: true,
          enabled: existing.enabled ?? true,
          toolGroups: existing.toolGroups?.length ? existing.toolGroups : [...(def.toolGroups ?? [])],
          triggerKeywords: existing.triggerKeywords ?? [...(def.triggerKeywords ?? [])],
        }
      : cloneProfile(def);
  }
  if (!state.profiles[state.activeProfileId]) state.activeProfileId = 'lily';
  if (!isStoreOpts && Object.keys(options).length > 0) Object.assign(state.profiles[state.activeProfileId], options);

  const flush = () => store?.save(state);

  function exportTaskRoleMeta(): Record<string, TaskRoleMetaEntry> {
    const out: Record<string, TaskRoleMetaEntry> = {};
    for (const [id, p] of Object.entries(state.profiles)) {
      out[id] = {
        isBuiltIn: Boolean(p.isBuiltIn ?? BUILTIN_ROLE_IDS.has(id)),
        enabled: p.enabled ?? true,
        toolGroups: p.toolGroups ?? [],
        triggerKeywords: p.triggerKeywords ?? [],
      };
    }
    return out;
  }

  function hydrate(data: {
    activeProfileId?: string;
    profiles?: PersonalityProfile[];
    autoSwapEnabled?: boolean;
    taskRoleMeta?: Record<string, TaskRoleMetaEntry>;
  }): void {
    for (const p of data.profiles ?? []) {
      const meta = data.taskRoleMeta?.[p.id];
      const def = DEFAULT_PROFILES[p.id as BuiltInProfileId];
      state.profiles[p.id] = {
        ...cloneProfile(p),
        isBuiltIn: meta?.isBuiltIn ?? p.isBuiltIn ?? BUILTIN_ROLE_IDS.has(p.id),
        enabled: meta?.enabled ?? p.enabled ?? true,
        toolGroups: meta?.toolGroups ?? p.toolGroups ?? def?.toolGroups ?? [],
        triggerKeywords: meta?.triggerKeywords ?? p.triggerKeywords ?? def?.triggerKeywords ?? [],
      };
    }
    if (typeof data.autoSwapEnabled === 'boolean') state.autoSwapEnabled = data.autoSwapEnabled;
    if (data.activeProfileId && state.profiles[data.activeProfileId]) state.activeProfileId = data.activeProfileId;
  }

  function upsertTaskRole(input: Partial<PersonalityProfile> & {id?: string; name: string}): PersonalityProfile {
    const id = normalizeRoleId(input.id?.trim() || input.name);
    const prev = state.profiles[id];
    const isBuiltIn = prev?.isBuiltIn ?? BUILTIN_ROLE_IDS.has(id);
    const next: PersonalityProfile = {
      id,
      name: input.name.trim() || prev?.name || id,
      roleTitle: (input.roleTitle ?? prev?.roleTitle ?? 'Specialist Assistant').trim(),
      tone: input.tone ?? prev?.tone ?? 'technical',
      greeting: (input.greeting ?? prev?.greeting ?? `${input.name.trim()} mode active.`).trim(),
      signOff: (input.signOff ?? prev?.signOff ?? '').trim(),
      traits: input.traits !== undefined ? cleanStringList(input.traits) : (prev?.traits ?? ['focused']),
      behaviorRules: input.behaviorRules !== undefined ? cleanStringList(input.behaviorRules) : (prev?.behaviorRules ?? []),
      isBuiltIn,
      enabled: typeof input.enabled === 'boolean' ? input.enabled : (prev?.enabled ?? true),
      toolGroups: input.toolGroups !== undefined ? cleanToolGroups(input.toolGroups) : (prev?.toolGroups ?? ['memory', 'knowledge']),
      triggerKeywords:
        input.triggerKeywords !== undefined
          ? cleanStringList(input.triggerKeywords).map((s) => s.toLowerCase())
          : (prev?.triggerKeywords ?? []),
    };
    state.profiles[id] = next;
    flush();
    hooks?.onUpdateProfile?.(cloneProfile(next));
    hooks?.onTaskRoleMetaChange?.(exportTaskRoleMeta());
    return cloneProfile(next);
  }

  function deleteCustomRole(profileId: string): boolean {
    const key = normalizeRoleId(profileId);
    const target = state.profiles[key];
    if (!target || target.isBuiltIn || BUILTIN_ROLE_IDS.has(key)) return false;
    delete state.profiles[key];
    if (state.activeProfileId === key) state.activeProfileId = 'lily';
    flush();
    hooks?.onDeleteProfile?.(key);
    hooks?.onTaskRoleMetaChange?.(exportTaskRoleMeta());
    return true;
  }

  function switchProfile(profileId: string): PersonalityProfile | undefined {
    const key = profileId.trim().toLowerCase();
    if (!state.profiles[key]) return undefined;
    state.activeProfileId = key;
    flush();
    hooks?.onSwitchProfile?.(key);
    return cloneProfile(state.profiles[key]);
  }

  function updateProfile(patch: Partial<PersonalityProfile>): PersonalityProfile {
    const targetId = typeof patch.id === 'string' && state.profiles[patch.id] ? patch.id : state.activeProfileId;
    const current = state.profiles[targetId];
    return upsertTaskRole({
      ...current,
      ...patch,
      id: targetId,
      name: typeof patch.name === 'string' && patch.name.trim() ? patch.name : current.name,
    });
  }

  return {
    hydrate,
    getProfile: () => cloneProfile(state.profiles[state.activeProfileId]),
    getProfileById: (id: string) => {
      const p = state.profiles[id.trim().toLowerCase()];
      return p ? cloneProfile(p) : undefined;
    },
    getActiveProfileId: () => state.activeProfileId,
    isAutoSwapEnabled: () => state.autoSwapEnabled,
    setAutoSwapEnabled: (enabled: boolean) => {
      state.autoSwapEnabled = Boolean(enabled);
      flush();
      hooks?.onAutoSwapChange?.(state.autoSwapEnabled);
      return state.autoSwapEnabled;
    },
    listProfiles: () => Object.values(state.profiles).map(cloneProfile),
    switchProfile,
    updateProfile,
    upsertTaskRole,
    deleteCustomRole,
    exportTaskRoleMeta,
  };
}
