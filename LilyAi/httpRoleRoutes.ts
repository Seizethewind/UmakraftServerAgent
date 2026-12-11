import type {Router} from 'express';
import {getBodyObject} from './httpStateRoutes.ts';
import {
  resolveTaskRoleForTurn,
  type PersonalityManager,
  type PersonalityTone,
  type ToolFocusGroup,
} from './Personality/index.ts';
import type {RoleManager} from './Role/index.ts';
import type {TopicClassifier} from './Topic/index.ts';

export interface LilyAiRoleRoutesDeps {
  personality: PersonalityManager;
  topics: TopicClassifier;
  roles?: RoleManager;
}

const VALID_TONES = new Set<PersonalityTone>(['concise', 'warm', 'technical', 'playful']);

function parseStringArray(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.filter((v): v is string => typeof v === 'string').map((s) => s.trim()).filter(Boolean);
}

export function mountLilyAiRoleRoutes(http: Router, deps: LilyAiRoleRoutesDeps): void {
  const {personality, topics, roles} = deps;

  http.get('/roles/task', (_req, res) => {
    res.json({
      ok: true,
      data: {
        autoSwapEnabled: personality.isAutoSwapEnabled(),
        permissionMode: roles?.getPermissionMode() ?? 'auto',
        activeProfileId: personality.getActiveProfileId(),
        profiles: personality.listProfiles(),
      },
    });
  });

  http.post('/roles/permission', (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    const mode = body.mode === 'strict' ? 'strict' : body.mode === 'auto' ? 'auto' : null;
    if (!mode) {
      res.status(400).json({ok: false, error: 'Field "mode" must be "auto" or "strict".'});
      return;
    }
    const permissionMode = roles ? roles.setPermissionMode(mode) : mode;
    res.json({ok: true, data: {permissionMode}});
  });

  http.post('/roles/task/auto', (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    if (typeof body.enabled !== 'boolean') {
      res.status(400).json({ok: false, error: 'Field "enabled" (boolean) is required.'});
      return;
    }
    const autoSwapEnabled = personality.setAutoSwapEnabled(body.enabled);
    if (autoSwapEnabled && personality.getActiveProfileId() !== 'lily') {
      personality.switchProfile('lily');
    }
    res.json({
      ok: true,
      data: {
        autoSwapEnabled,
        activeProfileId: personality.getActiveProfileId(),
      },
    });
  });

  http.post('/roles/task', (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) {
      res.status(400).json({ok: false, error: 'Field "name" is required.'});
      return;
    }
    const toneRaw = typeof body.tone === 'string' ? body.tone.trim().toLowerCase() : '';
    const tone = VALID_TONES.has(toneRaw as PersonalityTone) ? (toneRaw as PersonalityTone) : undefined;
    const saved = personality.upsertTaskRole({
      id: typeof body.id === 'string' && body.id.trim() ? body.id.trim() : undefined,
      name,
      roleTitle: typeof body.roleTitle === 'string' ? body.roleTitle : undefined,
      tone,
      greeting: typeof body.greeting === 'string' ? body.greeting : undefined,
      signOff: typeof body.signOff === 'string' ? body.signOff : undefined,
      traits: parseStringArray(body.traits),
      behaviorRules: parseStringArray(body.behaviorRules),
      enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
      toolGroups: parseStringArray(body.toolGroups) as ToolFocusGroup[] | undefined,
      triggerKeywords: parseStringArray(body.triggerKeywords),
    });
    res.json({ok: true, data: saved});
  });

  http.delete('/roles/task/:id', (req, res) => {
    const id = req.params.id.trim();
    const existing = personality.getProfileById(id);
    if (!existing) {
      res.status(404).json({ok: false, error: `Task role "${id}" not found.`});
      return;
    }
    if (existing.isBuiltIn) {
      res.status(400).json({ok: false, error: 'Built-in roles cannot be deleted; disable them instead.'});
      return;
    }
    const deleted = personality.deleteCustomRole(id);
    res.json({ok: deleted, data: {deleted, id}});
  });

  http.post('/roles/task/simulate', (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) {
      res.status(400).json({ok: false, error: 'Field "text" is required.'});
      return;
    }
    const topicMatch = topics.classify({
      id: `sim-${Date.now()}`,
      channel: 'http',
      senderId: 'simulator',
      conversationId: 'simulator',
      text,
      timestamp: new Date().toISOString(),
    });
    const resolution = resolveTaskRoleForTurn({
      messageText: text,
      topic: topicMatch,
      profiles: personality.listProfiles(),
      defaultProfileId: personality.getActiveProfileId(),
      autoSwapEnabled: personality.isAutoSwapEnabled(),
    });
    res.json({
      ok: true,
      data: {
        ...resolution,
        topic: topicMatch.topic,
        focusToolGroups: resolution.profile.toolGroups ?? [],
      },
    });
  });
}
