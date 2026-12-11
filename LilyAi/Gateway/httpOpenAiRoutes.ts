import express, {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import type {McpSecretSyncer} from '../../Mcp/index.ts';
import type {ToolRegistry} from '../../Tools/index.ts';
import type {AgentProfileStore} from '../AgentProfile/index.ts';
import type {PersistenceTracker, UsageLogStore} from '../Database/index.ts';
import type {KnowledgeStore} from '../Knowledge/knowledgeStore.ts';
import type {ProjectBlueprintStore} from '../Memory/index.ts';
import type {ModelRouter} from '../ModelRouter/index.ts';
import type {GatewayRuntime} from './gatewayRuntime.ts';
import {executeCodingChatCompletion} from './codingExecutor.ts';
import {UpstreamGatewayError, type OpenAiChatRequest} from './openAiTypes.ts';
import type {CodingTaskSessionStore, RouterResilienceStore} from './resilienceTypes.ts';
import {buildOpenAiErrorPayload, OpenAiSseWriter} from './sseFormatter.ts';
import type {ApiKeyStore, VerifiedApiKeyIdentity} from './types.ts';

export interface OpenAiGatewayDeps {
  apiKeys: ApiKeyStore;
  modelRouter: ModelRouter;
  knowledge: KnowledgeStore;
  projectMemory?: ProjectBlueprintStore;
  persistence?: PersistenceTracker;
  tools?: ToolRegistry;
  mcpSync?: McpSecretSyncer;
  usageLogs?: UsageLogStore;
  resilience?: RouterResilienceStore;
  taskSessions?: CodingTaskSessionStore;
  gateway?: GatewayRuntime;
  agentProfile?: AgentProfileStore;
}

interface AuthedRequest extends Request {
  gatewayKey?: VerifiedApiKeyIdentity;
}

function extractBearerToken(req: Request): string {
  const header = req.header('authorization') ?? '';
  if (!header.toLowerCase().startsWith('bearer ')) return '';
  return header.slice(7).trim();
}

export function createGatewayExpressRouter(deps: OpenAiGatewayDeps): Router {
  const router = Router();
  const codingJsonParser = express.json({limit: '15mb'});

  router.use((req: AuthedRequest, res, next) => {
    const token = extractBearerToken(req);
    const verified = deps.apiKeys.verifyToken(token);
    if (!verified) {
      res
        .status(401)
        .json(
          buildOpenAiErrorPayload(
            'Invalid or revoked Bearer API key.',
            'invalid_api_key',
            'authentication_error',
          ),
        );
      return;
    }
    req.gatewayKey = verified;
    next();
  });

  router.use(codingJsonParser);

  router.get('/models', (_req, res) => {
    const created = Math.floor(Date.now() / 1000);
    const seen = new Set<string>(['auto', 'lilyai-router']);
    const data: Array<{id: string; object: 'model'; created: number; owned_by: string}> = [
      {id: 'auto', object: 'model', created, owned_by: 'umakraft-platform'},
      {id: 'lilyai-router', object: 'model', created, owned_by: 'umakraft-platform'},
    ];

    for (const provider of deps.modelRouter.listProviders()) {
      if (provider.kind !== 'external' || !provider.available) continue;
      for (const candidate of [provider.modelName, provider.id]) {
        if (candidate && !seen.has(candidate)) {
          seen.add(candidate);
          data.push({id: candidate, object: 'model', created, owned_by: provider.id});
        }
      }
    }

    const resilience = deps.resilience ?? deps.gateway?.resilience;
    for (const fallback of resilience?.getConfig().fallbackModels ?? []) {
      if (!seen.has(fallback)) {
        seen.add(fallback);
        data.push({id: fallback, object: 'model', created, owned_by: 'router-fallback'});
      }
    }

    res.json({object: 'list', data});
  });

  router.post('/chat/completions', async (req: AuthedRequest, res) => {
    const key = req.gatewayKey!;
    const body = req.body as OpenAiChatRequest | null;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      res
        .status(400)
        .json(buildOpenAiErrorPayload('Request body must be a JSON object.', 'invalid_request', 'invalid_request_error'));
      return;
    }

    const wantStream = body.stream === true;
    const streamId = `chatcmpl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const sse = wantStream ? new OpenAiSseWriter(res, streamId, Math.floor(Date.now() / 1000)) : undefined;
    const taskId = req.header('x-coding-task-id') || req.header('x-session-id') || undefined;
    const projectId = req.header('x-project-id') || undefined;
    const heartbeat = sse
      ? setInterval(() => sse.writeHeartbeat(), 12_000)
      : undefined;
    heartbeat?.unref?.();

    try {
      const json = await executeCodingChatCompletion({deps, key, request: body, sse, taskId, projectId});
      if (json) res.json(json);
    } catch (error) {
      const status = error instanceof UpstreamGatewayError ? error.status : 502;
      const code = error instanceof UpstreamGatewayError ? error.code : 'upstream_error';
      const message =
        error instanceof UpstreamGatewayError
          ? error.message
          : 'Unexpected upstream gateway failure.';

      if (sse?.hasStarted) {
        sse.writeError(message, code);
      } else {
        const type = status === 400 ? 'invalid_request_error' : 'server_error';
        res.status(status).json(buildOpenAiErrorPayload(message, code, type));
      }
    } finally {
      if (heartbeat) clearInterval(heartbeat);
    }
  });

  router.use((_req, res) => {
    res
      .status(404)
      .json(buildOpenAiErrorPayload('Unknown OpenAI gateway endpoint.', 'not_found', 'invalid_request_error'));
  });

  router.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const info = err as {type?: string; status?: number; statusCode?: number; message?: string};
    const status = info?.type === 'entity.too.large' ? 413 : (info?.statusCode ?? info?.status ?? 400);
    const msg =
      info?.type === 'entity.too.large'
        ? 'Request payload exceeds the 15 MB coding gateway limit.'
        : info?.type === 'entity.parse.failed'
          ? 'Malformed JSON request body.'
          : 'Invalid gateway request.';
    res.status(status >= 400 && status < 600 ? status : 400).json(
      buildOpenAiErrorPayload(msg, info?.type || 'invalid_request', 'invalid_request_error'),
    );
  });

  return router;
}
