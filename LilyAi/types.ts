export type ChannelName = 'discord' | 'telegram' | 'http';

export type CapabilityKind = 'tool' | 'mcp' | 'discord' | 'telegram';

export interface NormalizedMessage {
  id: string;
  channel: ChannelName;
  senderId: string;
  senderName?: string;
  conversationId: string;
  text: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

export type ImageAttachmentSource = 'emote' | 'generated' | 'url';

export interface MessageAttachment {
  id: string;
  source: ImageAttachmentSource;
  mimeType: string;
  url: string;
  alt: string;
  caption?: string;
  emotion?: string;
  mediaId?: string;
}

export interface MessageEmbedField {
  label: string;
  value: string;
  inline?: boolean;
}

export interface MessageEmbed {
  title?: string;
  description?: string;
  fields?: MessageEmbedField[];
  footer?: string;
}

export interface RouteResponse {
  ok: boolean;
  channel: ChannelName;
  conversationId: string;
  replyText: string;
  payload?: unknown;
  attachments?: MessageAttachment[];
  embed?: MessageEmbed;
  error?: string;
}

export interface CapabilityInvocation {
  kind: CapabilityKind;
  target: string;
  input: Record<string, unknown>;
  source: NormalizedMessage;
}

export type CapabilityHandler = (
  invocation: CapabilityInvocation,
) => Promise<unknown>;

export interface RouteRule {
  id: string;
  description: string;
  match: (message: NormalizedMessage) => boolean;
  targetKind: CapabilityKind;
  targetName: string;
  extractInput?: (message: NormalizedMessage) => Record<string, unknown>;
}

export interface LilyAiRouter {
  registerRoute: (rule: RouteRule) => void;
  registerCapability: (kind: CapabilityKind, handler: CapabilityHandler) => void;
  listRoutes: () => ReadonlyArray<Pick<RouteRule, 'id' | 'description' | 'targetKind' | 'targetName'>>;
  dispatch: (message: NormalizedMessage) => Promise<RouteResponse>;
}
