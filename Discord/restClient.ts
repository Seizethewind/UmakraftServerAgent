import type {
  DiscordApiErrorPayload,
  DiscordClientConfig,
  DiscordConfigStatus,
  DiscordQueryParams,
  DiscordRequestOptions,
  DiscordRestClient,
} from './restTypes.ts';

const DEFAULT_BASE_URL = 'https://discord.com/api/v10';
const SNOWFLAKE_REGEX = /^\d{17,20}$/;

export class DiscordApiError extends Error {
  readonly status: number;
  readonly code?: number;
  readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    status: number,
    code?: number,
    retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'DiscordApiError';
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function assertSnowflake(value: string, label = 'ID'): string {
  if (!SNOWFLAKE_REGEX.test(value)) {
    throw new DiscordApiError(
      `Invalid Discord ${label}: expected a 17-20 digit numeric ID.`,
      400,
    );
  }
  return value;
}

export function assertNonEmptyToken(value: string, label: string): string {
  if (!value || /[\s/\\?#]/.test(value)) {
    throw new DiscordApiError(`Invalid Discord ${label}.`, 400);
  }
  return value;
}

function buildUrl(
  baseUrl: string,
  endpoint: string,
  query?: DiscordQueryParams,
): string {
  const normalizedPath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = new URL(`${baseUrl}${normalizedPath}`);

  if (query) {
    for (const [key, val] of Object.entries(query)) {
      if (val !== undefined) {
        url.searchParams.set(key, String(val));
      }
    }
  }
  return url.toString();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createDiscordRestClient(
  config: DiscordClientConfig = {},
): DiscordRestClient {
  const botTokenEnvVar = config.botTokenEnvVar ?? 'DISCORD_BOT_TOKEN';
  const applicationIdEnvVar =
    config.applicationIdEnvVar ?? 'DISCORD_APPLICATION_ID';
  const baseUrl = (config.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
  const maxRetrySec = config.maxRateLimitRetrySeconds ?? 5;

  function getBotToken(): string {
    const token = process.env[botTokenEnvVar]?.trim();
    if (!token) {
      throw new DiscordApiError(
        `Discord bot token is not configured in ${botTokenEnvVar}.`,
        503,
      );
    }
    return token;
  }

  function getApplicationId(overrideId?: string): string {
    const raw = (overrideId ?? process.env[applicationIdEnvVar] ?? '').trim();
    if (!raw) {
      throw new DiscordApiError(
        `Discord application ID is required (pass applicationId or configure ${applicationIdEnvVar}).`,
        400,
      );
    }
    return assertSnowflake(raw, 'applicationId');
  }

  function getConfigStatus(): DiscordConfigStatus {
    return {
      hasBotToken: Boolean(process.env[botTokenEnvVar]?.trim()),
      hasApplicationId: Boolean(process.env[applicationIdEnvVar]?.trim()),
      botTokenEnvVar,
      applicationIdEnvVar,
    };
  }

  async function executeRequest<T>(
    endpoint: string,
    options: DiscordRequestOptions,
    attempt: number,
  ): Promise<T> {
    const method = options.method ?? 'GET';
    const headers: Record<string, string> = {
      'User-Agent': 'LilyAiRouter (https://github.com/lilyai, 1.0)',
    };

    if (options.authenticated !== false) {
      headers.Authorization = `Bot ${getBotToken()}`;
    }
    if (options.formData === undefined && options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (options.reason) {
      headers['X-Audit-Log-Reason'] = encodeURIComponent(options.reason);
    }

    const url = buildUrl(baseUrl, endpoint, options.query);
    const response = await fetch(url, {
      method,
      headers,
      body:
        options.formData !== undefined
          ? options.formData
          : options.body !== undefined
            ? JSON.stringify(options.body)
            : undefined,
    });

    if (response.status === 429) {
      const retryData = (await response.json().catch(() => ({}))) as {
        retry_after?: number;
      };
      const retrySec = Number(
        retryData.retry_after ?? response.headers.get('retry-after') ?? 1,
      );
      if (attempt === 0 && retrySec > 0 && retrySec <= maxRetrySec) {
        await sleep(Math.ceil(retrySec * 1000));
        return executeRequest<T>(endpoint, options, 1);
      }
      throw new DiscordApiError(
        'Discord API rate limit exceeded.',
        429,
        undefined,
        retrySec,
      );
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const text = await response.text();
    const parsed = text ? (JSON.parse(text) as unknown) : undefined;

    if (!response.ok) {
      const errPayload = (parsed ?? {}) as DiscordApiErrorPayload;
      throw new DiscordApiError(
        errPayload.message ?? `Discord API request failed (${response.status}).`,
        response.status,
        errPayload.code,
      );
    }

    return parsed as T;
  }

  return {
    request: <T = unknown>(endpoint: string, options: DiscordRequestOptions = {}) =>
      executeRequest<T>(endpoint, options, 0),
    getApplicationId,
    getConfigStatus,
  };
}
