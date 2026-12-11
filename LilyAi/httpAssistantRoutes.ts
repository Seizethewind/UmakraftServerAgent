import type {Router} from 'express';
import type {AgentCore} from './AgentCore/index.ts';
import type {BehaviorEngine} from './Behavior/index.ts';
import {
  deleteKnowledgeFromNeon,
  syncKnowledgeUpsertNow,
  type PersistenceTracker,
} from './Database/index.ts';
import {getBodyObject} from './httpStateRoutes.ts';
import type {KnowledgeStore} from './Knowledge/index.ts';
import type {FeedbackSignal, LearningStore} from './Learning/index.ts';
import type {ModelRouter} from './ModelRouter/index.ts';
import type {PersonalityManager} from './Personality/index.ts';
import type {ChannelName} from './types.ts';

export interface LilyAiAssistantDeps {
  agent: AgentCore;
  personality: PersonalityManager;
  knowledge: KnowledgeStore;
  learning: LearningStore;
  behavior: BehaviorEngine;
  modelRouter: ModelRouter;
  persistence?: PersistenceTracker;
}

const VALID_CHANNELS = new Set<ChannelName>(['discord', 'telegram', 'http']);

export function mountLilyAiAssistantRoutes(
  http: Router,
  deps: LilyAiAssistantDeps,
): void {
  const {agent, personality, knowledge, learning, behavior, modelRouter, persistence} = deps;

  http.get('/profiles', (_req, res) => {
    res.json({
      ok: true,
      data: {activeProfileId: personality.getActiveProfileId(), profiles: personality.listProfiles()},
    });
  });

  http.post('/personality/profile', (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    const profileId = typeof body.profileId === 'string' ? body.profileId.trim() : '';
    if (!profileId) {
      res.status(400).json({ok: false, error: 'Field "profileId" is required.'});
      return;
    }
    const switched = personality.switchProfile(profileId);
    if (!switched) {
      const available = personality.listProfiles().map((p) => p.id).join(', ');
      res.status(404).json({ok: false, error: `Unknown profile "${profileId}". Available: ${available}.`});
      return;
    }
    if (typeof body.pin === 'boolean') {
      personality.setAutoSwapEnabled(!body.pin);
    }
    res.json({ok: true, data: switched, autoSwapEnabled: personality.isAutoSwapEnabled()});
  });

  http.get('/knowledge', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const documents = q.trim() ? knowledge.searchDocuments(q, 10) : knowledge.listDocuments();
    res.json({ok: true, data: {stats: knowledge.getStats(), documents}});
  });

  http.post('/knowledge', (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    if (typeof body.title !== 'string' || !body.title.trim() || typeof body.content !== 'string' || !body.content.trim()) {
      res.status(400).json({ok: false, error: 'Fields "title" and "content" are required.'});
      return;
    }
    const tags = Array.isArray(body.tags) ? body.tags.filter((t): t is string => typeof t === 'string') : undefined;
    const doc = knowledge.addDocument({
      title: body.title,
      content: body.content,
      tags,
      source: typeof body.source === 'string' ? body.source : 'http',
    });
    res.status(201).json({ok: true, data: doc});
  });

  http.patch('/knowledge/:id', async (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    const prev = knowledge.getDocument(req.params.id);
    if (!prev) {
      res.status(404).json({ok: false, error: 'Knowledge document not found.'});
      return;
    }
    const title = typeof body.title === 'string' ? body.title : undefined;
    const content = typeof body.content === 'string' ? body.content : undefined;
    const tags = Array.isArray(body.tags) ? body.tags.filter((t): t is string => typeof t === 'string') : undefined;
    const useSyncNeon = Boolean(persistence?.bundle);
    let updated;
    try {
      updated = knowledge.updateDocument(prev.id, {title, content, tags}, {skipHook: useSyncNeon});
    } catch (error) {
      res.status(400).json({ok: false, error: error instanceof Error ? error.message : 'Invalid update.'});
      return;
    }
    if (useSyncNeon && updated) {
      try {
        await syncKnowledgeUpsertNow(persistence, updated);
      } catch (error) {
        knowledge.updateDocument(prev.id, {title: prev.title, content: prev.content, tags: prev.tags}, {skipHook: true});
        res.status(502).json({ok: false, error: error instanceof Error ? error.message : 'Neon update failed.'});
        return;
      }
    }
    res.json({ok: true, data: updated});
  });

  http.delete('/knowledge/:id', async (req, res) => {
    const existing = knowledge.getDocument(req.params.id);
    if (!existing) {
      res.status(404).json({ok: false, data: {deleted: false}, error: 'Knowledge document not found.'});
      return;
    }
    const useSyncNeon = Boolean(persistence?.bundle);
    if (useSyncNeon) {
      try {
        await deleteKnowledgeFromNeon(persistence!.bundle!.db, existing.id);
      } catch (error) {
        res.status(502).json({ok: false, error: error instanceof Error ? error.message : 'Neon delete failed.'});
        return;
      }
    }
    const deleted = knowledge.removeDocument(existing.id, {skipHook: useSyncNeon});
    res.json({ok: deleted, data: {deleted}});
  });

  http.get('/learning', (_req, res) => {
    res.json({
      ok: true,
      data: {stats: learning.getStats(), preferences: learning.getAllPreferences(), feedback: learning.listFeedback()},
    });
  });

  http.post('/learning/preferences', (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    if (typeof body.key !== 'string' || !body.key.trim() || typeof body.value !== 'string' || !body.value.trim()) {
      res.status(400).json({ok: false, error: 'Fields "key" and "value" are required.'});
      return;
    }
    res.json({ok: true, data: learning.setPreference(body.key, body.value)});
  });

  http.post('/learning/feedback', (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    const signal: FeedbackSignal = body.signal === 'negative' ? 'negative' : 'positive';
    const entry = learning.recordFeedback({
      signal,
      note: typeof body.note === 'string' ? body.note : undefined,
      profileId: personality.getActiveProfileId(),
      topic: typeof body.topic === 'string' ? body.topic : 'general',
      senderId: typeof body.senderId === 'string' ? body.senderId : 'http-user',
    });
    res.status(201).json({ok: true, data: entry});
  });

  http.get('/models', (_req, res) => {
    res.json({
      ok: true,
      data: {activeProviderId: modelRouter.getActiveProviderId(), providers: modelRouter.listProviders()},
    });
  });

  http.get('/behavior', (_req, res) => {
    res.json({
      ok: true,
      data: {activeProfileId: personality.getActiveProfileId(), rules: personality.getProfile().behaviorRules, pendingConfirmations: behavior.listPending()},
    });
  });

  http.post('/confirm', async (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    const chRaw = body.channel as ChannelName | undefined;
    const channel: ChannelName = chRaw && VALID_CHANNELS.has(chRaw) ? chRaw : 'http';
    const senderId = typeof body.senderId === 'string' && body.senderId.trim() ? body.senderId.trim() : 'http-user';
    const conversationId = typeof body.conversationId === 'string' && body.conversationId.trim() ? body.conversationId.trim() : 'http-default';
    const result = await agent.processMessage({
      id: `confirm-${Date.now()}`,
      channel,
      senderId,
      conversationId,
      text: body.cancel === true ? '/cancel' : '/confirm',
      timestamp: new Date().toISOString(),
    });
    res.status(result.response.ok ? 200 : 400).json({ok: result.response.ok, data: result});
  });
}
