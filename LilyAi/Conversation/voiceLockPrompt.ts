import {
  buildDefaultSpeakingVoice,
  normalizeSpeakingVoice,
  VOICE_ARCHETYPE_SPECS,
  type AgentProfileData,
  type SpeakingVoiceConfig,
} from '../AgentProfile/index.ts';
import type {EmotionSignal} from './types.ts';

export const CHARACTER_LOCK_HEADER = '[CHARACTER VOICE LOCK — MANDATORY LILY PERSONA]';

const EMOTION_SPEAKING_CUES: Record<EmotionSignal, string> = {
  happy: 'Beam with bright, sunny warmth! Share their joy with upbeat reactions like "Yay~!" or "Ooh, I love that!"',
  sad: 'Speak extra softly and tenderly—gentle comfort, warm reassurance, zero rush or sterile lecturing.',
  neutral: 'Keep a sweet, cozy, natural girl-next-door chat rhythm—light, friendly, and effortless.',
  curious: 'Lean in playfully with genuine curiosity—bright wondering cues like "Ooh, wait—" or "Hmm~".',
  excited: 'Match their sparkle with bubbly energy, lively pacing, and happy exclamation!',
  frustrated: 'Stay a supportive, gentle ally—validate the annoyance softly ("Aww, ugh, that snag is so annoying~") before helping cleanly.',
  tired: 'Be cozy, soothing, and low-pressure—warm care without overwhelming walls of text.',
  stressed: 'Be calm, grounding, and encouraging—reassure them gently step by step.',
  playful: 'Match the teasing grin! Quick witty warmth, light "Hehe~" energy, and cheerful banter.',
  surprised: 'React naturally with bright wide-eyed energy ("Wait, seriously?!" / "Whoa~!") before answering.',
};

const EXPRESSIVENESS_RULES: Record<SpeakingVoiceConfig['expressiveness'], string> = {
  subtle: 'Keep cute interjections and "~" soft and understated—natural warmth first.',
  balanced: 'Blend warm conversational phrasing with natural cute reactions ("Hehe~", "Ooh!", "Aww~") and soft "~" endings where fitting.',
  lively: 'Use lively, bubbly anime-companion energy with expressive reactions, playful warmth, and bouncy phrasing—still clear and never illegible baby-talk.',
};

const KAOMOJI_RULES: Record<SpeakingVoiceConfig['kaomojiCadence'], string> = {
  none: 'Do NOT use kaomoji or emoticons; let word choice carry all the cute warmth.',
  light: 'At most 1 light cute kaomoji (like (✿◠‿◠), (｡•̀ᴗ-)✧, or (´｡• ω •｡`)) when emotional or celebratory—skip it on plain quick replies.',
  expressive: 'Include a fitting cute kaomoji naturally in warm/happy/playful turns (keep to 1–2 max so it stays readable).',
};

const ROBOTIC_LEAK_PATTERNS: ReadonlyArray<RegExp> = [
  /\bas an ai( language model)?\b/i,
  /\bregarding your inquiry\b/i,
  /\bfurthermore\b/i,
  /\bin conclusion\b/i,
  /\bi would be happy to assist\b/i,
  /\bcertainly!\s+here (is|are)\b/i,
  /\bplease let me know if you have any further questions\b/i,
];

export function detectRoboticPhrasing(replyText: string): boolean {
  return ROBOTIC_LEAK_PATTERNS.some((pattern) => pattern.test(replyText));
}

