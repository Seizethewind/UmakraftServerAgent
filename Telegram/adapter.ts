import type {
  LilyAiRouter,
  MessageAttachment,
  MessageEmbed,
  NormalizedMessage,
  RouteResponse,
} from '../LilyAi/types.ts';
import {createTelegramApi, type TelegramApi} from './api.ts';
import type {
  ResolveTelegramMediaFn,
  TelegramAdapter,
  TelegramConfig,
  TelegramOutboundMessage,
  TelegramUpdateEvent,
} from './types.ts';

function formatSystemizedTelegramText(text: string, embed?: MessageEmbed): string {
  if (!embed) return text;
  const parts = [text.trim()].filter(Boolean);
  const block: string[] = [];
  if (embed.title) block.push(`📌 ${embed.title}`);
  if (embed.description) block.push(embed.description);
  if (embed.fields?.length) {
    for (const f of embed.fields.slice(0, 8)) {
      block.push(`• ${f.label}: ${f.value}`);
    }
  }
  if (embed.footer) block.push(`— ${embed.footer}`);
  if (block.length > 0) parts.push(block.join('\n'));
  return parts.join('\n\n');
}

export function createTelegramAdapter(
  config: TelegramConfig,
  router: LilyAiRouter,
  api: TelegramApi = createTelegramApi({
    botTokenEnvVar: config.botTokenEnvVar,
    webhookSecretEnvVar: config.webhookSecretEnvVar,
    allowedUserIdsEnvVar: config.allowedUserIdsEnvVar,
  }),
  resolveMedia?: ResolveTelegramMediaFn,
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
      attachments: response.attachments,
      embed: response.embed,
    };
  }

  async function handleUpdate(
    event: TelegramUpdateEvent,
  ): Promise<TelegramOutboundMessage> {
    const normalized = normalizeUpdate(event);
    const response = await router.dispatch(normalized);
    return formatReply(event, response);
  }

  async function sendSingleAttachment(
    outbound: TelegramOutboundMessage,
    att: MessageAttachment,
    caption?: string,
  ): Promise<unknown> {
    const isGif = att.mimeType === 'image/gif' || att.url.toLowerCase().endsWith('.gif');
    if (att.source === 'url' && att.url.startsWith('https://')) {
      return isGif
        ? api.messages.sendAnimation(outbound.chatId, {
            url: att.url,
            caption,
            reply_to_message_id: outbound.replyToMessageId,
          })
        : api.messages.sendPhoto(outbound.chatId, {
            url: att.url,
            caption,
            reply_to_message_id: outbound.replyToMessageId,
          });
    }
    if (resolveMedia) {
      const resolved = await resolveMedia(att);
      if (resolved) {
        return api.messages.sendMediaBuffer(
          outbound.chatId,
          isGif ? 'animation' : 'photo',
          resolved,
          {caption, reply_to_message_id: outbound.replyToMessageId},
        );
      }
    }
    return null;
  }

  async function sendOutbound(outbound: TelegramOutboundMessage): Promise<unknown> {
    const formatted = formatSystemizedTelegramText(outbound.text, outbound.embed);
    const attachments = outbound.attachments ?? [];

    if (attachments.length > 0) {
      const first = attachments[0]!;
      const fitsCaption = formatted.length <= 1000 && attachments.length === 1;
      const sent = await sendSingleAttachment(
        outbound,
        first,
        fitsCaption ? formatted : first.caption,
      );
      for (const extra of attachments.slice(1, 2)) {
        await sendSingleAttachment(outbound, extra, extra.caption);
      }
      if (sent && fitsCaption) return sent;
    }

    return api.messages.sendMessage(outbound.chatId, {
      text: formatted,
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
