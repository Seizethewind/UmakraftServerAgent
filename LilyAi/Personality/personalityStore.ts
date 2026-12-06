export type PersonalityTone = 'concise' | 'warm' | 'technical' | 'playful';

export interface PersonalityProfile {
  name: string;
  tone: PersonalityTone;
  greeting: string;
  signOff: string;
  traits: string[];
}

export interface PersonalityManager {
  getProfile: () => PersonalityProfile;
  updateProfile: (patch: Partial<PersonalityProfile>) => PersonalityProfile;
}

const DEFAULT_PROFILE: PersonalityProfile = {
  name: 'LilyAi',
  tone: 'concise',
  greeting: 'Hello! LilyAi Router is ready.',
  signOff: '',
  traits: ['helpful', 'modular', 'deterministic', 'direct'],
};

export function createPersonalityManager(
  initial: Partial<PersonalityProfile> = {},
): PersonalityManager {
  let profile: PersonalityProfile = {
    ...DEFAULT_PROFILE,
    ...initial,
    traits: initial.traits ? [...initial.traits] : [...DEFAULT_PROFILE.traits],
  };

  function getProfile(): PersonalityProfile {
    return {
      ...profile,
      traits: [...profile.traits],
    };
  }

  function updateProfile(patch: Partial<PersonalityProfile>): PersonalityProfile {
    profile = {
      ...profile,
      ...patch,
      name:
        typeof patch.name === 'string' && patch.name.trim()
          ? patch.name.trim()
          : profile.name,
      traits: Array.isArray(patch.traits)
        ? patch.traits.filter((item): item is string => typeof item === 'string')
        : profile.traits,
    };
    return getProfile();
  }

  return {
    getProfile,
    updateProfile,
  };
}
