import {Router, type Request, type Response} from 'express';
import type {McpSecretSyncer} from './secretSync.ts';
import type {
  McpBridge,
  McpHttpRequestInput,
  McpJsonRpcRequestInput,
  McpServerConfig,
} from './types.ts';
import {McpPortError} from './validators.ts';

export interface McpRouterOptions {
  syncer?: McpSecretSyncer;
}

function handleRouteError(res: Response, error: unknown): void {
  if (error instanceof McpPortError) {
    res.status(error.status).json({ok: false, error: error.message});
    return;
  }
  const message =
    error instanceof Error ? error.message : 'Unexpected MCP port error.';
  res.status(500).json({ok: false, error: message});
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function createMcpExpressRouter(
  bridge: McpBridge,
  options: McpRouterOptions = {},
): Router {
  const router = Router();

  router.get('/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'mcp-port',
      servers: bridge.listServers().length,
      capabilities: bridge.listCapabilities().length,
      lastSync: options.syncer?.getLastResult() ?? null,
    });
  });

  router.post('/sync', async (_req: Request, res: Response) => {
    if (!options.syncer) {
      res.status(501).json({ok: false, error: 'MCP secret syncer is not configured.'});
      return;
    }
    const result = await options.syncer.sync();
    const status = !result.configured
      ? 503
      : result.error && result.syncedCount === 0
        ? 502
        : 200;
    res.status(status).json({ok: !result.error || result.syncedCount > 0, data: result});
  });

  router.get('/servers', (_req: Request, res: Response) => {
    res.json({ok: true, servers: bridge.listServers()});
  });

  router.post('/servers', (req: Request, res: Response) => {
    try {
      const body = asRecord(req.body);
      if (typeof body.id !== 'string' || typeof body.endpoint !== 'string') {
        throw new McpPortError('Both "id" and "endpoint" strings are required.', 400);
      }
      const server = bridge.registerServer(body as unknown as McpServerConfig);
      res.status(201).json({ok: true, server});
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  router.get('/servers/:serverId', (req: Request, res: Response) => {
    const server = bridge.getServer(req.params.serverId);
    if (!server) {
      res.status(404).json({ok: false, error: 'MCP server not found.'});
      return;
    }
    res.json({ok: true, server});
  });

  router.patch('/servers/:serverId', (req: Request, res: Response) => {
    try {
      const server = bridge.updateServer(
        req.params.serverId,
        asRecord(req.body) as Partial<Omit<McpServerConfig, 'id'>>,
      );
      res.json({ok: true, server});
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  router.delete('/servers/:serverId', (req: Request, res: Response) => {
    const deleted = bridge.removeServer(req.params.serverId);
    if (!deleted) {
      res.status(404).json({ok: false, error: 'MCP server not found.'});
      return;
    }
    options.syncer?.pruneRemovedServers();
    res.json({ok: true, deleted: true, serverId: req.params.serverId});
  });

  router.post('/servers/:serverId/ping', async (req: Request, res: Response) => {
    try {
      const result = await bridge.pingServer(req.params.serverId);
      res.status(result.ok ? 200 : 502).json({ok: result.ok, result});
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  router.post('/servers/:serverId/discover', async (req: Request, res: Response) => {
    try {
      const discovery = options.syncer
        ? await options.syncer.syncServer(req.params.serverId)
        : await bridge.discoverTools(req.params.serverId);
      res.json({ok: true, ...discovery});
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  router.post('/servers/:serverId/request', async (req: Request, res: Response) => {
    try {
      const body = asRecord(req.body);
      if (typeof body.rpcMethod === 'string') {
        const result = await bridge.requestRpc(
          req.params.serverId,
          body as unknown as McpJsonRpcRequestInput,
        );
        res.json({ok: true, protocol: 'json-rpc', result});
        return;
      }
      const response = await bridge.requestHttp(
        req.params.serverId,
        body as unknown as McpHttpRequestInput,
      );
      res.status(response.ok ? 200 : 502).json({
        ok: response.ok,
        protocol: 'http-rest',
        response,
      });
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  router.get('/capabilities', (_req: Request, res: Response) => {
    res.json({ok: true, capabilities: bridge.listCapabilities()});
  });

  router.post('/invoke', async (req: Request, res: Response) => {
    try {
      const body = asRecord(req.body);
      if (typeof body.capabilityKey !== 'string') {
        throw new McpPortError('"capabilityKey" string is required.', 400);
      }
      const result = await bridge.invoke(
        body.capabilityKey,
        asRecord(body.args),
      );
      res.status(result.ok ? 200 : 400).json(result);
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  return router;
}
