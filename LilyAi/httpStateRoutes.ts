import type {Request, Response, Router} from 'express';
import type {AgentProfileStore} from './AgentProfile/index.ts';
import {normalizeMemoryCategory, normalizeProjectId, type MemoryStore} from './Memory/index.ts';
import type {PersonalityManager, PersonalityTone} from './Personality/index.ts';
import type {LilyTaskStatus, TaskManager} from './Task/index.ts';

const VALID_TONES = new Set<PersonalityTone>([
  'concise',
  'warm',
  'technical',
  'playful',
]);
const VALID_TASK_STATUSES = new Set<LilyTaskStatus>([
  'queued',
  'in_progress',
  'completed',
  'cancelled',
]);

export interface LilyAiStateDeps {
  memory: MemoryStore;
  personality: PersonalityManager;
  tasks: TaskManager;
  agentProfile?: AgentProfileStore;
}

export function getBodyObject(
  req: Request,
  res: Response,
): Record<string, unknown> | null {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    res.status(400).json({ok: false, error: 'JSON object body is required.'});
    return null;
  }
  return req.body as Record<string, unknown>;
}

export function mountLilyAiStateRoutes(
  http: Router,
  deps: LilyAiStateDeps,
): void {
  const {memory, personality, tasks} = deps;

  http.get('/memory', (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q : undefined;
    const category = typeof req.query.category === 'string' && req.query.category.trim()
      ? [normalizeMemoryCategory(req.query.category)]
      : undefined;
    const projectId = typeof req.query.projectId === 'string' && req.query.projectId.trim()
      ? normalizeProjectId(req.query.projectId)
      : undefined;
    const conversationId =
      typeof req.query.conversationId === 'string'
        ? req.query.conversationId
        : 'http-default';
    res.json({
      ok: true,
      data: {
        stats: memory.getStats(),
        facts: memory.recallFacts(query, {categories: category, projectId, allowOperator: true}),
        recentTurns: memory.getRecentTurns(conversationId, 12),
      },
    });
  });

  http.post('/memory/facts', (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    if (
      typeof body.key !== 'string' ||
      !body.key.trim() ||
      typeof body.value !== 'string'
    ) {
      res.status(400).json({
        ok: false,
        error: 'Fields "key" and "value" are required.',
      });
      return;
    }
    const saved = memory.rememberFact(body.key, body.value, {
      category: body.category ? normalizeMemoryCategory(body.category) : 'project',
      projectId: typeof body.projectId === 'string' ? normalizeProjectId(body.projectId) : 'default',
      visibility: body.visibility === 'operator' || body.visibility === 'personal' ? body.visibility : 'shared',
    });
    res.json({ok: true, data: saved});
  });

  http.delete('/memory/facts/:key', (req, res) => {
    const deleted = memory.forgetFact(req.params.key);
    res.status(deleted ? 200 : 404).json({ok: deleted, data: {deleted}});
  });

  http.get('/tasks', (req, res) => {
    const status =
      typeof req.query.status === 'string' ? req.query.status : undefined;
    if (status && !VALID_TASK_STATUSES.has(status as LilyTaskStatus)) {
      res.status(400).json({ok: false, error: 'Invalid task status filter.'});
      return;
    }
    res.json({
      ok: true,
      data: tasks.listTasks(status as LilyTaskStatus | undefined),
    });
  });

  http.post('/tasks', (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    if (typeof body.title !== 'string' || !body.title.trim()) {
      res.status(400).json({ok: false, error: 'Field "title" is required.'});
      return;
    }
    const created = tasks.createTask({
      title: body.title,
      channel: 'http',
      createdBy: typeof body.createdBy === 'string' ? body.createdBy : 'http-user',
    });
    res.status(201).json({ok: true, data: created});
  });

  http.patch('/tasks/:taskId', (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    if (
      typeof body.status !== 'string' ||
      !VALID_TASK_STATUSES.has(body.status as LilyTaskStatus)
    ) {
      res.status(400).json({
        ok: false,
        error: 'Valid task "status" is required.',
      });
      return;
    }
    const updated = tasks.updateTaskStatus(
      req.params.taskId,
      body.status as LilyTaskStatus,
    );
    if (!updated) {
      res.status(404).json({ok: false, error: 'Task not found.'});
      return;
    }
    res.json({ok: true, data: updated});
  });

  http.delete('/tasks/:taskId', (req, res) => {
    const deleted = tasks.deleteTask(req.params.taskId);
    res.status(deleted ? 200 : 404).json({ok: deleted, data: {deleted}});
  });

  http.get('/personality', (_req, res) => {
    res.json({ok: true, data: personality.getProfile()});
  });

  http.patch('/personality', (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    if (body.tone !== undefined && !VALID_TONES.has(body.tone as PersonalityTone)) {
      res.status(400).json({ok: false, error: 'Invalid personality tone.'});
      return;
    }
    const updated = personality.updateProfile(body);
    if (updated.id === 'lily' && deps.agentProfile) {
      deps.agentProfile.updateProfile({
        name: updated.name,
        roleTitle: updated.roleTitle,
        tone: updated.tone,
        traits: updated.traits,
        doRules: body.behaviorRules !== undefined ? updated.behaviorRules : undefined,
      });
    }
    res.json({ok: true, data: updated});
  });
}
