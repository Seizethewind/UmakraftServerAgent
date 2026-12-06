import type {CapabilityInvocation} from '../LilyAi/types.ts';
import type {TelegramApi} from './api.ts';
import type {SendTelegramMessagePayload} from './messagesApi.ts';
import {TelegramApiError} from './restClient.ts';

function requireText(input: Record<string, unknown>, key: string): string {
  const value = input[key];
  if (typeof value !== 'string' || !value.trim()) {
    throw new TelegramApiError(
      `Telegram capability requires string field "${key}".`,
      400,
    );
  }
  return value.trim();
}

export function createTelegramCapabilityHandler(api: TelegramApi) {
  return async (invocation: CapabilityInvocation): Promise<unknown> => {
    const {target, input, source} = invocation;
    const chatId =
      typeof input.chatId === 'string' || typeof input.chatId === 'number'
        ? input.chatId
        : source.conversationId;

    switch (target) {
      case 'messages.send':
        return api.messages.sendMessage(
          chatId,
          (input.payload as SendTelegramMessagePayload | undefined) ?? {
            text: requireText(input, 'text'),
          },
        );
      case 'messages.typing':
        return api.messages.sendChatAction(chatId, 'typing');
      case 'commands.get':
        return api.commands.getMyCommands();
      case 'updates.me':
        return api.updates.getMe();
      case 'updates.webhookInfo':
        return api.updates.getWebhookInfo();
      case 'chats.get':
        return api.groups.getChat(chatId);
      case 'chats.memberCount':
        return api.groups.getChatMemberCount(chatId);
      default:
        throw new TelegramApiError(
          `Unsupported Telegram capability target "${target}".`,
          400,
        );
    }
  };
}
