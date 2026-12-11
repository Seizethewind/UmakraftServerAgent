import type {Request, Response, Router} from 'express';
import type {McpBridge} from '../Mcp/types.ts';
import {
  MEMORY_CATEGORIES,
  normalizeMemoryCategory,
  normalizeProjectId,
  type MemoryCategory,
  type MemoryStore,
  type ProjectBlueprintStore,
  type RollingSummaryStore,
} from './Memory/index.ts';
import {getBodyObject} from './httpStateRoutes.ts';

export interface ProjectMemoryRouteDeps {
  memory: MemoryStore;
  summaries?: RollingSummaryStore;
  projectMemory?: ProjectBlueprintStore;
  mcp?: McpBridge;
}

function listWorkspaceOptions(deps: ProjectMemoryRouteDeps) {
  const seen = new Map<string, {projectId: string; label: string; source: 'mcp' | 'blueprint' | 'default'}>();
  seen.set('default', {projectId: 'default', label: 'Global Workspace (default)', source: 'default'});
  for (const srv of deps.mcp?.listServers() ?? []) {
    const pid = normalizeProjectId(srv.id);
    seen.set(pid, {projectId: pid, label: `${srv.name} (${pid})`, source: 'mcp'});
  }
  for (const bp of deps.projectMemory?.listBlueprints() ?? []) {
    if (!seen.has(bp.projectId)) {
      seen.set(bp.projectId, {projectId: bp.projectId, label: bp.title || bp.projectId, source: 'blueprint'});
    }
  }
  return Array.from(seen.values());
}

export function mountLilyAiProjectMemoryRoutes(http: Router, deps: ProjectMemoryRouteDeps): void {
  const {memory, summaries, projectMemory} = deps;

  http.get('/memory/unified', (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const catRaw = typeof req.query.category === 'string' && req.query.category !== 'all' ? req.query.category : '';
    const category: MemoryCategory | undefined = catRaw
      ? MEMORY_CATEGORIES.includes(catRaw as MemoryCategory) ? (catRaw as MemoryCategory) : normalizeMemoryCategory(catRaw)
      : undefined;
    const pidRaw = typeof req.query.projectId === 'string' && req.query.projectId !== 'all' ? req.query.projectId.trim() : '';
    const projectId = pidRaw ? normalizeProjectId(pidRaw) : undefined;

    const facts = memory.recallFacts(q || undefined, {
      categories: category ? [category] : undefined,
      projectId,
      allowOperator: true,
    });
    const summaryList = (summaries?.listSummaries() ?? []).filter((s) => {
      if (category && (s.category ?? 'webchat') !== category) return false;
      if (projectId && (s.projectId ?? 'default') !== projectId) return false;
      return !q || s.summaryText.toLowerCase().includes(q.toLowerCase()) || s.conversationId.toLowerCase().includes(q.toLowerCase());
    });
    const projectEntries = projectMemory?.searchMemoryEntries({query: q, projectId, category, limit: 80}) ?? [];

    res.json({
      ok: true,
      data: {
        workspaces: listWorkspaceOptions(deps),
        blueprints: projectMemory?.listBlueprints() ?? [],
        projectEntries,
        facts,
        summaries: summaryList,
        stats: {
          ...memory.getStats(),
          ...(projectMemory?.getStats() ?? {totalBlueprints: 0, totalProjectEntries: 0, pendingProposals: 0}),
          totalSummaries: summaries?.listSummaries().length ?? 0,
        },
      },
    });
  });

  http.get('/projects/blueprints', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      data: {
        workspaces: listWorkspaceOptions(deps),
        blueprints: projectMemory?.listBlueprints() ?? [],
      },
    });
  });

  http.get('/projects/blueprints/:projectId', (req: Request, res: Response) => {
    const pid = normalizeProjectId(req.params.projectId);
    res.json({
      ok: true,
      data: {
        blueprint: projectMemory?.getBlueprint(pid) ?? null,
        entries: projectMemory?.listMemoryEntries({projectId: pid, limit: 40}) ?? [],
      },
    });
  });

  http.put('/projects/blueprints/:projectId', (req: Request, res: Response) => {
    if (!projectMemory) {
      res.status(503).json({ok: false, error: 'Project blueprint store unavailable.'});
      return;
    }
    const body = getBodyObject(req, res);
    if (!body) return;
    const saved = projectMemory.upsertBlueprint(req.params.projectId, {
      title: typeof body.title === 'string' ? body.title : undefined,
      summary: typeof body.summary === 'string' ? body.summary : undefined,
      stack: typeof body.stack === 'string' ? body.stack : undefined,
      architecture: typeof body.architecture === 'string' ? body.architecture : undefined,
      conventions: typeof body.conventions === 'string' ? body.conventions : undefined,
      keyPaths: typeof body.keyPaths === 'string' ? body.keyPaths : undefined,
    });
    res.json({ok: true, data: saved});
  });

  http.post('/projects/blueprints/:projectId/proposal', (req: Request, res: Response) => {
    if (!projectMemory) {
      res.status(503).json({ok: false, error: 'Project blueprint store unavailable.'});
      return;
    }
    const body = getBodyObject(req, res);
    if (!body) return;
    const action = body.action === 'approve' ? 'approve' : body.action === 'dismiss' ? 'dismiss' : null;
    if (!action) {
      res.status(400).json({ok: false, error: 'Field "action" must be "approve" or "dismiss".'});
      return;
    }
    const updated = projectMemory.resolveBlueprintProposal(req.params.projectId, action);
    if (!updated) {
      res.status(404).json({ok: false, error: 'Project blueprint not found.'});
      return;
    }
    res.json({ok: true, data: updated});
  });

  http.delete('/projects/blueprints/:projectId', (req: Request, res: Response) => {
    const deleted = projectMemory?.deleteBlueprint(req.params.projectId) ?? false;
    res.status(deleted ? 200 : 404).json({ok: deleted, data: {deleted}});
  });

  http.post('/projects/memory', (req: Request, res: Response) => {
    if (!projectMemory) {
      res.status(503).json({ok: false, error: 'Project memory store unavailable.'});
      return;
    }
    const body = getBodyObject(req, res);
    if (!body) return;
    if (typeof body.title !== 'string' || !body.title.trim() || typeof body.summary !== 'string' || !body.summary.trim()) {
      res.status(400).json({ok: false, error: 'Fields "title" and "summary" are required.'});
      return;
    }
    const entry = projectMemory.addMemoryEntry({
      projectId: typeof body.projectId === 'string' ? body.projectId : 'default',
      category: body.category ? normalizeMemoryCategory(body.category) : 'project',
      title: body.title,
      summary: body.summary,
      decisions: Array.isArray(body.decisions) ? body.decisions.filter((d): d is string => typeof d === 'string') : [],
      verifiedOutcome: typeof body.verifiedOutcome === 'string' ? body.verifiedOutcome : undefined,
    });
    res.status(201).json({ok: true, data: entry});
  });

  http.delete('/projects/memory/:id', (req: Request, res: Response) => {
    const deleted = projectMemory?.deleteMemoryEntry(req.params.id) ?? false;
    res.status(deleted ? 200 : 404).json({ok: deleted, data: {deleted}});
  });
}
