import type {Router} from 'express';
import {
  EMOTION_EXPRESSION_CUES,
  generateAnchoredEmoteDraft,
  getImageGeneratorConfigStatus,
  isValidEmoteCategory,
  type AgentProfileStore,
  type AiEmoteDraft,
  type EmoteCategory,
} from './AgentProfile/index.ts';
import {getBodyObject} from './httpStateRoutes.ts';

export function mountAgentProfileGenRoutes(
  http: Router,
  agentProfile: AgentProfileStore,
): void {
  http.get('/agent-profile/emotes/generate/status', (_req, res) => {
    const cfg = getImageGeneratorConfigStatus();
    const anchor = agentProfile.getAnchorImage();
    res.json({
      ok: true,
      data: {
        ...cfg,
        anchorSource: anchor?.source ?? 'none',
        emotionCues: EMOTION_EXPRESSION_CUES,
      },
    });
  });

  http.post('/agent-profile/emotes/generate', async (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;

    const targets: EmoteCategory[] = [];
    if (Array.isArray(body.emotions)) {
      const seen = new Set<EmoteCategory>();
      for (const raw of body.emotions) {
        if (typeof raw !== 'string') continue;
        const clean = raw.trim().toLowerCase();
        if (isValidEmoteCategory(clean) && !seen.has(clean)) {
          seen.add(clean);
          targets.push(clean);
          if (targets.length >= 10) break;
        }
      }
    } else if (typeof body.emotion === 'string') {
      const clean = body.emotion.trim().toLowerCase();
      if (isValidEmoteCategory(clean)) {
        const count = Math.min(3, Math.max(1, Math.floor(Number(body.count ?? 1) || 1)));
        for (let i = 0; i < count; i += 1) targets.push(clean);
      }
    }

    if (targets.length === 0) {
      res.status(400).json({ok: false, error: 'Provide a valid "emotion" or "emotions" list.'});
      return;
    }

    const customCue = typeof body.customCue === 'string' ? body.customCue.trim().slice(0, 600) : undefined;
    const modelOverride = typeof body.modelOverride === 'string' ? body.modelOverride.trim().slice(0, 120) : undefined;
    const profile = agentProfile.getProfile();
    const anchor = agentProfile.getAnchorImage();

    const drafts: AiEmoteDraft[] = [];
    const failures: Array<{emotion: EmoteCategory; error: string}> = [];

    for (const emotion of targets) {
      try {
        const draft = await generateAnchoredEmoteDraft({
          emotion,
          appearanceLock: profile.appearanceLock,
          customCue,
          modelOverride,
          anchor,
        });
        drafts.push(draft);
      } catch (err) {
        failures.push({
          emotion,
          error: err instanceof Error ? err.message : 'Image generation failed.',
        });
      }
    }

    if (drafts.length === 0) {
      res.status(502).json({
        ok: false,
        error: failures[0]?.error ?? 'Image generation failed.',
        data: {drafts: [], failures, anchorSource: anchor?.source ?? 'none'},
      });
      return;
    }

    res.json({
      ok: true,
      data: {
        drafts,
        failures,
        anchorSource: anchor?.source ?? 'none',
        modelUsed: drafts[0]?.modelUsed ?? getImageGeneratorConfigStatus().defaultModel,
      },
    });
  });
}
