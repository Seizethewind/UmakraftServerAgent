import {assertSnowflake, DiscordApiError} from './restClient.ts';
import type {DiscordRestClient} from './restTypes.ts';

export interface SendMessagePayload {
  content?: string;
  tts?: boolean;
  embeds?: Array<Record<string, unknown>>;
  components?: Array<Record<string, unknown>>;
  allowed_mentions?: Record<string, unknown>;
  message_reference?: {
    message_id: string;
    channel_id?: string;
    guild_id?: string;
    fail_if_not_exists?: boolean;
  };
}

export interface ListMessagesQuery {
  around?: string;
  before?: string;
  after?: string;
  limit?: number;
}

function encodeEmoji(emoji: string): string {
  const trimmed = emoji.trim();
  if (!trimmed) {
    throw new DiscordApiError('Emoji must be a non-empty string.', 400);
  }
  return encodeURIComponent(trimmed);
}

export function createMessagesApi(client: DiscordRestClient) {
  return {
    listMessages: (channelId: string, query?: ListMessagesQuery) =>
      client.request(
        `/channels/${assertSnowflake(channelId, 'channelId')}/messages`,
        {query: query as Record<string, string | number | undefined>},
      ),

    getMessage: (channelId: string, messageId: string) =>
      client.request(
        `/channels/${assertSnowflake(channelId, 'channelId')}/messages/${assertSnowflake(messageId, 'messageId')}`,
      ),

    sendMessage: (channelId: string, payload: SendMessagePayload) =>
      client.request(
        `/channels/${assertSnowflake(channelId, 'channelId')}/messages`,
        {method: 'POST', body: payload},
      ),

    editMessage: (
      channelId: string,
      messageId: string,
      payload: Partial<SendMessagePayload>,
    ) =>
      client.request(
        `/channels/${assertSnowflake(channelId, 'channelId')}/messages/${assertSnowflake(messageId, 'messageId')}`,
        {method: 'PATCH', body: payload},
      ),

    deleteMessage: (channelId: string, messageId: string, reason?: string) =>
      client.request(
        `/channels/${assertSnowflake(channelId, 'channelId')}/messages/${assertSnowflake(messageId, 'messageId')}`,
        {method: 'DELETE', reason},
      ),

    bulkDeleteMessages: (
      channelId: string,
      messageIds: string[],
      reason?: string,
    ) => {
      const validated = messageIds.map((id) =>
        assertSnowflake(id, 'messageId'),
      );
      return client.request(
        `/channels/${assertSnowflake(channelId, 'channelId')}/messages/bulk-delete`,
        {method: 'POST', body: {messages: validated}, reason},
      );
    },

    pinMessage: (channelId: string, messageId: string, reason?: string) =>
      client.request(
        `/channels/${assertSnowflake(channelId, 'channelId')}/pins/${assertSnowflake(messageId, 'messageId')}`,
        {method: 'PUT', reason},
      ),

    unpinMessage: (channelId: string, messageId: string, reason?: string) =>
      client.request(
        `/channels/${assertSnowflake(channelId, 'channelId')}/pins/${assertSnowflake(messageId, 'messageId')}`,
        {method: 'DELETE', reason},
      ),

    addReaction: (channelId: string, messageId: string, emoji: string) =>
      client.request(
        `/channels/${assertSnowflake(channelId, 'channelId')}/messages/${assertSnowflake(messageId, 'messageId')}/reactions/${encodeEmoji(emoji)}/@me`,
        {method: 'PUT'},
      ),

    removeReaction: (
      channelId: string,
      messageId: string,
      emoji: string,
      userId?: string,
    ) => {
      const targetUser = userId ? assertSnowflake(userId, 'userId') : '@me';
      return client.request(
        `/channels/${assertSnowflake(channelId, 'channelId')}/messages/${assertSnowflake(messageId, 'messageId')}/reactions/${encodeEmoji(emoji)}/${targetUser}`,
        {method: 'DELETE'},
      );
    },

    listReactions: (
      channelId: string,
      messageId: string,
      emoji: string,
      query?: {after?: string; limit?: number},
    ) =>
      client.request(
        `/channels/${assertSnowflake(channelId, 'channelId')}/messages/${assertSnowflake(messageId, 'messageId')}/reactions/${encodeEmoji(emoji)}`,
        {query},
      ),
  };
}

export type DiscordMessagesApi = ReturnType<typeof createMessagesApi>;
