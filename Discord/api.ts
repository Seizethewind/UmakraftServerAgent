import {createChannelsApi, type DiscordChannelsApi} from './channelsApi.ts';
import {createCommandsApi, type DiscordCommandsApi} from './commandsApi.ts';
import {createGuildsApi, type DiscordGuildsApi} from './guildsApi.ts';
import {createMessagesApi, type DiscordMessagesApi} from './messagesApi.ts';
import {createDiscordRestClient} from './restClient.ts';
import type {DiscordClientConfig, DiscordRestClient} from './restTypes.ts';
import {
  createWebhooksModApi,
  type DiscordWebhooksModApi,
} from './webhooksModApi.ts';

export interface DiscordApi {
  rest: DiscordRestClient;
  channels: DiscordChannelsApi;
  messages: DiscordMessagesApi;
  commands: DiscordCommandsApi;
  guilds: DiscordGuildsApi;
  moderation: DiscordWebhooksModApi;
}

export function createDiscordApi(config: DiscordClientConfig = {}): DiscordApi {
  const rest = createDiscordRestClient(config);

  return {
    rest,
    channels: createChannelsApi(rest),
    messages: createMessagesApi(rest),
    commands: createCommandsApi(rest),
    guilds: createGuildsApi(rest),
    moderation: createWebhooksModApi(rest),
  };
}
