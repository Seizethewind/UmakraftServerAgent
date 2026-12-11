import type {NextFunction, Request, Response} from 'express';
import type {Server} from 'node:http';
import type {TelegramApi, TelegramPoller} from '../Telegram/index.ts';

export type TelegramModeResolution =
  | {mode: 'webhook'; webhookUrl: string; secretToken?: string}
  | {mode: 'polling'};

export function parseAllowedCorsOrigins(raw = process.env.CORS_ALLOWED_ORIGINS ?? ''): Set<string> {
  const allowed = new Set<string>();
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      const isLocal =
        parsed.protocol === 'http:' &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
      if (parsed.protocol === 'https:' || isLocal) {
        allowed.add(parsed.origin);
      }
    } catch {
      // Ignore malformed origin entries
    }
  }
  return allowed;
}

export function createCorsMiddleware(allowedOrigins: Set<string>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const origin = req.header('origin');
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type,Authorization,X-Coding-Task-Id,X-Session-Id',
      );
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  };
}

function normalizePublicHttpsBase(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
      return null;
    }
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
  } catch {
    return null;
  }
}

export function resolveTelegramStartupMode(
  env: Record<string, string | undefined> = process.env,
): TelegramModeResolution {
  const explicitMode = (env.TELEGRAM_MODE ?? 'auto').trim().toLowerCase();
  if (explicitMode === 'polling') {
    return {mode: 'polling'};
  }

  const secretToken = env.TELEGRAM_WEBHOOK_SECRET?.trim() || undefined;
  const directWebhook = normalizePublicHttpsBase(env.TELEGRAM_WEBHOOK_URL ?? '');
  if (directWebhook) {
    return {mode: 'webhook', webhookUrl: directWebhook, secretToken};
  }

  const publicBase = normalizePublicHttpsBase(
    env.PUBLIC_BASE_URL ?? env.RENDER_EXTERNAL_URL ?? '',
  );
  if (publicBase && (explicitMode === 'webhook' || Boolean(secretToken))) {
    return {
      mode: 'webhook',
      webhookUrl: `${publicBase}/api/telegram/webhook`,
      secretToken,
    };
  }

  return {mode: 'polling'};
}

export async function startTelegramTransport(deps: {
  api: TelegramApi;
  poller: TelegramPoller;
  env?: Record<string, string | undefined>;
}): Promise<TelegramModeResolution> {
  const resolution = resolveTelegramStartupMode(deps.env);
  if (resolution.mode === 'webhook') {
    try {
      await deps.api.updates.setWebhook({
        url: resolution.webhookUrl,
        secret_token: resolution.secretToken,
      });
      return resolution;
    } catch (err) {
      console.error('Telegram webhook registration failed; falling back to polling:', err);
    }
  }
  deps.poller.start();
  return {mode: 'polling'};
}

export function registerGracefulShutdown(
  server: Server,
  onStopChannels: () => void,
): void {
  let shuttingDown = false;

  const handleSignal = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    onStopChannels();

    const forceTimer = setTimeout(() => {
      process.exit(0);
    }, 10_000);
    forceTimer.unref();

    server.close(() => {
      clearTimeout(forceTimer);
      process.exit(0);
    });
  };

  server.on('close', onStopChannels);
  process.once('SIGINT', handleSignal);
  process.once('SIGTERM', handleSignal);
}

export function shouldAutoStartChannels(
  isProduction: boolean,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const override = env.AUTO_START_CHANNELS?.trim().toLowerCase();
  if (override === 'false') return false;
  if (override === 'true') return true;
  return isProduction;
}
