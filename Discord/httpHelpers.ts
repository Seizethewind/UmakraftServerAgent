import type {NextFunction, Request, Response} from 'express';
import {DiscordApiError} from './restClient.ts';

export type AsyncRouteHandler = (
  req: Request,
  res: Response,
  next: NextFunction,
) => Promise<void>;

export function withDiscordErrorHandling(handler: AsyncRouteHandler) {
  return (req: Request, res: Response, next: NextFunction): void => {
    handler(req, res, next).catch((error: unknown) => {
      if (error instanceof DiscordApiError) {
        res.status(error.status).json({
          ok: false,
          error: error.message,
          code: error.code,
          retryAfterSeconds: error.retryAfterSeconds,
        });
        return;
      }

      const message =
        error instanceof Error ? error.message : 'Unexpected Discord API error.';
      res.status(500).json({ok: false, error: message});
    });
  };
}

export function queryString(req: Request, key: string): string | undefined {
  const value = req.query[key];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export function queryNumber(req: Request, key: string): number | undefined {
  const raw = queryString(req, key);
  if (raw === undefined) {
    return undefined;
  }
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    throw new DiscordApiError(`Query parameter "${key}" must be numeric.`, 400);
  }
  return num;
}

export function auditReason(req: Request): string | undefined {
  const header = req.header('x-audit-log-reason');
  return header?.trim() || undefined;
}

export function requireBodyObject(req: Request): Record<string, unknown> {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    throw new DiscordApiError('JSON object request body is required.', 400);
  }
  return req.body as Record<string, unknown>;
}
