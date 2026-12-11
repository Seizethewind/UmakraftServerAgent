import crypto from 'node:crypto';
import {createConfinedJsonStore, type ConfinedJsonStore} from '../Memory/jsonPersistence.ts';
import {
  applyProfilePatch,
  buildDefaultAgentProfile,
  computeCountsByEmotion,
  defaultPersistedState,
  EmoteCapError,
  readDefaultLilyAnchorImage,
} from './profileDefaults.ts';
import {normalizeSpeakingVoice} from './speakingVoice.ts';
import {
  buildMediaUrl,
  DEFAULT_LILY_AVATAR_PUBLIC_URL,
  EMOTE_CAP_PER_EMOTION,
  EMOTE_CATEGORIES,
  EMOTE_FALLBACK_MAP,
  type AgentProfileData,
  type AgentProfileStoreHooks,
  type AnchorImagePayload,
  type EmoteCategory,
  type EmotePoolItem,
  type EmoteResolution,
  type PersistedAgentProfileState,
  type StoredMediaRecord,
  type ValidatedImagePayload,
} from './types.ts';

export {buildDefaultAgentProfile, EmoteCapError};

export interface AgentProfileStore {
  hydrate: (data: Partial<PersistedAgentProfileState>) => void;
  getProfile: () => AgentProfileData;
  updateProfile: (patch: Partial<Omit<AgentProfileData, 'id' | 'updatedAt'>>) => AgentProfileData;
  setAvatar: (upload: ValidatedImagePayload) => {profile: AgentProfileData; avatarMedia: StoredMediaRecord};
  useDefaultAvatar: () => AgentProfileData;
  clearAvatar: () => AgentProfileData;
  getEffectiveAvatarUrl: () => string | null;
  getAnchorImage: () => AnchorImagePayload | null;
  listEmotes: (emotion?: EmoteCategory) => EmotePoolItem[];
  getCountsByEmotion: () => Record<EmoteCategory, number>;
  addEmote: (emotion: EmoteCategory, upload: ValidatedImagePayload, label?: string, source?: 'upload' | 'ai') => EmotePoolItem;
  deleteEmote: (id: string) => boolean;
  getMedia: (mediaId: string) => StoredMediaRecord | null;
  pickRandomEmote: (emotion: EmoteCategory, rng?: () => number) => EmoteResolution | null;
  resolvePortraitForEmotion: (emotion: EmoteCategory, rng?: () => number) => EmoteResolution | null;
  exportFullState: () => PersistedAgentProfileState;
  getStats: () => {hasAvatar: boolean; totalEmotes: number; capPerEmotion: number};
}

