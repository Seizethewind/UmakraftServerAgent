import type {Request, Response, Router} from 'express';
import {
  buildMediaUrl,
  EMOTE_CAP_PER_EMOTION,
  EMOTE_CATEGORIES,
  EmoteCapError,
  InvalidImageError,
  isValidEmoteCategory,
  parseAndValidateImageUpload,
  type AgentProfileStore,
  type EmoteCategory,
  type MediaAttachmentService,
} from './AgentProfile/index.ts';
import {getBodyObject} from './httpStateRoutes.ts';

export function applyPublicReadCors(res: Response): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
}

export function handleAgentMediaUploadError(res: Response, err: unknown): void {
  if (err instanceof EmoteCapError) {
    res.status(409).json({ok: false, error: err.message, emotion: err.emotion});
    return;
  }
  if (err instanceof InvalidImageError) {
    res.status(err.statusCode).json({ok: false, error: err.message});
    return;
  }
  res.status(400).json({
    ok: false,
    error: err instanceof Error ? err.message : 'Failed to process uploaded image.',
  });
}

export function mountAgentProfileEmoteMediaRoutes(
  http: Router,
  agentProfile: AgentProfileStore,
  mediaService?: MediaAttachmentService,
): void {
  http.get('/agent-profile/emotes', (req: Request, res: Response) => {
    applyPublicReadCors(res);
    const rawEmotion = typeof req.query.emotion === 'string' ? req.query.emotion.trim().toLowerCase() : '';
    if (rawEmotion && !isValidEmoteCategory(rawEmotion)) {
      res.status(400).json({ok: false, error: `Unknown emotion "${rawEmotion}".`});
      return;
    }
    const filter = rawEmotion ? (rawEmotion as EmoteCategory) : undefined;
    const items = agentProfile.listEmotes(filter).map((item) => ({...item, mediaUrl: buildMediaUrl(item.id)}));
    res.json({
      ok: true,
      data: {
        items,
        countsByEmotion: agentProfile.getCountsByEmotion(),
        categories: EMOTE_CATEGORIES,
        capPerEmotion: EMOTE_CAP_PER_EMOTION,
      },
    });
  });

  http.get('/agent-profile/emotes/pick', (req: Request, res: Response) => {
    applyPublicReadCors(res);
    const rawEmotion = typeof req.query.emotion === 'string' ? req.query.emotion.trim().toLowerCase() : 'neutral';
    if (!isValidEmoteCategory(rawEmotion)) {
      res.status(400).json({ok: false, error: `Unknown emotion "${rawEmotion}".`});
      return;
    }
    const resolved = agentProfile.resolvePortraitForEmotion(rawEmotion);
    res.json({
      ok: true,
      data: {
        requestedEmotion: rawEmotion,
        matchedEmotion: resolved?.matchedEmotion ?? null,
        emoteId: resolved?.emoteId ?? null,
        mediaUrl: resolved?.mediaUrl ?? null,
        fallbackAvatarUrl: agentProfile.getEffectiveAvatarUrl(),
      },
    });
  });

  http.post('/agent-profile/emotes', (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    const rawEmotion = typeof body.emotion === 'string' ? body.emotion.trim().toLowerCase() : '';
    if (!isValidEmoteCategory(rawEmotion)) {
      res.status(400).json({ok: false, error: 'Valid "emotion" category is required.'});
      return;
    }
    try {
      const validated = parseAndValidateImageUpload(body);
      const label = typeof body.label === 'string' ? body.label : undefined;
      const source = body.source === 'ai' ? 'ai' : 'upload';
      const created = agentProfile.addEmote(rawEmotion, validated, label, source);
      res.status(201).json({
        ok: true,
        data: {...created, mediaUrl: buildMediaUrl(created.id), countsByEmotion: agentProfile.getCountsByEmotion()},
      });
    } catch (err) {
      handleAgentMediaUploadError(res, err);
    }
  });

  http.delete('/agent-profile/emotes/:id', (req, res) => {
    const deleted = agentProfile.deleteEmote(req.params.id);
    res.status(deleted ? 200 : 404).json({
      ok: deleted,
      data: {deleted, countsByEmotion: agentProfile.getCountsByEmotion()},
      ...(deleted ? {} : {error: 'Emote not found.'}),
    });
  });

  http.get('/agent-profile/media/:id', (req, res) => {
    applyPublicReadCors(res);
    const record = agentProfile.getMedia(req.params.id) ?? mediaService?.getMedia(req.params.id);
    if (!record) {
      res.status(404).json({ok: false, error: 'Media not found.'});
      return;
    }
    const binary = Buffer.from(record.dataBase64, 'base64');
    res.setHeader('Content-Type', record.mimeType);
    res.setHeader('Content-Length', String(binary.length));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(binary);
  });
}
