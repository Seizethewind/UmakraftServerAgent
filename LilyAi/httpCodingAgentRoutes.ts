import type {Request, Response, Router} from 'express';
import {getMcpToolAccessLevel, type McpSecretSyncer} from '../Mcp/index.ts';
import type {McpBridge} from '../Mcp/types.ts';
import {
  inspectSandboxWorkspace,
  rollbackSandboxCheckpoint,
  runAutonomousCodingAgent,
  type CodingWorkspaceSummary,
} from './CodingAgent/index.ts';
import type {PersistenceTracker, UsageLogStore} from './Database/index.ts';
import type {GatewayRuntime} from './Gateway/index.ts';
import type {KnowledgeStore} from './Knowledge/knowledgeStore.ts';
import type {MemoryStore, ProjectBlueprintStore} from './Memory/index.ts';
import type {ModelRouter} from './ModelRouter/index.ts';

export interface CodingAgentRouteDeps {
  mcp?: McpBridge;
  mcpSync?: McpSecretSyncer;
  modelRouter: ModelRouter;
  knowledge: KnowledgeStore;
  projectMemory?: ProjectBlueprintStore;
  memory?: MemoryStore;
  persistence?: PersistenceTracker;
  usageLogs?: UsageLogStore;
  gateway?: GatewayRuntime;
}

function asObj(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function mountLilyAiCodingAgentRoutes(http: Router, deps: CodingAgentRouteDeps): void {
  http.get('/coding-agent/workspaces', (_req: Request, res: Response) => {
    if (!deps.mcp) {
      res.status(503).json({ok: false, error: 'MCP bridge unavailable.'});
      return;
    }
    const caps = deps.mcp.listCapabilities();
    const workspaces: CodingWorkspaceSummary[] = deps.mcp.listServers().map((srv) => {
      const srvCaps = caps.filter((c) => c.serverId === srv.id && c.name !== 'http');
      const names = srvCaps.map((c) => c.name);
      return {
        serverId: srv.id,
        serverName: srv.name,
        endpoint: srv.endpoint,
        transport: srv.transport,
        capabilityCount: srv.capabilityCount,
        hasWriteTools: names.some((n) => getMcpToolAccessLevel(n) === 'write'),
        hasCheckpointTools: names.includes('create_checkpoint') || names.includes('rollback_checkpoint'),
        hasGitTools: names.includes('git_status') || names.includes('git_branch'),
        toolNames: names,
      };
    });
    res.json({ok: true, data: workspaces});
  });

  http.post('/coding-agent/inspect', async (req: Request, res: Response) => {
    if (!deps.mcp) {
      res.status(503).json({ok: false, error: 'MCP bridge unavailable.'});
      return;
    }
    const body = asObj(req.body);
    const serverId = typeof body.serverId === 'string' ? body.serverId.trim() : '';
    if (!serverId) {
      res.status(400).json({ok: false, error: 'Field "serverId" is required.'});
      return;
    }
    try {
      const inspection = await inspectSandboxWorkspace(deps.mcp, serverId);
      await deps.mcpSync?.syncServer(serverId).catch(() => undefined);
      res.json({ok: true, data: inspection});
    } catch (err) {
      res.status(502).json({ok: false, error: err instanceof Error ? err.message : 'Inspect failed.'});
    }
  });

  http.post('/coding-agent/rollback', async (req: Request, res: Response) => {
    if (!deps.mcp) {
      res.status(503).json({ok: false, error: 'MCP bridge unavailable.'});
      return;
    }
    const body = asObj(req.body);
    const serverId = typeof body.serverId === 'string' ? body.serverId.trim() : '';
    const checkpointId = typeof body.checkpointId === 'string' ? body.checkpointId.trim() : '';
    if (!serverId || !checkpointId) {
      res.status(400).json({ok: false, error: '"serverId" and "checkpointId" are required.'});
      return;
    }
    const result = await rollbackSandboxCheckpoint(deps.mcp, serverId, checkpointId);
    res.status(result.ok ? 200 : 502).json(result);
  });

  http.post('/coding-agent/run', async (req: Request, res: Response) => {
    if (!deps.mcp) {
      res.status(503).json({ok: false, error: 'MCP bridge unavailable.'});
      return;
    }
    const body = asObj(req.body);
    const serverId = typeof body.serverId === 'string' ? body.serverId.trim() : '';
    const objective = typeof body.objective === 'string' ? body.objective.trim() : '';
    if (!serverId || !objective) {
      res.status(400).json({ok: false, error: '"serverId" and "objective" are required.'});
      return;
    }

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });
    const heartbeat = setInterval(() => {
      if (!res.writableEnded) res.write(': keepalive\n\n');
    }, 12_000);
    heartbeat.unref?.();

    const writeEvent = (payload: unknown) => {
      if (!res.writableEnded) res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const result = await runAutonomousCodingAgent({
        deps: {
          mcp: deps.mcp,
          mcpSync: deps.mcpSync,
          modelRouter: deps.modelRouter,
          knowledge: deps.knowledge,
          projectMemory: deps.projectMemory,
          memory: deps.memory,
          persistence: deps.persistence,
          usageLogs: deps.usageLogs,
          gateway: deps.gateway,
        },
        request: {
          serverId,
          objective,
          model: typeof body.model === 'string' ? body.model.trim() : undefined,
          autoCheckpoint: body.autoCheckpoint !== false,
          isolateBranch: body.isolateBranch !== false,
          maxRounds: typeof body.maxRounds === 'number' ? body.maxRounds : undefined,
        },
        signal: controller.signal,
        emit: writeEvent,
      });
      writeEvent({type: 'result', result});
    } catch (err) {
      writeEvent({type: 'error', timestamp: new Date().toISOString(), ok: false, message: err instanceof Error ? err.message : 'Coding agent run failed.'});
    } finally {
      clearInterval(heartbeat);
      if (!res.writableEnded) {
        res.write('data: [DONE]\n\n');
        res.end();
      }
    }
  });
}
