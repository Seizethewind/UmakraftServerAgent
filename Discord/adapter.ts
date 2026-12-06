import type {
  LilyAiRouter,
  NormalizedMessage,
  RouteResponse,
} from '../LilyAi/types.ts';
import type {
  DiscordAdapter,
  DiscordConfig,
  DiscordInboundEvent,
  DiscordOutboundMessage,
} from './types.ts';

export function createDiscordAdapter(
  config: DiscordConfig,
  router: LilyAiRouter,
): DiscordAdapter {
  function normalizeEvent(event: DiscordInboundEvent): NormalizedMessage {
    return {
      id: event.messageId,
      channel: 'discord',
      senderId: event.authorId,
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

  return {
    config,
    normalizeEvent,
    formatReply,
    handleEvent,
  };
}
