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

export interface RouteResponse {
  ok: boolean;
  channel: ChannelName;
  conversationId: string;
  replyText: string;
  payload?: unknown;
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
