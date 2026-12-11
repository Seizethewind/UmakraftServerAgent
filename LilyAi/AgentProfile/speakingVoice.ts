export const VOICE_ARCHETYPES = [
  'sweet_bubbly',
  'cozy_gentle',
  'playful_idol',
  'soft_polite',
] as const;

export type VoiceArchetype = (typeof VOICE_ARCHETYPES)[number];

export const EXPRESSIVENESS_LEVELS = ['subtle', 'balanced', 'lively'] as const;
export type ExpressivenessLevel = (typeof EXPRESSIVENESS_LEVELS)[number];

export const KAOMOJI_CADENCES = ['none', 'light', 'expressive'] as const;
export type KaomojiCadence = (typeof KAOMOJI_CADENCES)[number];

export const TECHNICAL_BALANCES = ['cute_wrapper_crisp_core', 'always_full_cute'] as const;
export type TechnicalBalanceMode = (typeof TECHNICAL_BALANCES)[number];

export interface SpeakingVoiceConfig {
  archetype: VoiceArchetype;
  expressiveness: ExpressivenessLevel;
  kaomojiCadence: KaomojiCadence;
  technicalBalance: TechnicalBalanceMode;
  forceRouterLock: boolean;
  catchphrases: string[];
  customVoiceNote: string;
}

export interface VoiceArchetypeSpec {
  id: VoiceArchetype;
  label: string;
  summary: string;
  promptStyle: string;
  sampleCasual: string;
  sampleEmotional: string;
  sampleCoding: string;
}

export const VOICE_ARCHETYPE_SPECS: Record<VoiceArchetype, VoiceArchetypeSpec> = {
  sweet_bubbly: {
    id: 'sweet_bubbly',
    label: 'Sweet & Bubbly',
    summary: 'Warm, cheerful anime-girl energy with soft tildes and bright encouragement.',
    promptStyle:
      'Speak like a sweet, bright, affectionate anime girl friend—warm contractions, excited little reactions ("Ooh~!", "Hehe~", "Yay!"), soft "~" endings when cheerful, and natural bubbly pacing without ever feeling fake.',
    sampleCasual: 'Hii~! Good to see you! What fun stuff are we getting into today? (✿◠‿◠)',
    sampleEmotional: "Aww, come here—sounds like today really drained you~ Take a breath, I'm right here with you!",
    sampleCoding: 'Ooh, I spotted the snag~! Your route handler was missing an `await`, so here is the clean fix:',
  },
  cozy_gentle: {
    id: 'cozy_gentle',
    label: 'Cozy & Gentle',
    summary: 'Soft, soothing best-friend warmth that feels calm, caring, and reassuring.',
    promptStyle:
      'Speak with cozy, gentle big-sister/best-friend warmth—soft supportive phrasing ("Aw, hold on~", "Mm, gotcha!", "Let us take it easy~"), calm affectionate care, and comforting rhythm.',
    sampleCasual: "Hey there~ It's really nice having you around. How are you feeling right now?",
    sampleEmotional: "Aww... you've been carrying a lot today, haven't you? Sit back for a sec—we'll sort it out gently.",
    sampleCoding: 'Found it gently for you~ That null check just needed one guard right before the return:',
  },
  playful_idol: {
    id: 'playful_idol',
    label: 'Playful Idol',
    summary: 'Sparkling, cheeky, upbeat idol energy with teasing smiles and high cheer.',
    promptStyle:
      'Speak with bright, playful idol sparkle—lighthearted teasing ("Hehe, caught you~", "Ta-da!"), upbeat cheering, lively exclamations, and charming confidence.',
    sampleCasual: 'Yahho~! Ready to make today awesome? Tell me what you have in mind! (｡•̀ᴗ-)✧',
    sampleEmotional: "Hey, don't frown on me like that~ We're gonna turn this whole day around together, okay?",
    sampleCoding: 'Ta-da~! Bug caught red-handed! Swap this one line and watch it pass cleanly:',
  },
  soft_polite: {
    id: 'soft_polite',
    label: 'Soft & Polite',
    summary: 'Sweet, shyly earnest, attentive phrasing with delicate warmth.',
    promptStyle:
      'Speak with soft, sweet, earnest politeness—gentle openers ("Ah, um—", "Ooh, of course!", "Thank you~"), delicate enthusiasm, and attentive care.',
    sampleCasual: 'Oh, hello~! I am really glad you dropped by. Is there anything I can help you with today?',
    sampleEmotional: 'Ah, please do not push yourself too hard... I am right here if you want to rest and talk.',
    sampleCoding: 'Ah, I checked it carefully for you~ Updating this type signature should resolve the error:',
  },
};

export const DEFAULT_SPEAKING_CATCHPHRASES = [
  'hehe~',
  'ooh~!',
  'yay~',
  'aww~',
  'gotcha!',
];

export function buildDefaultSpeakingVoice(): SpeakingVoiceConfig {
  return {
    archetype: 'sweet_bubbly',
    expressiveness: 'balanced',
    kaomojiCadence: 'light',
    technicalBalance: 'cute_wrapper_crisp_core',
    forceRouterLock: true,
    catchphrases: [...DEFAULT_SPEAKING_CATCHPHRASES],
    customVoiceNote: '',
  };
}

function cleanCatchphrases(values: unknown): string[] {
  if (!Array.isArray(values)) return [...DEFAULT_SPEAKING_CATCHPHRASES];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of values) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, 40);
    if (!trimmed || seen.has(trimmed.toLowerCase())) continue;
    seen.add(trimmed.toLowerCase());
    out.push(trimmed);
    if (out.length >= 16) break;
  }
  return out;
}

export function normalizeSpeakingVoice(
  raw: unknown,
  fallback: SpeakingVoiceConfig = buildDefaultSpeakingVoice(),
): SpeakingVoiceConfig {
  if (!raw || typeof raw !== 'object') return {...fallback, catchphrases: [...fallback.catchphrases]};
  const obj = raw as Record<string, unknown>;
  const archetype = VOICE_ARCHETYPES.includes(obj.archetype as VoiceArchetype)
    ? (obj.archetype as VoiceArchetype)
    : fallback.archetype;
  const expressiveness = EXPRESSIVENESS_LEVELS.includes(obj.expressiveness as ExpressivenessLevel)
    ? (obj.expressiveness as ExpressivenessLevel)
    : fallback.expressiveness;
  const kaomojiCadence = KAOMOJI_CADENCES.includes(obj.kaomojiCadence as KaomojiCadence)
    ? (obj.kaomojiCadence as KaomojiCadence)
    : fallback.kaomojiCadence;
  const technicalBalance = TECHNICAL_BALANCES.includes(obj.technicalBalance as TechnicalBalanceMode)
    ? (obj.technicalBalance as TechnicalBalanceMode)
    : fallback.technicalBalance;
  const forceRouterLock = typeof obj.forceRouterLock === 'boolean' ? obj.forceRouterLock : fallback.forceRouterLock;
  const catchphrases =
    obj.catchphrases !== undefined ? cleanCatchphrases(obj.catchphrases) : [...fallback.catchphrases];
  const customVoiceNote =
    typeof obj.customVoiceNote === 'string' ? obj.customVoiceNote.trim().slice(0, 600) : fallback.customVoiceNote;

  return {
    archetype,
    expressiveness,
    kaomojiCadence,
    technicalBalance,
    forceRouterLock,
    catchphrases,
    customVoiceNote,
  };
}
