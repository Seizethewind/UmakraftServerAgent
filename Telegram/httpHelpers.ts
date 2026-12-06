import type {NextFunction, Request, Response} from 'express';
import {TelegramApiError} from './restClient.ts';

export type AsyncTelegramHandler = (
  req: Request,
  res: Response,
  next: NextFunction,
) => Promise<void>;

export function withTelegramErrorHandling(handler: AsyncTelegramHandler) {
  return (req: Request, res: Response, next: NextFunction): void => {
    handler(req, res, next).catch((error: unknown) => {
      if (error instanceof TelegramApiError) {
        res.status(error.status).json({
          ok: false,
          error: error.message,
          errorCode: error.errorCode,
          retryAfterSeconds: error.retryAfterSeconds,
        });
        return;
      }

      const message =
        error instanceof Error
          ? error.message
          : 'Unexpected Telegram API error.';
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
    throw new TelegramApiError(
      `Query parameter "${key}" must be numeric.`,
      400,
    );
  }
  return num;
}

export function requireBodyObject(req: Request): Record<string, unknown> {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    throw new TelegramApiError('JSON object request body is required.', 400);
  }
  return req.body as Record<string, unknown>;
}

export function requireMessageId(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new TelegramApiError('Message ID must be a positive integer.', 400);
  }
  return id;
}