export function createAgentProfileStore(options: {persistDir?: string; hooks?: AgentProfileStoreHooks} = {}): AgentProfileStore {
  const store: ConfinedJsonStore<PersistedAgentProfileState> | null = options.persistDir
    ? createConfinedJsonStore<PersistedAgentProfileState>(options.persistDir, 'agent-profile.json', defaultPersistedState)
    : null;
  const state: PersistedAgentProfileState = store ? store.load() : defaultPersistedState();
  const baseProfile = buildDefaultAgentProfile();
  state.profile = {
    ...baseProfile,
    ...(state.profile ?? {}),
    speakingVoice: normalizeSpeakingVoice(state.profile?.speakingVoice, baseProfile.speakingVoice),
  };
  if (!Array.isArray(state.emotes)) state.emotes = [];

  const flush = () => store?.save(state);
  const cloneProfile = (): AgentProfileData => ({
    ...state.profile,
    traits: [...state.profile.traits],
    doRules: [...state.profile.doRules],
    dontRules: [...state.profile.dontRules],
    speakingVoice: normalizeSpeakingVoice(state.profile.speakingVoice),
  });

  function getEffectiveAvatarUrl(): string | null {
    if (state.profile.avatarMode === 'custom' && state.profile.avatarMediaId && state.avatarMedia) {
      return buildMediaUrl(state.profile.avatarMediaId);
    }
    return state.profile.avatarMode === 'default' ? DEFAULT_LILY_AVATAR_PUBLIC_URL : null;
  }

  function updateProfile(patch: Partial<Omit<AgentProfileData, 'id' | 'updatedAt'>>): AgentProfileData {
    state.profile = applyProfilePatch(state.profile, patch, Boolean(state.avatarMedia));
    flush();
    options.hooks?.onSaveProfile?.(cloneProfile(), state.avatarMedia ? {...state.avatarMedia} : null);
    return cloneProfile();
  }

  function setAvatar(upload: ValidatedImagePayload) {
    const mediaId = `avatar_${crypto.randomBytes(6).toString('hex')}`;
    state.avatarMedia = {id: mediaId, mimeType: upload.mimeType, byteSize: upload.byteSize, dataBase64: upload.dataBase64};
    state.profile = {...state.profile, avatarMediaId: mediaId, avatarMode: 'custom', updatedAt: new Date().toISOString()};
    flush();
    options.hooks?.onSaveProfile?.(cloneProfile(), {...state.avatarMedia});
    return {profile: cloneProfile(), avatarMedia: {...state.avatarMedia}};
  }

  function resetAvatarMode(mode: 'default' | 'svg'): AgentProfileData {
    state.avatarMedia = null;
    state.profile = {...state.profile, avatarMediaId: null, avatarMode: mode, updatedAt: new Date().toISOString()};
    flush();
    options.hooks?.onSaveProfile?.(cloneProfile(), null);
    return cloneProfile();
  }

  function addEmote(
    emotion: EmoteCategory,
    upload: ValidatedImagePayload,
    label?: string,
    source: 'upload' | 'ai' = 'upload',
  ): EmotePoolItem {
    const bucket = state.emotes.filter((e) => e.emotion === emotion);
    if (bucket.length >= EMOTE_CAP_PER_EMOTION) throw new EmoteCapError(emotion);
    const id = `emote_${emotion}_${crypto.randomBytes(5).toString('hex')}`;
    const record: EmotePoolItem & {dataBase64: string} = {
      id, emotion,
      label: typeof label === 'string' && label.trim() ? label.trim().slice(0, 80) : `${emotion} #${bucket.length + 1}`,
      mimeType: upload.mimeType, byteSize: upload.byteSize, source,
      createdAt: new Date().toISOString(), dataBase64: upload.dataBase64,
    };
    state.emotes.push(record);
    flush();
    options.hooks?.onAddEmote?.({...record});
    const {dataBase64: _b64, ...meta} = record;
    return meta;
  }

  function deleteEmote(id: string): boolean {
    const idx = state.emotes.findIndex((e) => e.id === id);
    if (idx === -1) return false;
    state.emotes.splice(idx, 1);
    flush();
    options.hooks?.onDeleteEmote?.(id);
    return true;
  }

  function pickRandomEmote(emotion: EmoteCategory, rng: () => number = Math.random): EmoteResolution | null {
    const tried = new Set<EmoteCategory>();
    for (const candidate of [emotion, ...(EMOTE_FALLBACK_MAP[emotion] ?? []), 'neutral'] as EmoteCategory[]) {
      if (tried.has(candidate)) continue;
      tried.add(candidate);
      const bucket = state.emotes.filter((e) => e.emotion === candidate);
      if (bucket.length > 0) {
        const chosen = bucket[Math.min(bucket.length - 1, Math.floor(rng() * bucket.length))];
        return {mediaId: chosen.id, mediaUrl: buildMediaUrl(chosen.id), matchedEmotion: candidate, emoteId: chosen.id};
      }
    }
    return null;
  }

  return {
    hydrate: (data) => {
      if (data.avatarMedia !== undefined) state.avatarMedia = data.avatarMedia;
      if (data.profile) {
        const fallbackMode = data.avatarMedia ? 'custom' : 'default';
        const defaults = buildDefaultAgentProfile();
        state.profile = {
          ...defaults,
          ...data.profile,
          avatarMode: data.profile.avatarMode ?? fallbackMode,
          speakingVoice: normalizeSpeakingVoice(data.profile.speakingVoice, defaults.speakingVoice),
        };
      }
      if (Array.isArray(data.emotes)) state.emotes = [...data.emotes];
      flush();
    },
    getProfile: cloneProfile,
    updateProfile, setAvatar,
    useDefaultAvatar: () => resetAvatarMode('default'),
    clearAvatar: () => resetAvatarMode('svg'),
    getEffectiveAvatarUrl,
    getAnchorImage: () =>
      state.profile.avatarMode === 'custom' && state.avatarMedia
        ? {source: 'custom', mimeType: state.avatarMedia.mimeType, buffer: Buffer.from(state.avatarMedia.dataBase64, 'base64')}
        : readDefaultLilyAnchorImage(),
    listEmotes: (emotion) => state.emotes.filter((e) => !emotion || e.emotion === emotion).map(({dataBase64: _b, ...m}) => m),
    getCountsByEmotion: () => computeCountsByEmotion(state.emotes, EMOTE_CATEGORIES),
    addEmote, deleteEmote,
    getMedia: (mediaId) => {
      if (state.avatarMedia?.id === mediaId) return {...state.avatarMedia};
      const f = state.emotes.find((e) => e.id === mediaId);
      return f ? {id: f.id, mimeType: f.mimeType, byteSize: f.byteSize, dataBase64: f.dataBase64} : null;
    },
    pickRandomEmote,
    resolvePortraitForEmotion: (emotion, rng = Math.random) => {
      const emote = pickRandomEmote(emotion, rng);
      if (emote) return emote;
      const url = getEffectiveAvatarUrl();
      return url ? {mediaId: state.profile.avatarMediaId ?? 'default-lily', mediaUrl: url, matchedEmotion: 'avatar', emoteId: null} : null;
    },
    exportFullState: () => ({profile: cloneProfile(), avatarMedia: state.avatarMedia ? {...state.avatarMedia} : null, emotes: state.emotes.map((e) => ({...e}))}),
    getStats: () => ({hasAvatar: Boolean(getEffectiveAvatarUrl()), totalEmotes: state.emotes.length, capPerEmotion: EMOTE_CAP_PER_EMOTION}),
  };
}
