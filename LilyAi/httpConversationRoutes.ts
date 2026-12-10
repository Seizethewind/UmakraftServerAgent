import type {Router} from 'express';
import type {ConversationEngine} from './Conversation/index.ts';
import {getBodyObject} from './httpStateRoutes.ts';
import type {LearningStore} from './Learning/index.ts';
import type {RollingSummaryStore} from './Memory/index.ts';
import type {ModelRouter} from './ModelRouter/index.ts';

export interface LilyAiConversationRouteDeps {
  conversation?: ConversationEngine;
  learning: LearningStore;
  modelRouter: ModelRouter;
  summaries?: RollingSummaryStore;
}

export function mountLilyAiConversationRoutes(
  http: Router,
  deps: LilyAiConversationRouteDeps,
): void {
  const {conversation, learning, modelRouter, summaries} = deps;

  http.get('/conversation', (req, res) => {
    const conversationId =
      typeof req.query.conversationId === 'string'
        ? req.query.conversationId.trim()
        : '';
    if (!conversation) {
      res.status(503).json({ok: false, error: 'Conversation engine is not attached.'});
      return;
    }
    res.json({
      ok: true,
      data: {
        policy: conversation.getPolicy(),
        state: conversationId ? conversation.getState(conversationId) ?? null : null,
        states: conversation.listStates(),
        evaluations: learning.listEvaluations(20),
      },
    });
  });

  http.delete('/conversation/state/:conversationId', (req, res) => {
    if (!conversation) {
      res.status(503).json({ok: false, error: 'Conversation engine is not attached.'});
      return;
    }
    const cleared = conversation.clearState(req.params.conversationId);
    summaries?.clearSummary(req.params.conversationId);
    res.json({ok: true, data: {cleared}});
  });

  http.get('/conversation/policy', (_req, res) => {
    if (!conversation) {
      res.status(503).json({ok: false, error: 'Conversation engine is not attached.'});
      return;
    }
    res.json({ok: true, data: conversation.getPolicy()});
  });

  http.post('/conversation/policy', (req, res) => {
    if (!conversation) {
      res.status(503).json({ok: false, error: 'Conversation engine is not attached.'});
      return;
    }
    const body = getBodyObject(req, res);
    if (!body) return;
    const updated = conversation.updatePolicy({
      objective: typeof body.objective === 'string' ? body.objective : undefined,
      principles: Array.isArray(body.principles)
        ? body.principles.filter((p): p is string => typeof p === 'string')
        : undefined,
      avoid: Array.isArray(body.avoid)
        ? body.avoid.filter((a): a is string => typeof a === 'string')
        : undefined,
    });
    res.json({ok: true, data: updated});
  });

  http.post('/models/active', (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    const providerId =
      typeof body.providerId === 'string' ? body.providerId.trim() : '';
    if (!providerId) {
      res.status(400).json({ok: false, error: 'Field "providerId" is required.'});
      return;
    }
    const switched = modelRouter.setActiveProvider(providerId);
    if (!switched) {
      res.status(400).json({
        ok: false,
        error: `Provider "${providerId}" is unavailable or unknown.`,
      });
      return;
    }
    res.json({
      ok: true,
      data: {
        activeProviderId: modelRouter.getActiveProviderId(),
        providers: modelRouter.listProviders(),
      },
    });
  });
}
