import {assertNonEmptyToken, assertSnowflake} from './restClient.ts';
import type {DiscordRestClient} from './restTypes.ts';

export interface ApplicationCommandPayload {
  name: string;
  description?: string;
  type?: 1 | 2 | 3;
  options?: Array<Record<string, unknown>>;
  default_member_permissions?: string | null;
  dm_permission?: boolean;
}

export interface InteractionCallbackPayload {
  type: number;
  data?: Record<string, unknown>;
}

export function createCommandsApi(client: DiscordRestClient) {
  return {
    listGlobalCommands: (applicationId?: string) =>
      client.request(
        `/applications/${client.getApplicationId(applicationId)}/commands`,
      ),

    createGlobalCommand: (
      payload: ApplicationCommandPayload,
      applicationId?: string,
    ) =>
      client.request(
        `/applications/${client.getApplicationId(applicationId)}/commands`,
        {method: 'POST', body: payload},
      ),

    updateGlobalCommand: (
      commandId: string,
      payload: Partial<ApplicationCommandPayload>,
      applicationId?: string,
    ) =>
      client.request(
        `/applications/${client.getApplicationId(applicationId)}/commands/${assertSnowflake(commandId, 'commandId')}`,
        {method: 'PATCH', body: payload},
      ),

    deleteGlobalCommand: (commandId: string, applicationId?: string) =>
      client.request(
        `/applications/${client.getApplicationId(applicationId)}/commands/${assertSnowflake(commandId, 'commandId')}`,
        {method: 'DELETE'},
      ),

    bulkOverwriteGlobalCommands: (
      commands: ApplicationCommandPayload[],
      applicationId?: string,
    ) =>
      client.request(
        `/applications/${client.getApplicationId(applicationId)}/commands`,
        {method: 'PUT', body: commands},
      ),

    listGuildCommands: (guildId: string, applicationId?: string) =>
      client.request(
        `/applications/${client.getApplicationId(applicationId)}/guilds/${assertSnowflake(guildId, 'guildId')}/commands`,
      ),

    createGuildCommand: (
      guildId: string,
      payload: ApplicationCommandPayload,
      applicationId?: string,
    ) =>
      client.request(
        `/applications/${client.getApplicationId(applicationId)}/guilds/${assertSnowflake(guildId, 'guildId')}/commands`,
        {method: 'POST', body: payload},
      ),

    updateGuildCommand: (
      guildId: string,
      commandId: string,
      payload: Partial<ApplicationCommandPayload>,
      applicationId?: string,
    ) =>
      client.request(
        `/applications/${client.getApplicationId(applicationId)}/guilds/${assertSnowflake(guildId, 'guildId')}/commands/${assertSnowflake(commandId, 'commandId')}`,
        {method: 'PATCH', body: payload},
      ),

    deleteGuildCommand: (
      guildId: string,
      commandId: string,
      applicationId?: string,
    ) =>
      client.request(
        `/applications/${client.getApplicationId(applicationId)}/guilds/${assertSnowflake(guildId, 'guildId')}/commands/${assertSnowflake(commandId, 'commandId')}`,
        {method: 'DELETE'},
      ),

    createInteractionResponse: (
      interactionId: string,
      interactionToken: string,
      payload: InteractionCallbackPayload,
    ) =>
      client.request(
        `/interactions/${assertSnowflake(interactionId, 'interactionId')}/${assertNonEmptyToken(interactionToken, 'interactionToken')}/callback`,
        {method: 'POST', body: payload, authenticated: false},
      ),

    editOriginalResponse: (
      interactionToken: string,
      payload: Record<string, unknown>,
      applicationId?: string,
    ) =>
      client.request(
        `/webhooks/${client.getApplicationId(applicationId)}/${assertNonEmptyToken(interactionToken, 'interactionToken')}/messages/@original`,
        {method: 'PATCH', body: payload, authenticated: false},
      ),

    deleteOriginalResponse: (
      interactionToken: string,
      applicationId?: string,
    ) =>
      client.request(
        `/webhooks/${client.getApplicationId(applicationId)}/${assertNonEmptyToken(interactionToken, 'interactionToken')}/messages/@original`,
        {method: 'DELETE', authenticated: false},
      ),

    createFollowupMessage: (
      interactionToken: string,
      payload: Record<string, unknown>,
      applicationId?: string,
    ) =>
      client.request(
        `/webhooks/${client.getApplicationId(applicationId)}/${assertNonEmptyToken(interactionToken, 'interactionToken')}`,
        {method: 'POST', body: payload, authenticated: false},
      ),
  };
}

export type DiscordCommandsApi = ReturnType<typeof createCommandsApi>;
