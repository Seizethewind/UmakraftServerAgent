import type {
  TelegramBotApiResponse,
  TelegramClientConfig,
  TelegramConfigStatus,
  TelegramRestClient,
} from './restTypes.ts';
import {
  assertChatId,
  assertNumericId,
  assertSafeHttpsUrl,
  TelegramApiError,
} from './validators.ts';

export {assertChatId, assertNumericId, assertSafeHttpsUrl, TelegramApiError};

const DEFAULT_BASE_URL = 'https://api.telegram.org';
const NUMERIC_ID_REGEX = /^\d{1,20}$/;
const METHOD_NAME_REGEX = /^[a-zA-Z][a-zA-Z0-9_]{1,64}$/;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createTelegramRestClient(
  config: TelegramClientConfig = {},
): TelegramRestClient {
  const botTokenEnvVar = config.botTokenEnvVar ?? 'TELEGRAM_BOT_TOKEN';
  const webhookSecretEnvVar =
    config.webhookSecretEnvVar ?? 'TELEGRAM_WEBHOOK_SECRET';
  const allowedUserIdsEnvVar =
    config.allowedUserIdsEnvVar ?? 'TELEGRAM_ALLOWED_USER_IDS';
  const baseUrl = (config.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
  const maxRetrySec = config.maxRateLimitRetrySeconds ?? 5;

  function getBotToken(): string {
    const token = process.env[botTokenEnvVar]?.trim();
    if (!token) {
      throw new TelegramApiError(
        `Telegram bot token is not configured in ${botTokenEnvVar}.`,
        503,
      );
    }
    return token;
  }

  function getWebhookSecret(): string | undefined {
    const secret = process.env[webhookSecretEnvVar]?.trim();
    return secret && secret.length > 0 ? secret : undefined;
  }

  function getConfigStatus(): TelegramConfigStatus {
    const rawAllowed = process.env[allowedUserIdsEnvVar] ?? '';
    const allowedCount = rawAllowed
      .split(',')
      .map((entry) => entry.trim())
      .filter((entry) => NUMERIC_ID_REGEX.test(entry)).length;

    return {
      hasBotToken: Boolean(process.env[botTokenEnvVar]?.trim()),
      hasWebhookSecret: Boolean(getWebhookSecret()),
      allowedUserCount: allowedCount,
      botTokenEnvVar,
      webhookSecretEnvVar,
      allowedUserIdsEnvVar,
    };
  }

  async function executeCall<T>(
    methodName: string,
    payload: Record<string, unknown> | FormData | undefined,
    attempt: number,
  ): Promise<T> {
    if (!METHOD_NAME_REGEX.test(methodName)) {
      throw new TelegramApiError('Invalid Telegram Bot API method name.', 400);
    }

    const token = getBotToken();
    const url = `${baseUrl}/bot${token}/${methodName}`;
    const isMultipart = typeof FormData !== 'undefined' && payload instanceof FormData;
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: isMultipart ? undefined : {'Content-Type': 'application/json'},
        body: isMultipart ? payload : JSON.stringify(payload ?? {}),
      });
    } catch {
      throw new TelegramApiError(
        `Unable to reach Telegram Bot API for ${methodName}.`,
        502,
      );
    }

    const data = (await response.json().catch(() => ({
      ok: false,
      description: `Telegram API returned HTTP ${response.status}.`,
    }))) as TelegramBotApiResponse<T>;

    if (response.status === 429 || data.error_code === 429) {
      const retrySec = Number(data.parameters?.retry_after ?? 1);
      if (attempt === 0 && retrySec > 0 && retrySec <= maxRetrySec) {
        await sleep(Math.ceil(retrySec * 1000));
        return executeCall<T>(methodName, payload, 1);
      }
      throw new TelegramApiError(
        'Telegram Bot API rate limit exceeded.',
        429,
        429,
        retrySec,
      );
    }

    if (!response.ok || !data.ok) {
      const status = response.status >= 400 ? response.status : 502;
      throw new TelegramApiError(
        data.description ?? `Telegram ${methodName} failed.`,
        status,
        data.error_code,
      );
    }

    return data.result as T;
  }

  return {
    call: <T = unknown>(
      methodName: string,
      payload?: Record<string, unknown>,
    ) => executeCall<T>(methodName, payload, 0),
    callMultipart: <T = unknown>(
      methodName: string,
      formData: FormData,
    ) => executeCall<T>(methodName, formData, 0),
    getWebhookSecret,
    getConfigStatus,
  };
}
