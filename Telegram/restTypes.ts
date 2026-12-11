export interface TelegramBotApiResponse<T = unknown> {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
  parameters?: {
    retry_after?: number;
    migrate_to_chat_id?: number;
  };
}

export interface TelegramClientConfig {
  botTokenEnvVar?: string;
  webhookSecretEnvVar?: string;
  allowedUserIdsEnvVar?: string;
  baseUrl?: string;
  maxRateLimitRetrySeconds?: number;
}

export interface TelegramConfigStatus {
  hasBotToken: boolean;
  hasWebhookSecret: boolean;
  allowedUserCount: number;
  botTokenEnvVar: string;
  webhookSecretEnvVar: string;
  allowedUserIdsEnvVar: string;
}

export interface TelegramInlineKeyboardButton {
  text: string;
  callback_data?: string;
  url?: string;
}

export interface TelegramInlineKeyboardMarkup {
  inline_keyboard: TelegramInlineKeyboardButton[][];
}

export interface TelegramRawUser {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  last_name?: string;
  username?: string;
}

export interface TelegramRawChat {
  id: number;
  type: string;
  title?: string;
  username?: string;
}

export interface TelegramRawMessage {
  message_id: number;
  from?: TelegramRawUser;
  chat: TelegramRawChat;
  date: number;
  text?: string;
  message_thread_id?: number;
}

export interface TelegramRawCallbackQuery {
  id: string;
  from: TelegramRawUser;
  message?: TelegramRawMessage;
  data?: string;
}

export interface TelegramRawUpdate {
  update_id: number;
  message?: TelegramRawMessage;
  edited_message?: TelegramRawMessage;
  callback_query?: TelegramRawCallbackQuery;
}

export interface TelegramRestClient {
  call: <T = unknown>(
    methodName: string,
    payload?: Record<string, unknown>,
  ) => Promise<T>;
  callMultipart: <T = unknown>(
    methodName: string,
    formData: FormData,
  ) => Promise<T>;
  getWebhookSecret: () => string | undefined;
  getConfigStatus: () => TelegramConfigStatus;
}
