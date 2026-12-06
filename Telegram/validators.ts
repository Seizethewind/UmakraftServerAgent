const CHAT_ID_REGEX = /^-?\d{1,20}$|^@[a-zA-Z0-9_]{5,32}$/;
const NUMERIC_ID_REGEX = /^\d{1,20}$/;

export class TelegramApiError extends Error {
  readonly status: number;
  readonly errorCode?: number;
  readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    status: number,
    errorCode?: number,
    retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'TelegramApiError';
    this.status = status;
    this.errorCode = errorCode;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function assertChatId(value: string | number, label = 'chatId'): string {
  const normalized = String(value).trim();
  if (!CHAT_ID_REGEX.test(normalized)) {
    throw new TelegramApiError(
      `Invalid Telegram ${label}: expected numeric ID or @username.`,
      400,
    );
  }
  return normalized;
}

export function assertNumericId(
  value: string | number,
  label = 'id',
): string {
  const normalized = String(value).trim();
  if (!NUMERIC_ID_REGEX.test(normalized)) {
    throw new TelegramApiError(
      `Invalid Telegram ${label}: expected a positive numeric ID.`,
      400,
    );
  }
  return normalized;
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '::1' ||
    host === '[::1]' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.startsWith('127.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.')
  ) {
    return true;
  }
  const match172 = /^172\.(\d+)\./.exec(host);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) {
      return true;
    }
  }
  return false;
}

export function assertSafeHttpsUrl(value: string, label = 'url'): string {
  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    throw new TelegramApiError(`Invalid ${label}: malformed URL.`, 400);
  }
  if (parsed.protocol !== 'https:' || isPrivateOrLoopbackHost(parsed.hostname)) {
    throw new TelegramApiError(
      `Invalid ${label}: must be a public HTTPS URL.`,
      400,
    );
  }
  return parsed.toString();
}
