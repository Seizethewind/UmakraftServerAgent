import {assertChatId, assertNumericId} from './restClient.ts';
import type {TelegramRestClient} from './restTypes.ts';

export interface RestrictMemberPayload {
  permissions: Record<string, boolean>;
  until_date?: number;
}

export function createTelegramGroupsApi(client: TelegramRestClient) {
  return {
    getChat: (chatId: string | number) =>
      client.call('getChat', {chat_id: assertChatId(chatId)}),

    getChatAdministrators: (chatId: string | number) =>
      client.call('getChatAdministrators', {chat_id: assertChatId(chatId)}),

    getChatMemberCount: (chatId: string | number) =>
      client.call<number>('getChatMemberCount', {chat_id: assertChatId(chatId)}),

    getChatMember: (chatId: string | number, userId: string | number) =>
      client.call('getChatMember', {
        chat_id: assertChatId(chatId),
        user_id: Number(assertNumericId(userId, 'userId')),
      }),

    setChatTitle: (chatId: string | number, title: string) =>
      client.call<boolean>('setChatTitle', {
        chat_id: assertChatId(chatId),
        title,
      }),

    setChatDescription: (chatId: string | number, description: string) =>
      client.call<boolean>('setChatDescription', {
        chat_id: assertChatId(chatId),
        description,
      }),

    banChatMember: (
      chatId: string | number,
      userId: string | number,
      untilDate?: number,
      revokeMessages?: boolean,
    ) =>
      client.call<boolean>('banChatMember', {
        chat_id: assertChatId(chatId),
        user_id: Number(assertNumericId(userId, 'userId')),
        until_date: untilDate,
        revoke_messages: revokeMessages,
      }),

    unbanChatMember: (
      chatId: string | number,
      userId: string | number,
      onlyIfBanned = true,
    ) =>
      client.call<boolean>('unbanChatMember', {
        chat_id: assertChatId(chatId),
        user_id: Number(assertNumericId(userId, 'userId')),
        only_if_banned: onlyIfBanned,
      }),

    restrictChatMember: (
      chatId: string | number,
      userId: string | number,
      payload: RestrictMemberPayload,
    ) =>
      client.call<boolean>('restrictChatMember', {
        chat_id: assertChatId(chatId),
        user_id: Number(assertNumericId(userId, 'userId')),
        ...payload,
      }),

    createForumTopic: (
      chatId: string | number,
      name: string,
      iconColor?: number,
    ) =>
      client.call('createForumTopic', {
        chat_id: assertChatId(chatId),
        name,
        icon_color: iconColor,
      }),

    closeForumTopic: (chatId: string | number, messageThreadId: number) =>
      client.call<boolean>('closeForumTopic', {
        chat_id: assertChatId(chatId),
        message_thread_id: messageThreadId,
      }),
  };
}

export type TelegramGroupsApi = ReturnType<typeof createTelegramGroupsApi>;
