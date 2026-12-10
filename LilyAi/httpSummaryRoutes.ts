import type {Router} from 'express';
import {getBodyObject} from './httpStateRoutes.ts';
import {
  summarizeOverflowTurns,
  type MemoryStore,
  type RollingSummaryStore,
} from './Memory/index.ts';
import type {ModelRouter} from './ModelRouter/index.ts';

export interface LilyAiSummaryRouteDeps {
  summaries?: RollingSummaryStore;
  memory: MemoryStore;
  modelRouter: ModelRouter;
}

const DEFAULT_CONVERSATION_ID = 'workspace-http';
const DEFAULT_SENDER_ID = 'workspace-user';

function readParam(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

export function mountLilyAiSummaryRoutes(
  http: Router,
  deps: LilyAiSummaryRouteDeps,
): void {
  const {summaries, memory, modelRouter} = deps;

  http.get('/memory/summary', (req, res) => {
    if (!summaries) {
      res.status(503).json({ok: false, error: 'Summary store is unavailable.'});
      return;
    }
    const conversationId = readParam(req.query.conversationId, DEFAULT_CONVERSATION_ID);
    const senderId = readParam(req.query.senderId, DEFAULT_SENDER_ID);
    const summary = summaries.getSummary(conversationId, senderId) ?? null;
    const totalTurns = memory.getRecentTurns(conversationId, 200, senderId).length;
    res.json({
      ok: true,
      data: {
        conversationId,
        senderId,
        totalTurns,
        summary,
      },
    });
  });

  http.post('/memory/summary', async (req, res) => {
    if (!summaries) {
      res.status(503).json({ok: false, error: 'Summary store is unavailable.'});
      return;
    }
    const body = getBodyObject(req, res);
    if (!body) return;
    const conversationId = readParam(body.conversationId, DEFAULT_CONVERSATION_ID);
    const senderId = readParam(body.senderId, DEFAULT_SENDER_ID);
    const summary = await summarizeOverflowTurns({
      summaries,
      memory,
      modelRouter,
      conversationId,
      senderId,
      force: true,
    });
    const totalTurns = memory.getRecentTurns(conversationId, 200, senderId).length;
    res.json({
      ok: true,
      data: {
        conversationId,
        senderId,
        totalTurns,
        summary: summary ?? null,
      },
    });
  });

  http.delete('/memory/summary', (req, res) => {
    if (!summaries) {
      res.status(503).json({ok: false, error: 'Summary store is unavailable.'});
      return;
    }
    const conversationId = readParam(req.query.conversationId, DEFAULT_CONVERSATION_ID);
    const senderId =
      typeof req.query.senderId === 'string' && req.query.senderId.trim()
        ? req.query.senderId.trim()
        : undefined;
    summaries.clearSummary(conversationId, senderId);
    res.json({ok: true, data: {cleared: true, conversationId, senderId: senderId ?? null}});
  });
}
