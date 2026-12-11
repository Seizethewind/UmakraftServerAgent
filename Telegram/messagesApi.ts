import {assertChatId, assertSafeHttpsUrl} from './restClient.ts';
import type {
  TelegramInlineKeyboardMarkup,
  TelegramRestClient,
} from './restTypes.ts';

export interface SendTelegramMessagePayload {
  text: string;
  parse_mode?: 'MarkdownV2' | 'HTML' | 'Markdown';
  reply_to_message_id?: number;
  message_thread_id?: number;
  disable_notification?: boolean;
  reply_markup?: TelegramInlineKeyboardMarkup | Record<string, unknown>;
}

export interface SendTelegramMediaPayload {
  url: string;
  caption?: string;
  parse_mode?: 'MarkdownV2' | 'HTML' | 'Markdown';
  reply_to_message_id?: number;
  reply_markup?: TelegramInlineKeyboardMarkup | Record<string, unknown>;
}

export type TelegramChatAction =
  | 'typing'
  | 'upload_photo'
  | 'upload_document'
  | 'find_location';

export function createTelegramMessagesApi(client: TelegramRestClient) {
  return {
    sendMessage: (
      chatId: string | number,
      payload: SendTelegramMessagePayload,
    ) =>
      client.call('sendMessage', {
        chat_id: assertChatId(chatId),
        ...payload,
      }),

    editMessageText: (
      chatId: string | number,
      messageId: number,
      payload: Omit<SendTelegramMessagePayload, 'reply_to_message_id'>,
    ) =>
      client.call('editMessageText', {
        chat_id: assertChatId(chatId),
        message_id: messageId,
        ...payload,
      }),

    deleteMessage: (chatId: string | number, messageId: number) =>
      client.call('deleteMessage', {
        chat_id: assertChatId(chatId),
        message_id: messageId,
      }),

    forwardMessage: (
      chatId: string | number,
      fromChatId: string | number,
      messageId: number,
    ) =>
      client.call('forwardMessage', {
        chat_id: assertChatId(chatId),
        from_chat_id: assertChatId(fromChatId, 'fromChatId'),
        message_id: messageId,
      }),

    copyMessage: (
      chatId: string | number,
      fromChatId: string | number,
      messageId: number,
      caption?: string,
    ) =>
      client.call('copyMessage', {
        chat_id: assertChatId(chatId),
        from_chat_id: assertChatId(fromChatId, 'fromChatId'),
        message_id: messageId,
        caption,
      }),

    pinMessage: (
      chatId: string | number,
      messageId: number,
      disableNotification = false,
    ) =>
      client.call('pinChatMessage', {
        chat_id: assertChatId(chatId),
        message_id: messageId,
        disable_notification: disableNotification,
      }),

    unpinMessage: (chatId: string | number, messageId?: number) =>
      client.call('unpinChatMessage', {
        chat_id: assertChatId(chatId),
        message_id: messageId,
      }),

    sendChatAction: (
      chatId: string | number,
      action: TelegramChatAction = 'typing',
    ) =>
      client.call('sendChatAction', {
        chat_id: assertChatId(chatId),
        action,
      }),

    sendPhoto: (chatId: string | number, payload: SendTelegramMediaPayload) =>
      client.call('sendPhoto', {
        chat_id: assertChatId(chatId),
        photo: assertSafeHttpsUrl(payload.url, 'photoUrl'),
        caption: payload.caption,
        parse_mode: payload.parse_mode,
        reply_to_message_id: payload.reply_to_message_id,
        reply_markup: payload.reply_markup,
      }),

    sendAnimation: (chatId: string | number, payload: SendTelegramMediaPayload) =>
      client.call('sendAnimation', {
        chat_id: assertChatId(chatId),
        animation: assertSafeHttpsUrl(payload.url, 'animationUrl'),
        caption: payload.caption,
        parse_mode: payload.parse_mode,
        reply_to_message_id: payload.reply_to_message_id,
        reply_markup: payload.reply_markup,
      }),

    sendMediaBuffer: (
      chatId: string | number,
      kind: 'photo' | 'animation' | 'document',
      file: {buffer: Buffer; mimeType: string; filename: string},
      options?: {caption?: string; parse_mode?: 'MarkdownV2' | 'HTML' | 'Markdown'; reply_to_message_id?: number},
    ) => {
      const method = kind === 'animation' ? 'sendAnimation' : kind === 'document' ? 'sendDocument' : 'sendPhoto';
      const form = new FormData();
      form.append('chat_id', String(assertChatId(chatId)));
      form.append(kind, new Blob([new Uint8Array(file.buffer)], {type: file.mimeType}), file.filename);
      if (options?.caption) form.append('caption', options.caption);
      if (options?.parse_mode) form.append('parse_mode', options.parse_mode);
      if (options?.reply_to_message_id !== undefined) {
        form.append('reply_to_message_id', String(options.reply_to_message_id));
      }
      return client.callMultipart(method, form);
    },

    sendDocument: (
      chatId: string | number,
      payload: SendTelegramMediaPayload,
    ) =>
      client.call('sendDocument', {
        chat_id: assertChatId(chatId),
        document: assertSafeHttpsUrl(payload.url, 'documentUrl'),
        caption: payload.caption,
        parse_mode: payload.parse_mode,
        reply_to_message_id: payload.reply_to_message_id,
        reply_markup: payload.reply_markup,
      }),
  };
}

export type TelegramMessagesApi = ReturnType<typeof createTelegramMessagesApi>;
