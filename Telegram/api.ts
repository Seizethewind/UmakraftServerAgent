import {
  createTelegramCommandsApi,
  type TelegramCommandsApi,
} from './commandsApi.ts';
import {
  createTelegramGroupsApi,
  type TelegramGroupsApi,
} from './groupsApi.ts';
import {
  createTelegramMessagesApi,
  type TelegramMessagesApi,
} from './messagesApi.ts';
import {createTelegramRestClient} from './restClient.ts';
import type {TelegramClientConfig, TelegramRestClient} from './restTypes.ts';
import {
  createTelegramUpdatesApi,
  type TelegramUpdatesApi,
} from './updatesApi.ts';

export interface TelegramApi {
  rest: TelegramRestClient;
  messages: TelegramMessagesApi;
  commands: TelegramCommandsApi;
  updates: TelegramUpdatesApi;
  groups: TelegramGroupsApi;
}

export function createTelegramApi(
  config: TelegramClientConfig = {},
): TelegramApi {
  const rest = createTelegramRestClient(config);

  return {
    rest,
    messages: createTelegramMessagesApi(rest),
    commands: createTelegramCommandsApi(rest),
    updates: createTelegramUpdatesApi(rest),
    groups: createTelegramGroupsApi(rest),
  };
}
