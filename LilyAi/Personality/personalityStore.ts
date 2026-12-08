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

export interface PersonalityStoreHooks {
  onSwitchProfile?: (activeProfileId: string) => void;
  onUpdateProfile?: (profile: PersonalityProfile) => void;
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
  }) => void;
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
    'persistDir' in options || 'initialProfileId' in options || 'hooks' in options;
  const persistDir = isStoreOpts
    ? (options as PersonalityStoreOptions).persistDir
    : undefined;
  const hooks = isStoreOpts ? (options as PersonalityStoreOptions).hooks : undefined;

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

  function hydrate(data: {
    activeProfileId?: string;
    profiles?: PersonalityProfile[];
  }): void {
    for (const p of data.profiles ?? []) {
      state.profiles[p.id] = cloneProfile(p);
    }
    if (data.activeProfileId && state.profiles[data.activeProfileId]) {
      state.activeProfileId = data.activeProfileId;
    }
  }

  function switchProfile(profileId: string): PersonalityProfile | undefined {
    const key = profileId.trim().toLowerCase();
    if (!state.profiles[key]) {
      return undefined;
    }
    state.activeProfileId = key;
    flush();
    hooks?.onSwitchProfile?.(key);
    return getProfile();
  }

  function updateProfile(patch: Partial<PersonalityProfile>): PersonalityProfile {
    const current = state.profiles[state.activeProfileId];
    const nextProfile: PersonalityProfile = {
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
    state.profiles[state.activeProfileId] = nextProfile;
    flush();
    hooks?.onUpdateProfile?.(cloneProfile(nextProfile));
    return getProfile();
  }

  return {
    hydrate,
    getProfile,
    getActiveProfileId: () => state.activeProfileId,
    listProfiles,
    switchProfile,
    updateProfile,
  };
}
