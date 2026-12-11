import type {Router} from 'express';
import {
  probeEmbeddingStatus,
  type LocalSnapshotReaders,
  type PersistenceTracker,
  type UsageLogStore,
} from './Database/index.ts';
import type {LearningStore} from './Learning/index.ts';
import {normalizeMemoryCategory, normalizeProjectId, type MemoryStore} from './Memory/index.ts';
import type {ModelRouter} from './ModelRouter/index.ts';

export interface LilyAiPersistenceRouteDeps {
  persistence?: PersistenceTracker;
  usageLogs?: UsageLogStore;
  modelRouter?: ModelRouter;
  localSnapshotReaders?: LocalSnapshotReaders;
  memory: MemoryStore;
  learning: LearningStore;
}

function clampInt(raw: unknown, fallback: number, min: number, max: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(num)));
}

export function mountLilyAiPersistenceRoutes(
  http: Router,
  deps: LilyAiPersistenceRouteDeps,
): void {
  const {persistence, usageLogs, modelRouter, localSnapshotReaders, memory, learning} = deps;
  if (!persistence || !localSnapshotReaders) {
    return;
  }

  http.get('/monitor/live', (_req, res) => {
    const live = modelRouter?.getLiveState() ?? {
      working: false,
      activeCount: 0,
      startedAt: null,
      providerId: 'deterministic',
      modelName: 'lilyai-deterministic-router-v1',
      lastEvent: null,
    };
    const summary = usageLogs?.getSummary() ?? {
      historySince: null,
      windows: {
        lifetime: {totalTokens: 0, readTokens: 0, writtenTokens: 0, calls: 0},
        today: {totalTokens: 0, readTokens: 0, writtenTokens: 0, calls: 0},
        thisWeek: {totalTokens: 0, readTokens: 0, writtenTokens: 0, calls: 0},
        thisMonth: {totalTokens: 0, readTokens: 0, writtenTokens: 0, calls: 0},
        thisYear: {totalTokens: 0, readTokens: 0, writtenTokens: 0, calls: 0},
      },
      series: {day: [], week: [], month: [], year: []},
    };
    res.json({
      ok: true,
      data: {
        live,
        summary,
        driver: persistence.getMode(),
        updatedAt: new Date().toISOString(),
      },
    });
  });

  http.get('/persistence/status', async (_req, res) => {
    try {
      const status = await persistence.getStatus(localSnapshotReaders);
      res.json({ok: true, data: status});
    } catch (error) {
      res.status(500).json({
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : 'Unable to load persistence status.',
      });
    }
  });

  http.post('/persistence/probe-embedding', async (_req, res) => {
    try {
      const report = await probeEmbeddingStatus();
      res.json({ok: true, data: report});
    } catch (error) {
      res.status(500).json({
        ok: false,
        error:
          error instanceof Error ? error.message : 'Embedding probe failed.',
      });
    }
  });

  http.get('/persistence/search', async (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const limit = clampInt(req.query.limit, 10, 1, 30);
    const cat = typeof req.query.category === 'string' && req.query.category.trim() && req.query.category !== 'all'
      ? [normalizeMemoryCategory(req.query.category)]
      : undefined;
    const pid = typeof req.query.projectId === 'string' && req.query.projectId.trim() && req.query.projectId !== 'all'
      ? normalizeProjectId(req.query.projectId)
      : undefined;
    if (!query) {
      res.status(400).json({ok: false, error: 'Query parameter "q" is required.'});
      return;
    }
    try {
      const result = await persistence.hybridSearch(
        query,
        limit,
        localSnapshotReaders,
        cat || pid ? {categories: cat, projectId: pid} : undefined,
      );
      res.json({ok: true, data: result});
    } catch (error) {
      res.status(500).json({
        ok: false,
        error:
          error instanceof Error ? error.message : 'Hybrid search failed.',
      });
    }
  });

  http.get('/persistence/turns', async (req, res) => {
    const conversationId =
      typeof req.query.conversationId === 'string' && req.query.conversationId.trim()
        ? req.query.conversationId.trim()
        : undefined;
    const limit = clampInt(req.query.limit, 50, 1, 200);
    const offset = clampInt(req.query.offset, 0, 0, 100000);

    try {
      const neonResult = await persistence.queryTurns(conversationId, limit, offset);
      if (neonResult) {
        res.json({ok: true, data: {source: 'neon', ...neonResult}});
        return;
      }
      const turns = memory.getRecentTurns(conversationId ?? 'http-default', limit);
      res.json({
        ok: true,
        data: {source: persistence.getMode(), total: turns.length, turns},
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Unable to query turns.',
      });
    }
  });

  http.get('/persistence/evaluations', async (req, res) => {
    const limit = clampInt(req.query.limit, 50, 1, 200);
    const offset = clampInt(req.query.offset, 0, 0, 100000);
    try {
      const neonResult = await persistence.queryEvaluations(limit, offset);
      if (neonResult) {
        res.json({ok: true, data: {source: 'neon', ...neonResult}});
        return;
      }
      const evaluations = learning.listEvaluations(limit);
      res.json({
        ok: true,
        data: {
          source: persistence.getMode(),
          total: evaluations.length,
          evaluations,
        },
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        error:
          error instanceof Error ? error.message : 'Unable to query evaluations.',
      });
    }
  });

  http.get('/persistence/snapshot', async (_req, res) => {
    try {
      const snapshot = await persistence.buildSnapshot(localSnapshotReaders);
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="lilyai-backup-${stamp}.json"`,
      );
      res.send(JSON.stringify(snapshot, null, 2));
    } catch (error) {
      res.status(500).json({
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : 'Snapshot export failed.',
      });
    }
  });
}
