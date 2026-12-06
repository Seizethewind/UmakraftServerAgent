import {assertSnowflake} from './restClient.ts';
import type {DiscordRestClient} from './restTypes.ts';

export interface CreateGuildChannelPayload {
  name: string;
  type?: number;
  topic?: string;
  parent_id?: string;
  nsfw?: boolean;
}

export interface RolePayload {
  name?: string;
  permissions?: string;
  color?: number;
  hoist?: boolean;
  mentionable?: boolean;
}

export interface ModifyMemberPayload {
  nick?: string | null;
  roles?: string[];
  mute?: boolean;
  deaf?: boolean;
  channel_id?: string | null;
  communication_disabled_until?: string | null;
}

export function createGuildsApi(client: DiscordRestClient) {
  return {
    getGuild: (guildId: string, withCounts = true) =>
      client.request(`/guilds/${assertSnowflake(guildId, 'guildId')}`, {
        query: {with_counts: withCounts},
      }),

    listGuildChannels: (guildId: string) =>
      client.request(
        `/guilds/${assertSnowflake(guildId, 'guildId')}/channels`,
      ),

    createGuildChannel: (
      guildId: string,
      payload: CreateGuildChannelPayload,
      reason?: string,
    ) =>
      client.request(
        `/guilds/${assertSnowflake(guildId, 'guildId')}/channels`,
        {method: 'POST', body: payload, reason},
      ),

    listMembers: (
      guildId: string,
      query?: {limit?: number; after?: string},
    ) =>
      client.request(
        `/guilds/${assertSnowflake(guildId, 'guildId')}/members`,
        {query},
      ),

    searchMembers: (guildId: string, queryText: string, limit = 25) =>
      client.request(
        `/guilds/${assertSnowflake(guildId, 'guildId')}/members/search`,
        {query: {query: queryText, limit}},
      ),

    getMember: (guildId: string, userId: string) =>
      client.request(
        `/guilds/${assertSnowflake(guildId, 'guildId')}/members/${assertSnowflake(userId, 'userId')}`,
      ),

    modifyMember: (
      guildId: string,
      userId: string,
      payload: ModifyMemberPayload,
      reason?: string,
    ) =>
      client.request(
        `/guilds/${assertSnowflake(guildId, 'guildId')}/members/${assertSnowflake(userId, 'userId')}`,
        {method: 'PATCH', body: payload, reason},
      ),

    addMemberRole: (
      guildId: string,
      userId: string,
      roleId: string,
      reason?: string,
    ) =>
      client.request(
        `/guilds/${assertSnowflake(guildId, 'guildId')}/members/${assertSnowflake(userId, 'userId')}/roles/${assertSnowflake(roleId, 'roleId')}`,
        {method: 'PUT', reason},
      ),

    removeMemberRole: (
      guildId: string,
      userId: string,
      roleId: string,
      reason?: string,
    ) =>
      client.request(
        `/guilds/${assertSnowflake(guildId, 'guildId')}/members/${assertSnowflake(userId, 'userId')}/roles/${assertSnowflake(roleId, 'roleId')}`,
        {method: 'DELETE', reason},
      ),

    listRoles: (guildId: string) =>
      client.request(`/guilds/${assertSnowflake(guildId, 'guildId')}/roles`),

    createRole: (guildId: string, payload: RolePayload, reason?: string) =>
      client.request(`/guilds/${assertSnowflake(guildId, 'guildId')}/roles`, {
        method: 'POST',
        body: payload,
        reason,
      }),

    updateRole: (
      guildId: string,
      roleId: string,
      payload: RolePayload,
      reason?: string,
    ) =>
      client.request(
        `/guilds/${assertSnowflake(guildId, 'guildId')}/roles/${assertSnowflake(roleId, 'roleId')}`,
        {method: 'PATCH', body: payload, reason},
      ),

    deleteRole: (guildId: string, roleId: string, reason?: string) =>
      client.request(
        `/guilds/${assertSnowflake(guildId, 'guildId')}/roles/${assertSnowflake(roleId, 'roleId')}`,
        {method: 'DELETE', reason},
      ),
  };
}

export type DiscordGuildsApi = ReturnType<typeof createGuildsApi>;
