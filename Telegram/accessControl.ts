import {timingSafeEqual} from 'node:crypto';

const NUMERIC_USER_ID_REGEX = /^\d{1,20}$/;

export function parseAllowedUserIds(
  envVar = 'TELEGRAM_ALLOWED_USER_IDS',
): Set<string> {
  const raw = process.env[envVar] ?? '';
  const ids = raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => NUMERIC_USER_ID_REGEX.test(entry));
  return new Set(ids);
}

export function isTelegramUserAllowed(
  userId: string | number | undefined,
  envVar = 'TELEGRAM_ALLOWED_USER_IDS',
): boolean {
  if (userId === undefined) {
    return false;
  }
  const normalized = String(userId).trim();
  if (!NUMERIC_USER_ID_REGEX.test(normalized)) {
    return false;
  }
  const allowed = parseAllowedUserIds(envVar);
  if (allowed.size === 0) {
    return false;
  }
  return allowed.has(normalized);
}

export interface WebhookVerificationResult {
  ok: boolean;
  status: number;
  error?: string;
}

export function verifyWebhookSecretHeader(
  headerValue: string | undefined,
  expectedSecret: string | undefined,
): WebhookVerificationResult {
  if (!expectedSecret) {
    return {
      ok: false,
      status: 503,
      error: 'Telegram webhook secret is not configured on the server.',
    };
  }
  if (!headerValue) {
    return {
      ok: false,
      status: 401,
      error: 'Missing X-Telegram-Bot-Api-Secret-Token header.',
    };
  }

  const provided = Buffer.from(headerValue, 'utf8');
  const expected = Buffer.from(expectedSecret, 'utf8');
  if (
    provided.length !== expected.length ||
    !timingSafeEqual(provided, expected)
  ) {
    return {
      ok: false,
      status: 401,
      error: 'Invalid Telegram webhook secret token.',
    };
  }

  return {ok: true, status: 200};
}
