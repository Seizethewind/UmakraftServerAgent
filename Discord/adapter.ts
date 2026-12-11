import type {
  LilyAiRouter,
  MessageAttachment,
  MessageEmbed,
  NormalizedMessage,
  RouteResponse,
} from '../LilyAi/types.ts';
import {createDiscordApi, type DiscordApi} from './api.ts';
import type {
  DiscordAdapter,
  DiscordConfig,
  DiscordInboundEvent,
  DiscordOutboundMessage,
  ResolveDiscordMediaFn,
} from './types.ts';

function buildDiscordEmbeds(
  embed: MessageEmbed | undefined,
  externalImageUrls: string[],
  firstBinaryFilename?: string,
): Array<Record<string, unknown>> | undefined {
  const embeds: Array<Record<string, unknown>> = [];
  if (embed) {
    const primary: Record<string, unknown> = {color: 0x3b82f6};
    if (embed.title) primary.title = embed.title.slice(0, 256);
    if (embed.description) primary.description = embed.description.slice(0, 4096);
    if (embed.fields?.length) {
      primary.fields = embed.fields.slice(0, 8).map((f) => ({
        name: f.label.slice(0, 256),
        value: f.value.slice(0, 1024),
        inline: Boolean(f.inline),
      }));
    }
    if (embed.footer) primary.footer = {text: embed.footer.slice(0, 2048)};
    if (firstBinaryFilename) {
      primary.image = {url: `attachment://${firstBinaryFilename}`};
    } else if (externalImageUrls[0]) {
      primary.image = {url: externalImageUrls[0]};
    }
    embeds.push(primary);
  } else {
    for (const url of externalImageUrls.slice(0, 2)) {
      embeds.push({color: 0x3b82f6, image: {url}});
    }
  }
  return embeds.length > 0 ? embeds : undefined;
}

export function createDiscordAdapter(
  config: DiscordConfig,
  router: LilyAiRouter,
  api: DiscordApi = createDiscordApi({
    botTokenEnvVar: config.botTokenEnvVar,
  }),
  resolveMedia?: ResolveDiscordMediaFn,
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
      attachments: response.attachments,
      embed: response.embed,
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
    const files: Array<{filename: string; mimeType: string; buffer: Buffer}> = [];
    const externalUrls: string[] = [];

    for (const att of (outbound.attachments ?? []) as MessageAttachment[]) {
      if (att.source === 'url' && att.url.startsWith('https://')) {
        externalUrls.push(att.url);
      } else if (resolveMedia) {
        const resolved = await resolveMedia(att);
        if (resolved) files.push(resolved);
      }
    }

    const embeds = buildDiscordEmbeds(
      outbound.embed,
      externalUrls,
      files[0]?.filename,
    );
    const payload = {
      content: outbound.content,
      embeds,
      message_reference: {
        message_id: outbound.replyToMessageId,
        fail_if_not_exists: false,
      },
    };

    if (files.length > 0) {
      return api.messages.sendMessageWithFiles(outbound.channelId, payload, files);
    }
    return api.messages.sendMessage(outbound.channelId, payload);
  }

  return {
    config,
    normalizeEvent,
    formatReply,
    handleEvent,
    sendOutbound,
  };
}
