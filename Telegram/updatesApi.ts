import {assertSafeHttpsUrl} from './restClient.ts';
import type {TelegramRawUpdate, TelegramRestClient} from './restTypes.ts';

export interface SetWebhookPayload {
  url: string;
  max_connections?: number;
  allowed_updates?: string[];
  drop_pending_updates?: boolean;
  secret_token?: string;
}

export interface GetUpdatesQuery {
  offset?: number;
  limit?: number;
  timeout?: number;
  allowed_updates?: string[];
}

export function createTelegramUpdatesApi(client: TelegramRestClient) {
  return {
    getMe: () => client.call('getMe'),

    getWebhookInfo: () => client.call('getWebhookInfo'),

    setWebhook: (payload: SetWebhookPayload) => {
      const secret = payload.secret_token ?? client.getWebhookSecret();
      return client.call<boolean>('setWebhook', {
        url: assertSafeHttpsUrl(payload.url, 'webhookUrl'),
        max_connections: payload.max_connections,
        allowed_updates: payload.allowed_updates,
        drop_pending_updates: payload.drop_pending_updates,
        secret_token: secret,
      });
    },

    deleteWebhook: (dropPendingUpdates = false) =>
      client.call<boolean>('deleteWebhook', {
        drop_pending_updates: dropPendingUpdates,
      }),

    getUpdates: (query: GetUpdatesQuery = {}) =>
      client.call<TelegramRawUpdate[]>('getUpdates', {...query}),
  };
}

export type TelegramUpdatesApi = ReturnType<typeof createTelegramUpdatesApi>;
