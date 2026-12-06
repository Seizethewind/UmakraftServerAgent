import {assertSnowflake} from './restClient.ts';
import type {DiscordRestClient} from './restTypes.ts';

export interface ModifyChannelPayload {
  name?: string;
  topic?: string;
  nsfw?: boolean;
  rate_limit_per_user?: number;
  parent_id?: string | null;
  archived?: boolean;
  locked?: boolean;
}

export interface ChannelPermissionPayload {
  allow?: string;
  deny?: string;
  type: 0 | 1;
}

export interface StartThreadPayload {
  name: string;
  auto_archive_duration?: 60 | 1440 | 4320 | 10080;
  type?: 10 | 11 | 12;
  invitable?: boolean;
  rate_limit_per_user?: number;
}

export function createChannelsApi(client: DiscordRestClient) {
  return {
    getChannel: (channelId: string) =>
      client.request(`/channels/${assertSnowflake(channelId, 'channelId')}`),

    updateChannel: (
      channelId: string,
      payload: ModifyChannelPayload,
      reason?: string,
    ) =>
      client.request(`/channels/${assertSnowflake(channelId, 'channelId')}`, {
        method: 'PATCH',
        body: payload,
        reason,
      }),

    deleteChannel: (channelId: string, reason?: string) =>
      client.request(`/channels/${assertSnowflake(channelId, 'channelId')}`, {
        method: 'DELETE',
        reason,
      }),

    triggerTyping: (channelId: string) =>
      client.request(
        `/channels/${assertSnowflake(channelId, 'channelId')}/typing`,
        {method: 'POST'},
      ),

    setPermission: (
      channelId: string,
      overwriteId: string,
      payload: ChannelPermissionPayload,
      reason?: string,
    ) =>
      client.request(
        `/channels/${assertSnowflake(channelId, 'channelId')}/permissions/${assertSnowflake(overwriteId, 'overwriteId')}`,
        {method: 'PUT', body: payload, reason},
      ),

    deletePermission: (
      channelId: string,
      overwriteId: string,
      reason?: string,
    ) =>
      client.request(
        `/channels/${assertSnowflake(channelId, 'channelId')}/permissions/${assertSnowflake(overwriteId, 'overwriteId')}`,
        {method: 'DELETE', reason},
      ),

    startThreadFromMessage: (
      channelId: string,
      messageId: string,
      payload: StartThreadPayload,
      reason?: string,
    ) =>
      client.request(
        `/channels/${assertSnowflake(channelId, 'channelId')}/messages/${assertSnowflake(messageId, 'messageId')}/threads`,
        {method: 'POST', body: payload, reason},
      ),

    startThread: (
      channelId: string,
      payload: StartThreadPayload,
      reason?: string,
    ) =>
      client.request(
        `/channels/${assertSnowflake(channelId, 'channelId')}/threads`,
        {method: 'POST', body: payload, reason},
      ),

    joinThread: (threadId: string) =>
      client.request(
        `/channels/${assertSnowflake(threadId, 'threadId')}/thread-members/@me`,
        {method: 'PUT'},
      ),

    leaveThread: (threadId: string) =>
      client.request(
        `/channels/${assertSnowflake(threadId, 'threadId')}/thread-members/@me`,
        {method: 'DELETE'},
      ),

    listActiveGuildThreads: (guildId: string) =>
      client.request(
        `/guilds/${assertSnowflake(guildId, 'guildId')}/threads/active`,
      ),

    listArchivedPublicThreads: (
      channelId: string,
      query?: {before?: string; limit?: number},
    ) =>
      client.request(
        `/channels/${assertSnowflake(channelId, 'channelId')}/threads/archived/public`,
        {query},
      ),
  };
}

export type DiscordChannelsApi = ReturnType<typeof createChannelsApi>;
