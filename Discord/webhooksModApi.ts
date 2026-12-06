import {assertNonEmptyToken, assertSnowflake} from './restClient.ts';
import type {DiscordRestClient} from './restTypes.ts';

export interface CreateWebhookPayload {
  name: string;
  avatar?: string | null;
}

export interface ExecuteWebhookPayload {
  content?: string;
  username?: string;
  avatar_url?: string;
  embeds?: Array<Record<string, unknown>>;
  components?: Array<Record<string, unknown>>;
}

export interface CreateBanPayload {
  delete_message_seconds?: number;
}

export function createWebhooksModApi(client: DiscordRestClient) {
  return {
    createWebhook: (
      channelId: string,
      payload: CreateWebhookPayload,
      reason?: string,
    ) =>
      client.request(
        `/channels/${assertSnowflake(channelId, 'channelId')}/webhooks`,
        {method: 'POST', body: payload, reason},
      ),

    listChannelWebhooks: (channelId: string) =>
      client.request(
        `/channels/${assertSnowflake(channelId, 'channelId')}/webhooks`,
      ),

    listGuildWebhooks: (guildId: string) =>
      client.request(
        `/guilds/${assertSnowflake(guildId, 'guildId')}/webhooks`,
      ),

    getWebhook: (webhookId: string) =>
      client.request(`/webhooks/${assertSnowflake(webhookId, 'webhookId')}`),

    modifyWebhook: (
      webhookId: string,
      payload: Partial<CreateWebhookPayload> & {channel_id?: string},
      reason?: string,
    ) =>
      client.request(`/webhooks/${assertSnowflake(webhookId, 'webhookId')}`, {
        method: 'PATCH',
        body: payload,
        reason,
      }),

    deleteWebhook: (webhookId: string, reason?: string) =>
      client.request(`/webhooks/${assertSnowflake(webhookId, 'webhookId')}`, {
        method: 'DELETE',
        reason,
      }),

    executeWebhook: (
      webhookId: string,
      webhookToken: string,
      payload: ExecuteWebhookPayload,
      wait = true,
    ) =>
      client.request(
        `/webhooks/${assertSnowflake(webhookId, 'webhookId')}/${assertNonEmptyToken(webhookToken, 'webhookToken')}`,
        {
          method: 'POST',
          query: {wait},
          body: payload,
          authenticated: false,
        },
      ),

    listBans: (
      guildId: string,
      query?: {limit?: number; before?: string; after?: string},
    ) =>
      client.request(`/guilds/${assertSnowflake(guildId, 'guildId')}/bans`, {
        query,
      }),

    createBan: (
      guildId: string,
      userId: string,
      payload: CreateBanPayload = {},
      reason?: string,
    ) =>
      client.request(
        `/guilds/${assertSnowflake(guildId, 'guildId')}/bans/${assertSnowflake(userId, 'userId')}`,
        {method: 'PUT', body: payload, reason},
      ),

    removeBan: (guildId: string, userId: string, reason?: string) =>
      client.request(
        `/guilds/${assertSnowflake(guildId, 'guildId')}/bans/${assertSnowflake(userId, 'userId')}`,
        {method: 'DELETE', reason},
      ),

    kickMember: (guildId: string, userId: string, reason?: string) =>
      client.request(
        `/guilds/${assertSnowflake(guildId, 'guildId')}/members/${assertSnowflake(userId, 'userId')}`,
        {method: 'DELETE', reason},
      ),

    timeoutMember: (
      guildId: string,
      userId: string,
      untilIsoOrNull: string | null,
      reason?: string,
    ) =>
      client.request(
        `/guilds/${assertSnowflake(guildId, 'guildId')}/members/${assertSnowflake(userId, 'userId')}`,
        {
          method: 'PATCH',
          body: {communication_disabled_until: untilIsoOrNull},
          reason,
        },
      ),

    getAuditLogs: (
      guildId: string,
      query?: {user_id?: string; action_type?: number; limit?: number},
    ) =>
      client.request(
        `/guilds/${assertSnowflake(guildId, 'guildId')}/audit-logs`,
        {query},
      ),
  };
}

export type DiscordWebhooksModApi = ReturnType<typeof createWebhooksModApi>;
