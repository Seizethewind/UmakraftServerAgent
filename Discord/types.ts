import type {
  LilyAiRouter,
  MessageAttachment,
  MessageEmbed,
  NormalizedMessage,
  RouteResponse,
} from '../LilyAi/types.ts';

export interface DiscordConfig {
  botTokenEnvVar: string;
  applicationId?: string;
  commandPrefix?: string;
}

export interface DiscordInboundEvent {
  messageId: string;
  channelId: string;
  guildId?: string;
  authorId: string;
  authorName?: string;
  content: string;
  createdAt: string;
}

export interface DiscordOutboundMessage {
  channelId: string;
  content: string;
  replyToMessageId: string;
  attachments?: MessageAttachment[];
  embed?: MessageEmbed;
}

export interface ResolvedMediaAsset {
  buffer: Buffer;
  mimeType: string;
  filename: string;
}

export type ResolveDiscordMediaFn = (
  attachment: MessageAttachment,
) => Promise<ResolvedMediaAsset | null>;

export interface DiscordAdapter {
  readonly config: DiscordConfig;
  normalizeEvent: (event: DiscordInboundEvent) => NormalizedMessage;
  formatReply: (
    event: DiscordInboundEvent,
    response: RouteResponse,
  ) => DiscordOutboundMessage;
  handleEvent: (event: DiscordInboundEvent) => Promise<DiscordOutboundMessage>;
  sendOutbound: (outbound: DiscordOutboundMessage) => Promise<unknown>;
}
