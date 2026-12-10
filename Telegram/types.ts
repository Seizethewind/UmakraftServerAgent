import type {NormalizedMessage, RouteResponse} from '../LilyAi/types.ts';

export interface TelegramConfig {
  botTokenEnvVar: string;
  webhookSecretEnvVar?: string;
  allowedUserIdsEnvVar?: string;
  webhookPath?: string;
}

export interface TelegramUpdateEvent {
  updateId: number;
  messageId: number;
  chatId: string;
  fromUserId: string;
  fromName?: string;
  text: string;
  dateIso: string;
}

export interface TelegramOutboundMessage {
  chatId: string;
  text: string;
  replyToMessageId: number;
}

export interface TelegramAdapter {
  readonly config: TelegramConfig;
  normalizeUpdate: (event: TelegramUpdateEvent) => NormalizedMessage;
  formatReply: (
    event: TelegramUpdateEvent,
    response: RouteResponse,
  ) => TelegramOutboundMessage;
  handleUpdate: (event: TelegramUpdateEvent) => Promise<TelegramOutboundMessage>;
  sendOutbound: (outbound: TelegramOutboundMessage) => Promise<unknown>;
}
