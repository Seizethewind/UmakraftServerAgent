import {assertChatId} from './restClient.ts';
import type {
  TelegramInlineKeyboardMarkup,
  TelegramRestClient,
} from './restTypes.ts';

export interface TelegramBotCommand {
  command: string;
  description: string;
}

export interface TelegramCommandScopePayload {
  scope?: Record<string, unknown>;
  language_code?: string;
}

export interface AnswerCallbackPayload {
  callback_query_id: string;
  text?: string;
  show_alert?: boolean;
  cache_time?: number;
}

export function buildMobileControlKeyboard(): TelegramInlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [
        {text: 'System Status', callback_data: '/status'},
        {text: 'Active Routes', callback_data: '/routes'},
      ],
      [
        {text: 'Tools', callback_data: '/tools'},
        {text: 'MCP Bridges', callback_data: '/mcp'},
      ],
    ],
  };
}

export const DEFAULT_MOBILE_COMMANDS: TelegramBotCommand[] = [
  {command: 'menu', description: 'Show mobile control buttons'},
  {command: 'status', description: 'Inspect LilyAi router status'},
  {command: 'routes', description: 'List registered LilyAi routes'},
  {command: 'tools', description: 'List registered local tools'},
  {command: 'search', description: 'Search the live web'},
  {command: 'research', description: 'Research a topic across top pages'},
  {command: 'ask', description: 'Ask LilyAi Umakraft hub a question'},
  {command: 'uma', description: 'Run a synced Umakraft or MCP tool'},
  {command: 'profile', description: 'Switch active LilyAi personality profile'},
  {command: 'confirm', description: 'Confirm a staged write action'},
  {command: 'mcp_sync', description: 'Sync 30 remote MCP tools from secrets'},
  {command: 'mcp', description: 'List registered MCP capabilities'},
];

export function createTelegramCommandsApi(client: TelegramRestClient) {
  return {
    getMyCommands: (options: TelegramCommandScopePayload = {}) =>
      client.call<TelegramBotCommand[]>('getMyCommands', {...options}),

    setMyCommands: (
      commands: TelegramBotCommand[],
      options: TelegramCommandScopePayload = {},
    ) =>
      client.call<boolean>('setMyCommands', {
        commands,
        ...options,
      }),

    deleteMyCommands: (options: TelegramCommandScopePayload = {}) =>
      client.call<boolean>('deleteMyCommands', {...options}),

    answerCallbackQuery: (payload: AnswerCallbackPayload) =>
      client.call<boolean>('answerCallbackQuery', {...payload}),

    editMessageReplyMarkup: (
      chatId: string | number,
      messageId: number,
      replyMarkup?: TelegramInlineKeyboardMarkup,
    ) =>
      client.call('editMessageReplyMarkup', {
        chat_id: assertChatId(chatId),
        message_id: messageId,
        reply_markup: replyMarkup,
      }),
  };
}

export type TelegramCommandsApi = ReturnType<typeof createTelegramCommandsApi>;
