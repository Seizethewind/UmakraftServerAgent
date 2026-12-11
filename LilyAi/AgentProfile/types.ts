import type {PersonalityTone} from '../Personality/profiles.ts';
import type {SpeakingVoiceConfig} from './speakingVoice.ts';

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

export const EMOTE_CAP_PER_EMOTION = 10;
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const ALLOWED_IMAGE_MIMES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
] as const;

export type AllowedImageMime = (typeof ALLOWED_IMAGE_MIMES)[number];
export type AvatarMode = 'default' | 'custom' | 'svg';
export type AvatarFrame = 'circle' | 'square';

export const DEFAULT_LILY_AVATAR_PUBLIC_URL =
  '/assets/aistudio/file_0000000060188207a9e017f868786182_cfa7410c.png';

export const EMOTE_FALLBACK_MAP: Record<EmoteCategory, ReadonlyArray<EmoteCategory>> = {
  happy: ['excited', 'playful', 'neutral'],
  sad: ['tired', 'stressed', 'neutral'],
  neutral: ['happy', 'curious'],
  curious: ['surprised', 'neutral'],
  excited: ['happy', 'playful', 'neutral'],
  frustrated: ['stressed', 'sad', 'neutral'],
  tired: ['sad', 'stressed', 'neutral'],
  stressed: ['tired', 'frustrated', 'sad', 'neutral'],
  playful: ['happy', 'excited', 'neutral'],
  surprised: ['curious', 'excited', 'neutral'],
};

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
  mimeType: AllowedImageMime;
  byteSize: number;
  source: 'upload' | 'ai';
  createdAt: string;
}

export interface StoredMediaRecord {
  id: string;
  mimeType: AllowedImageMime;
  byteSize: number;
  dataBase64: string;
}

export interface AnchorImagePayload {
  source: 'default' | 'custom';
  mimeType: AllowedImageMime;
  buffer: Buffer;
}

export interface PersistedAgentProfileState {
  profile: AgentProfileData;
  avatarMedia: StoredMediaRecord | null;
  emotes: Array<EmotePoolItem & {dataBase64: string}>;
}

export interface AgentProfileStoreHooks {
  onSaveProfile?: (profile: AgentProfileData, avatarMedia: StoredMediaRecord | null) => void;
  onAddEmote?: (item: EmotePoolItem & {dataBase64: string}) => void;
  onDeleteEmote?: (id: string) => void;
}

export interface ValidatedImagePayload {
  mimeType: AllowedImageMime;
  dataBase64: string;
  byteSize: number;
}

export interface EmoteResolution {
  mediaId: string;
  mediaUrl: string;
  matchedEmotion: EmoteCategory | 'avatar';
  emoteId: string | null;
}

export interface AiEmoteDraft {
  draftId: string;
  emotion: EmoteCategory;
  label: string;
  mimeType: AllowedImageMime;
  byteSize: number;
  dataBase64: string;
  dataUrl: string;
  modelUsed: string;
}

export function isValidEmoteCategory(value: unknown): value is EmoteCategory {
  return typeof value === 'string' && (EMOTE_CATEGORIES as ReadonlyArray<string>).includes(value);
}

export function buildMediaUrl(mediaId: string): string {
  return `/api/lilyai/agent-profile/media/${encodeURIComponent(mediaId)}`;
}
