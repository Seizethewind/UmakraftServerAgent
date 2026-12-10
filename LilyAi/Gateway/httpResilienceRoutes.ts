import type {Router} from 'express';
import {getBodyObject} from '../httpStateRoutes.ts';
import type {ModelRouter} from '../ModelRouter/index.ts';
import type {RouterResilienceConfig, RouterResilienceStore} from './resilienceTypes.ts';
import {resolveRouterPrimaryTarget} from './upstreamAdapter.ts';

function getActiveSummary(modelRouter: ModelRouter) {
  const providers = modelRouter.listProviders();
  const active = providers.find((p) => p.active) ?? null;
  const target = resolveRouterPrimaryTarget(modelRouter);
  return {
    activeProvider: active
      ? {id: active.id, modelName: active.modelName, available: active.available, kind: active.kind}
      : null,
    primaryModel: target.primaryModel,
  };
}

export function mountLilyAiResilienceRoutes(
  http: Router,
  deps: {resilience?: RouterResilienceStore; modelRouter: ModelRouter},
): void {
  const {resilience, modelRouter} = deps;
  if (!resilience) return;

  http.get('/gateway/resilience', (_req, res) => {
    const info = getActiveSummary(modelRouter);
    res.json({
      ok: true,
      data: {
        config: resilience.getConfig(),
        modelHealth: resilience.listHealth([info.primaryModel]),
        activeProvider: info.activeProvider,
        primaryModel: info.primaryModel,
      },
    });
  });

  http.put('/gateway/resilience', (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    if (body.fallbackModels !== undefined && !Array.isArray(body.fallbackModels)) {
      res.status(400).json({ok: false, error: 'Field "fallbackModels" must be an array of model IDs.'});
      return;
    }

    const patch: Partial<RouterResilienceConfig> = {};
    if (Array.isArray(body.fallbackModels)) {
      patch.fallbackModels = body.fallbackModels.filter((m): m is string => typeof m === 'string');
    }
    if (body.stallTimeoutMs !== undefined) patch.stallTimeoutMs = Number(body.stallTimeoutMs);
    if (body.requestTimeoutMs !== undefined) patch.requestTimeoutMs = Number(body.requestTimeoutMs);
    if (body.maxContinuations !== undefined) patch.maxContinuations = Number(body.maxContinuations);
    if (body.maxToolRounds !== undefined) patch.maxToolRounds = Number(body.maxToolRounds);
    if (body.cooldownMs !== undefined) patch.cooldownMs = Number(body.cooldownMs);

    const updated = resilience.updateConfig(patch);
    const info = getActiveSummary(modelRouter);
    res.json({
      ok: true,
      data: {
        config: updated,
        modelHealth: resilience.listHealth([info.primaryModel]),
        activeProvider: info.activeProvider,
        primaryModel: info.primaryModel,
      },
    });
  });

  http.post('/gateway/resilience/reset-health', (_req, res) => {
    resilience.resetHealth();
    const info = getActiveSummary(modelRouter);
    res.json({
      ok: true,
      data: {
        config: resilience.getConfig(),
        modelHealth: resilience.listHealth([info.primaryModel]),
        activeProvider: info.activeProvider,
        primaryModel: info.primaryModel,
      },
    });
  });
}
