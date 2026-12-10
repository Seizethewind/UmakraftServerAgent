import type {
  LilyAiRouter,
  NormalizedMessage,
  RouteResponse,
} from '../LilyAi/types.ts';
import {createTelegramApi, type TelegramApi} from './api.ts';
import type {
  TelegramAdapter,
  TelegramConfig,
  TelegramOutboundMessage,
  TelegramUpdateEvent,
} from './types.ts';

export function createTelegramAdapter(
  config: TelegramConfig,
  router: LilyAiRouter,
  api: TelegramApi = createTelegramApi({
    botTokenEnvVar: config.botTokenEnvVar,
    webhookSecretEnvVar: config.webhookSecretEnvVar,
    allowedUserIdsEnvVar: config.allowedUserIdsEnvVar,
  }),
): TelegramAdapter {
  function normalizeUpdate(event: TelegramUpdateEvent): NormalizedMessage {
    return {
      id: String(event.messageId),
      channel: 'telegram',
      senderId: event.fromUserId,
      senderName: event.fromName,
      conversationId: event.chatId,
      text: event.text.trim(),
      timestamp: event.dateIso,
      metadata: {
        updateId: event.updateId,
      },
    };
  }

  function formatReply(
    event: TelegramUpdateEvent,
    response: RouteResponse,
  ): TelegramOutboundMessage {
    return {
      chatId: event.chatId,
      text: response.replyText,
      replyToMessageId: event.messageId,
    };
  }

  async function handleUpdate(
    event: TelegramUpdateEvent,
  ): Promise<TelegramOutboundMessage> {
    const normalized = normalizeUpdate(event);
    const response = await router.dispatch(normalized);
    return formatReply(event, response);
  }

  async function sendOutbound(outbound: TelegramOutboundMessage): Promise<unknown> {
    return api.messages.sendMessage(outbound.chatId, {
      text: outbound.text,
      reply_to_message_id: outbound.replyToMessageId,
    });
  }

  return {
    config,
    normalizeUpdate,
    formatReply,
    handleUpdate,
    sendOutbound,
  };
}
