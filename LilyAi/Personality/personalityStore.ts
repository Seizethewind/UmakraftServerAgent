import {
  createConfinedJsonStore,
  type ConfinedJsonStore,
} from '../Memory/jsonPersistence.ts';
import {
  DEFAULT_PROFILES,
  type BuiltInProfileId,
  type PersonalityProfile,
} from './profiles.ts';

export type {PersonalityProfile, PersonalityTone, BuiltInProfileId} from './profiles.ts';

interface PersistedPersonalityState {
  activeProfileId: string;
  profiles: Record<string, PersonalityProfile>;
}

export interface PersonalityStoreOptions {
  persistDir?: string;
  initialProfileId?: string;
}

export interface PersonalityManager {
  getProfile: () => PersonalityProfile;
  getActiveProfileId: () => string;
  listProfiles: () => PersonalityProfile[];
  switchProfile: (profileId: string) => PersonalityProfile | undefined;
  updateProfile: (patch: Partial<PersonalityProfile>) => PersonalityProfile;
}

function cloneProfile(p: PersonalityProfile): PersonalityProfile {
  return {
    ...p,
    traits: [...p.traits],
    behaviorRules: [...p.behaviorRules],
  };
}

function buildDefaultState(): PersistedPersonalityState {
  return {
    activeProfileId: 'lily',
    profiles: {
      lily: cloneProfile(DEFAULT_PROFILES.lily),
      researcher: cloneProfile(DEFAULT_PROFILES.researcher),
      operator: cloneProfile(DEFAULT_PROFILES.operator),
    },
  };
}

export function createPersonalityManager(
  options: PersonalityStoreOptions | Partial<PersonalityProfile> = {},
): PersonalityManager {
  const isStoreOpts =
    'persistDir' in options || 'initialProfileId' in options;
  const persistDir = isStoreOpts
    ? (options as PersonalityStoreOptions).persistDir
    : undefined;

  const store: ConfinedJsonStore<PersistedPersonalityState> | null = persistDir
    ? createConfinedJsonStore<PersistedPersonalityState>(
        persistDir,
        'personality.json',
        buildDefaultState,
      )
    : null;

  const state: PersistedPersonalityState = store
    ? store.load()
    : buildDefaultState();

  for (const key of Object.keys(DEFAULT_PROFILES) as BuiltInProfileId[]) {
    if (!state.profiles[key]) {
      state.profiles[key] = cloneProfile(DEFAULT_PROFILES[key]);
    }
  }
  if (!state.profiles[state.activeProfileId]) {
    state.activeProfileId = 'lily';
  }
  if (!isStoreOpts && Object.keys(options).length > 0) {
    Object.assign(state.profiles[state.activeProfileId], options);
  }

  function flush(): void {
    store?.save(state);
  }

  function getProfile(): PersonalityProfile {
    return cloneProfile(state.profiles[state.activeProfileId]);
  }

  function listProfiles(): PersonalityProfile[] {
    return Object.values(state.profiles).map(cloneProfile);
  }

  function switchProfile(profileId: string): PersonalityProfile | undefined {
    const key = profileId.trim().toLowerCase();
    if (!state.profiles[key]) {
      return undefined;
    }
    state.activeProfileId = key;
    flush();
    return getProfile();
  }

  function updateProfile(patch: Partial<PersonalityProfile>): PersonalityProfile {
    const current = state.profiles[state.activeProfileId];
    state.profiles[state.activeProfileId] = {
      ...current,
      ...patch,
      id: current.id,
      name:
        typeof patch.name === 'string' && patch.name.trim()
          ? patch.name.trim()
          : current.name,
      traits: Array.isArray(patch.traits)
        ? patch.traits.filter((item): item is string => typeof item === 'string')
        : current.traits,
      behaviorRules: Array.isArray(patch.behaviorRules)
        ? patch.behaviorRules.filter((item): item is string => typeof item === 'string')
        : current.behaviorRules,
    };
    flush();
    return getProfile();
  }

  return {
    getProfile,
    getActiveProfileId: () => state.activeProfileId,
    listProfiles,
    switchProfile,
    updateProfile,
  };
}
