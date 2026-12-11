import type {Router} from 'express';
import {getBodyObject} from '../httpStateRoutes.ts';
import type {ModelRouter} from '../ModelRouter/index.ts';
import {mountLilyAiResilienceRoutes} from './httpResilienceRoutes.ts';
import type {RouterResilienceStore} from './resilienceTypes.ts';
import type {ApiKeyScope, ApiKeyStore} from './types.ts';

export function mountLilyAiGatewayKeyRoutes(
  http: Router,
  deps: {apiKeys?: ApiKeyStore; resilience?: RouterResilienceStore; modelRouter: ModelRouter},
): void {
  const {apiKeys, resilience, modelRouter} = deps;
  mountLilyAiResilienceRoutes(http, {resilience, modelRouter});
  if (!apiKeys) return;

  http.get('/keys', (_req, res) => {
    const providers = modelRouter.listProviders();
    const active = providers.find((p) => p.active) ?? null;
    res.json({
      ok: true,
      data: {
        keys: apiKeys.listKeys(),
        activeProvider: active
          ? {id: active.id, modelName: active.modelName, available: active.available, kind: active.kind}
          : null,
      },
    });
  });

  http.post('/keys', (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 64) {
      res.status(400).json({ok: false, error: 'Key name must be 1 to 64 characters.'});
      return;
    }
    const rawScope = body.scope;
    if (rawScope !== undefined && rawScope !== 'read' && rawScope !== 'read_write') {
      res.status(400).json({ok: false, error: 'Scope must be "read" or "read_write".'});
      return;
    }
    const scope: ApiKeyScope = rawScope === 'read' ? 'read' : 'read_write';
    const injectKnowledge =
      typeof body.injectKnowledge === 'boolean' ? body.injectKnowledge : true;
    const allowTools =
      typeof body.allowTools === 'boolean' ? body.allowTools : true;
    const enforceLilyCharacter =
      typeof body.enforceLilyCharacter === 'boolean' ? body.enforceLilyCharacter : false;

    try {
      const created = apiKeys.createKey({name, scope, injectKnowledge, allowTools, enforceLilyCharacter});
      res.status(201).json({ok: true, data: created});
    } catch (error) {
      res.status(400).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Failed to create API key.',
      });
    }
  });

  http.post('/keys/:id/revoke', (req, res) => {
    const updated = apiKeys.revokeKey(req.params.id);
    if (!updated) {
      res.status(404).json({ok: false, error: 'API key not found.'});
      return;
    }
    res.json({ok: true, data: updated});
  });

  http.delete('/keys/:id', (req, res) => {
    const removed = apiKeys.deleteKey(req.params.id);
    if (!removed) {
      res.status(404).json({ok: false, error: 'API key not found.'});
      return;
    }
    res.json({ok: true, data: {deleted: true}});
  });
}
