import type {Router} from 'express';
import {
  buildMediaUrl,
  EMOTE_CAP_PER_EMOTION,
  EMOTE_CATEGORIES,
  MAX_IMAGE_BYTES,
  normalizeSpeakingVoice,
  parseAndValidateImageUpload,
  VALID_AVATAR_FRAMES,
  VALID_AVATAR_MODES,
  type AgentProfileStore,
  type AvatarFrame,
  type AvatarMode,
  type MediaAttachmentService,
} from './AgentProfile/index.ts';
import type {PersonalityManager, PersonalityTone} from './Personality/index.ts';
import {mountAgentProfileGenRoutes} from './httpAgentProfileGenRoutes.ts';
import {
  applyPublicReadCors,
  handleAgentMediaUploadError,
  mountAgentProfileEmoteMediaRoutes,
} from './httpAgentProfileMediaRoutes.ts';
import {getBodyObject} from './httpStateRoutes.ts';

const VALID_TONES = new Set<PersonalityTone>(['concise', 'warm', 'technical', 'playful']);

function sendProfilePayload(
  res: Parameters<Router['get']>[1] extends (req: infer _R, res: infer S) => void ? S : never,
  agentProfile: AgentProfileStore,
): void {
  const profile = agentProfile.getProfile();
  res.json({
    ok: true,
    data: {
      profile,
      avatarUrl: agentProfile.getEffectiveAvatarUrl(),
      countsByEmotion: agentProfile.getCountsByEmotion(),
      categories: EMOTE_CATEGORIES,
      capPerEmotion: EMOTE_CAP_PER_EMOTION,
      maxImageBytes: MAX_IMAGE_BYTES,
    },
  });
}

function syncProfileToLilyPersonality(
  personality: PersonalityManager | undefined,
  profile: ReturnType<AgentProfileStore['getProfile']>,
): void {
  if (!personality) return;
  const currentLily = personality.getProfileById('lily');
  if (!currentLily) return;
  personality.upsertTaskRole({
    ...currentLily,
    id: 'lily',
    name: profile.name,
    roleTitle: profile.roleTitle,
    tone: profile.tone,
    traits: profile.traits,
    behaviorRules: profile.doRules.length > 0 ? profile.doRules : currentLily.behaviorRules,
  });
}

export function mountLilyAiAgentProfileRoutes(
  http: Router,
  deps: {agentProfile?: AgentProfileStore; personality?: PersonalityManager; mediaService?: MediaAttachmentService},
): void {
  const {agentProfile, personality, mediaService} = deps;
  if (!agentProfile) return;

  for (const readPath of ['/agent-profile', '/agent-profile/emotes', '/agent-profile/emotes/pick', '/agent-profile/media/:id']) {
    http.options(readPath, (_req, res) => {
      applyPublicReadCors(res);
      res.status(204).end();
    });
  }

  http.get('/agent-profile', (_req, res) => {
    applyPublicReadCors(res);
    sendProfilePayload(res, agentProfile);
  });

  http.put('/agent-profile', (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    if (body.tone !== undefined && !VALID_TONES.has(body.tone as PersonalityTone)) {
      res.status(400).json({ok: false, error: 'Invalid tone.'});
      return;
    }
    if (body.avatarMode !== undefined && !VALID_AVATAR_MODES.includes(body.avatarMode as AvatarMode)) {
      res.status(400).json({ok: false, error: 'Invalid avatarMode.'});
      return;
    }
    if (body.avatarFrame !== undefined && !VALID_AVATAR_FRAMES.includes(body.avatarFrame as AvatarFrame)) {
      res.status(400).json({ok: false, error: 'Invalid avatarFrame.'});
      return;
    }
    const updated = agentProfile.updateProfile({
      name: typeof body.name === 'string' ? body.name : undefined,
      roleTitle: typeof body.roleTitle === 'string' ? body.roleTitle : undefined,
      bio: typeof body.bio === 'string' ? body.bio : undefined,
      appearanceLock: typeof body.appearanceLock === 'string' ? body.appearanceLock : undefined,
      tone: body.tone as PersonalityTone | undefined,
      traits: Array.isArray(body.traits) ? (body.traits as string[]) : undefined,
      doRules: Array.isArray(body.doRules) ? (body.doRules as string[]) : undefined,
      dontRules: Array.isArray(body.dontRules) ? (body.dontRules as string[]) : undefined,
      instructions: typeof body.instructions === 'string' ? body.instructions : undefined,
      avatarMode: body.avatarMode as AvatarMode | undefined,
      avatarFrame: body.avatarFrame as AvatarFrame | undefined,
      speakingVoice:
        body.speakingVoice && typeof body.speakingVoice === 'object'
          ? normalizeSpeakingVoice(body.speakingVoice, agentProfile.getProfile().speakingVoice)
          : undefined,
    });
    syncProfileToLilyPersonality(personality, updated);
    sendProfilePayload(res, agentProfile);
  });

  http.post('/agent-profile/avatar', (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    try {
      const validated = parseAndValidateImageUpload(body);
      const saved = agentProfile.setAvatar(validated);
      res.status(201).json({
        ok: true,
        data: {
          profile: saved.profile,
          avatarUrl: buildMediaUrl(saved.avatarMedia.id),
          mimeType: saved.avatarMedia.mimeType,
          byteSize: saved.avatarMedia.byteSize,
        },
      });
    } catch (err) {
      handleAgentMediaUploadError(res, err);
    }
  });

  http.post('/agent-profile/avatar/default', (_req, res) => {
    agentProfile.useDefaultAvatar();
    sendProfilePayload(res, agentProfile);
  });

  http.delete('/agent-profile/avatar', (_req, res) => {
    const updated = agentProfile.clearAvatar();
    res.json({ok: true, data: {profile: updated, avatarUrl: null}});
  });

  mountAgentProfileGenRoutes(http, agentProfile);
  mountAgentProfileEmoteMediaRoutes(http, agentProfile, mediaService);
}
