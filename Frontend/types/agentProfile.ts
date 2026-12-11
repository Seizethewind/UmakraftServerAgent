import type {PersonalityTone} from './conversation.ts';

export const EMOTE_CATEGORIES = [
  'happy',
  'sad',
  'neutral',
  'curious',
  'excited',
  'frustrated',
  'tired',
  'stressed',
  'playful',
  'surprised',
] as const;

export type EmoteCategory = (typeof EMOTE_CATEGORIES)[number];
export type AvatarMode = 'default' | 'custom' | 'svg';
export type AvatarFrame = 'circle' | 'square';

export const EMOTE_CAP_PER_EMOTION = 10;
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export const EMOTE_LABELS: Record<EmoteCategory, string> = {
  happy: 'Happy',
  sad: 'Sad',
  neutral: 'Neutral',
  curious: 'Curious',
  excited: 'Excited',
  frustrated: 'Frustrated',
  tired: 'Tired',
  stressed: 'Stressed',
  playful: 'Playful',
  surprised: 'Surprised',
};

export type VoiceArchetype = 'sweet_bubbly' | 'cozy_gentle' | 'playful_idol' | 'soft_polite';
export type ExpressivenessLevel = 'subtle' | 'balanced' | 'lively';
export type KaomojiCadence = 'none' | 'light' | 'expressive';
export type TechnicalBalanceMode = 'cute_wrapper_crisp_core' | 'always_full_cute';

export interface SpeakingVoiceConfig {
  archetype: VoiceArchetype;
  expressiveness: ExpressivenessLevel;
  kaomojiCadence: KaomojiCadence;
  technicalBalance: TechnicalBalanceMode;
  forceRouterLock: boolean;
  catchphrases: string[];
  customVoiceNote: string;
}

export interface AgentProfileData {
  id: 'lily';
  name: string;
  roleTitle: string;
  bio: string;
  appearanceLock: string;
  tone: PersonalityTone;
  traits: string[];
  doRules: string[];
  dontRules: string[];
  instructions: string;
  avatarMediaId: string | null;
  avatarMode: AvatarMode;
  avatarFrame: AvatarFrame;
  speakingVoice: SpeakingVoiceConfig;
  updatedAt: string;
}

export interface EmotePoolItem {
  id: string;
  emotion: EmoteCategory;
  label: string;
  mimeType: string;
  byteSize: number;
  mediaUrl: string;
  source: 'upload' | 'ai';
  createdAt: string;
}

export interface AgentProfileApiData {
  profile: AgentProfileData;
  avatarUrl: string | null;
  countsByEmotion: Record<EmoteCategory, number>;
  categories: ReadonlyArray<EmoteCategory>;
  capPerEmotion: number;
  maxImageBytes: number;
}

export interface EmotePoolListApiData {
  items: EmotePoolItem[];
  countsByEmotion: Record<EmoteCategory, number>;
  categories: ReadonlyArray<EmoteCategory>;
  capPerEmotion: number;
}

export interface AiEmoteDraftItem {
  draftId: string;
  emotion: EmoteCategory;
  label: string;
  mimeType: string;
  byteSize: number;
  dataBase64: string;
  dataUrl: string;
  modelUsed: string;
  saving?: boolean;
  error?: string;
}

export interface AiGeneratorStatusData {
  configured: boolean;
  baseUrlConfigured: boolean;
  defaultModel: string;
  anchorSource: 'default' | 'custom' | 'none';
  emotionCues: Record<EmoteCategory, string>;
}
