import {Router, type Request, type Response} from 'express';
import type {ToolContext, ToolRegistry} from './types.ts';

export interface ToolsRouterOptions {
  onSync?: () => Promise<unknown>;
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function buildHttpContext(body: Record<string, unknown>): ToolContext {
  return {
    channel:
      typeof body.channel === 'string' && body.channel.trim()
        ? body.channel.trim()
        : 'http',
    senderId:
      typeof body.senderId === 'string' && body.senderId.trim()
        ? body.senderId.trim()
        : 'http-user',
    conversationId:
      typeof body.conversationId === 'string' && body.conversationId.trim()
        ? body.conversationId.trim()
        : 'http-default',
  };
}

export function createToolsExpressRouter(
  registry: ToolRegistry,
  options: ToolsRouterOptions = {},
): Router {
  const router = Router();

  router.get('/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'tools',
      toolCount: registry.list().length,
    });
  });

  router.get('/', (_req: Request, res: Response) => {
    res.json({ok: true, tools: registry.list()});
  });

  router.post('/sync', async (_req: Request, res: Response) => {
    if (!options.onSync) {
      res.status(501).json({ok: false, error: 'Tool sync handler is not configured.'});
      return;
    }
    try {
      const result = (await options.onSync()) as {
        configured?: boolean;
        syncedCount?: number;
        error?: string;
      };
      const ok = !result?.error || (result.syncedCount ?? 0) > 0;
      const status = result?.configured === false ? 503 : ok ? 200 : 502;
      res.status(status).json({ok, data: result});
    } catch (error) {
      res.status(500).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Tool sync failed.',
      });
    }
  });

  router.post('/search', async (req: Request, res: Response) => {
    const body = asRecord(req.body);
    const result = await registry.execute(
      'web.search',
      body,
      buildHttpContext(body),
    );
    if (!result.ok) {
      res.status(400).json({ok: false, error: result.error});
      return;
    }
    res.json({ok: true, data: result.output});
  });

  router.post('/research', async (req: Request, res: Response) => {
    const body = asRecord(req.body);
    const result = await registry.execute(
      'web.research',
      body,
      buildHttpContext(body),
    );
    if (!result.ok) {
      res.status(400).json({ok: false, error: result.error});
      return;
    }
    res.json({ok: true, data: result.output});
  });

  router.post('/execute', async (req: Request, res: Response) => {
    const body = asRecord(req.body);
    const toolName =
      typeof body.toolName === 'string' ? body.toolName.trim() : '';
    if (!toolName) {
      res.status(400).json({ok: false, error: '"toolName" string is required.'});
      return;
    }
    const result = await registry.execute(
      toolName,
      asRecord(body.input),
      buildHttpContext(body),
    );
    res.status(result.ok ? 200 : 400).json(result);
  });

  return router;
}
