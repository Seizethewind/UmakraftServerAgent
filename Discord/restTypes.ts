export type DiscordRequestMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type DiscordQueryParams = Record<
  string,
  string | number | boolean | undefined
>;

export interface DiscordRequestOptions {
  method?: DiscordRequestMethod;
  query?: DiscordQueryParams;
  body?: unknown;
  formData?: FormData;
  reason?: string;
  authenticated?: boolean;
}

export interface DiscordClientConfig {
  botTokenEnvVar?: string;
  applicationIdEnvVar?: string;
  baseUrl?: string;
  maxRateLimitRetrySeconds?: number;
}

export interface DiscordApiErrorPayload {
  code?: number;
  message?: string;
  errors?: unknown;
}

export interface DiscordConfigStatus {
  hasBotToken: boolean;
  hasApplicationId: boolean;
  botTokenEnvVar: string;
  applicationIdEnvVar: string;
}

export interface DiscordRestClient {
  request: <T = unknown>(
    endpoint: string,
    options?: DiscordRequestOptions,
  ) => Promise<T>;
  getApplicationId: (overrideId?: string) => string;
  getConfigStatus: () => DiscordConfigStatus;
}
