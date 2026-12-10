import type {
  LilyAiRouter,
  NormalizedMessage,
  RouteResponse,
} from '../LilyAi/types.ts';
import {createDiscordApi, type DiscordApi} from './api.ts';
import type {
  DiscordAdapter,
  DiscordConfig,
  DiscordInboundEvent,
  DiscordOutboundMessage,
} from './types.ts';

export function createDiscordAdapter(
  config: DiscordConfig,
  router: LilyAiRouter,
  api: DiscordApi = createDiscordApi({
    botTokenEnvVar: config.botTokenEnvVar,
  }),
): DiscordAdapter {
  function normalizeEvent(event: DiscordInboundEvent): NormalizedMessage {
    return {
      id: event.messageId,
      channel: 'discord',
      senderId: event.authorId,
      senderName: event.authorName,
      conversationId: event.channelId,
      text: event.content.trim(),
      timestamp: event.createdAt,
      metadata: {
        guildId: event.guildId,
      },
    };
  }

  function formatReply(
    event: DiscordInboundEvent,
    response: RouteResponse,
  ): DiscordOutboundMessage {
    return {
      channelId: event.channelId,
      content: response.replyText,
      replyToMessageId: event.messageId,
    };
  }

  async function handleEvent(
    event: DiscordInboundEvent,
  ): Promise<DiscordOutboundMessage> {
    const normalized = normalizeEvent(event);
    const response = await router.dispatch(normalized);
    return formatReply(event, response);
  }

  async function sendOutbound(outbound: DiscordOutboundMessage): Promise<unknown> {
    return api.messages.sendMessage(outbound.channelId, {
      content: outbound.content,
      message_reference: {
        message_id: outbound.replyToMessageId,
        fail_if_not_exists: false,
      },
    });
  }

  return {
    config,
    normalizeEvent,
    formatReply,
    handleEvent,
    sendOutbound,
  };
}