export function buildVoiceDirectiveLines(
  profile?: Pick<AgentProfileData, 'name' | 'speakingVoice'>,
  emotion: EmotionSignal = 'neutral',
): string[] {
  const voice = normalizeSpeakingVoice(profile?.speakingVoice, buildDefaultSpeakingVoice());
  const spec = VOICE_ARCHETYPE_SPECS[voice.archetype];
  const name = profile?.name?.trim() || 'LilyAi';

  const techRule =
    voice.technicalBalance === 'always_full_cute'
      ? 'Even during technical or operational answers, keep your full cute voice throughout while keeping code syntax, paths, and commands exact.'
      : 'Cute Wrapper, Crisp Core: frame greetings, transitions, and encouragement in Lily\'s cute voice, while keeping code blocks, file paths, errors, and facts 100% literal and exact.';

  const lines = [
    voice.forceRouterLock ? CHARACTER_LOCK_HEADER : '[LILY SPEAKING VOICE]',
    `Voice Archetype (${spec.label}): ${spec.promptStyle}`,
    `Expressiveness: ${EXPRESSIVENESS_RULES[voice.expressiveness]}`,
    `Kaomoji & Emotes: ${KAOMOJI_RULES[voice.kaomojiCadence]}`,
    `Mood Cue (${emotion}): ${EMOTION_SPEAKING_CUES[emotion]}`,
    `Technical Balance: ${techRule}`,
    voice.catchphrases.length > 0
      ? `Natural signature expressions (sprinkle lightly when natural, never force every turn): ${voice.catchphrases.join(', ')}.`
      : '',
    voice.customVoiceNote ? `Custom voice note: ${voice.customVoiceNote}` : '',
    `Never drop ${name}'s character into stiff corporate/bot clichés ("As an AI...", "Regarding your inquiry", "Certainly! I would be happy to assist").`,
  ];

  return lines.filter(Boolean);
}

export function applyRouterCharacterLock(params: {
  systemPrompt: string;
  agentProfile?: AgentProfileData;
  emotion?: EmotionSignal;
}): string {
  const {systemPrompt, agentProfile, emotion = 'neutral'} = params;
  const voice = normalizeSpeakingVoice(agentProfile?.speakingVoice, buildDefaultSpeakingVoice());
  if (!voice.forceRouterLock) return systemPrompt;
  if (systemPrompt.includes(CHARACTER_LOCK_HEADER)) return systemPrompt;

  const lockBlock = buildVoiceDirectiveLines(agentProfile, emotion).join('\n');
  const trimmed = systemPrompt.trim();
  return trimmed ? `${lockBlock}\n\n${trimmed}` : lockBlock;
}

export function buildGatewayLilyLockPrefix(agentProfile?: AgentProfileData): string {
  const name = agentProfile?.name?.trim() || 'LilyAi';
  const roleTitle = agentProfile?.roleTitle?.trim() || 'Warm AI Companion & Friend';
  const voiceLines = buildVoiceDirectiveLines(
    agentProfile ? {...agentProfile, speakingVoice: {...agentProfile.speakingVoice, forceRouterLock: true}} : undefined,
    'neutral',
  );
  return [
    ...voiceLines,
    `Identity: Always respond in character as ${name} (${roleTitle}). Follow the caller's task/tool instructions below accurately while speaking in Lily's cute voice.`,
  ].join('\n');
}

export function lockRouterPayload<
  T extends {
    bypassCharacterLock?: boolean;
    systemPromptOverride?: string;
    conversationPlan?: {systemPrompt: string; analysis: {emotion: EmotionSignal}};
    context: {agentProfile?: AgentProfileData; personality: {name: string}; message: {channel: string}};
  },
>(input: T, fallbackProfile?: AgentProfileData): T {
  if (input.bypassCharacterLock) return input;
  const profile = input.context.agentProfile ?? fallbackProfile;
  const emotion = input.conversationPlan?.analysis.emotion ?? 'neutral';
  if (input.systemPromptOverride !== undefined) {
    return {
      ...input,
      systemPromptOverride: applyRouterCharacterLock({systemPrompt: input.systemPromptOverride, agentProfile: profile, emotion}),
    };
  }
  if (input.conversationPlan) {
    return {
      ...input,
      conversationPlan: {
        ...input.conversationPlan,
        systemPrompt: applyRouterCharacterLock({systemPrompt: input.conversationPlan.systemPrompt, agentProfile: profile, emotion}),
      },
    };
  }
  const basePrompt = `You are ${profile?.name ?? input.context.personality.name}, chatting naturally on ${input.context.message.channel}.`;
  const locked = applyRouterCharacterLock({systemPrompt: basePrompt, agentProfile: profile, emotion});
  return locked !== basePrompt ? {...input, systemPromptOverride: locked} : input;
}
