import type {DiscordApi} from './api.ts';
import type {DiscordInboundEvent} from './types.ts';

export const DEFAULT_GATEWAY_URL = 'wss://gateway.discord.gg/?v=10&encoding=json';
export const FULL_GATEWAY_INTENTS = (1 << 0) | (1 << 9) | (1 << 12) | (1 << 15);
export const BASE_GATEWAY_INTENTS = (1 << 0) | (1 << 9) | (1 << 12);

export interface DiscordGatewayPayload {
  op: number;
  d: unknown;
  s?: number | null;
  t?: string | null;
}

export interface DiscordGatewayMessageData {
  id?: string;
  channel_id?: string;
  guild_id?: string;
  content?: string;
  timestamp?: string;
  author?: {
    id?: string;
    username?: string;
    global_name?: string | null;
    bot?: boolean;
  };
  member?: {
    nick?: string | null;
  };
  mentions?: Array<{id?: string}>;
}

export interface DiscordGatewayStatus {
  running: boolean;
  connected: boolean;
  botUserId?: string;
  botUsername?: string;
  processedCount: number;
  reconnectCount: number;
  lastError?: string;
}

export interface DiscordGateway {
  start: () => DiscordGatewayStatus;
  stop: () => DiscordGatewayStatus;
  getStatus: () => DiscordGatewayStatus;
}

export async function resolveGatewaySocketUrl(api: DiscordApi): Promise<string> {
  try {
    const meta = await api.rest.request<{url?: string}>('/gateway/bot');
    if (meta?.url) {
      return `${meta.url.replace(/\/+$/, '')}/?v=10&encoding=json`;
    }
  } catch {
    // Fall back to default public gateway URL
  }
  return DEFAULT_GATEWAY_URL;
}

export function extractDiscordInboundEvent(
  raw: DiscordGatewayMessageData,
  botUserId: string,
): DiscordInboundEvent | null {
  if (!raw.id || !raw.channel_id || !raw.author?.id || raw.author.bot) {
    return null;
  }
  if (raw.author.id === botUserId) {
    return null;
  }

  const rawText = (raw.content ?? '').trim();
  const isDm = !raw.guild_id;
  const mentioned =
    Boolean(botUserId) &&
    (rawText.includes(`<@${botUserId}>`) ||
      rawText.includes(`<@!${botUserId}>`) ||
      Boolean(raw.mentions?.some((m) => m.id === botUserId)));

  const hasPrefix =
    rawText.startsWith('!lily ') ||
    rawText === '!lily' ||
    rawText.startsWith('/lily ') ||
    rawText === '/lily';

  if (!isDm && !mentioned && !hasPrefix) {
    return null;
  }

  const cleanedText = rawText
    .replace(new RegExp(`<@!?${botUserId}>`, 'g'), '')
    .replace(/^!(lily)\b/i, '')
    .trim();

  if (!cleanedText) {
    return null;
  }

  const authorName =
    raw.member?.nick?.trim() ||
    raw.author.global_name?.trim() ||
    raw.author.username?.trim() ||
    undefined;

  return {
    messageId: raw.id,
    channelId: raw.channel_id,
    guildId: raw.guild_id,
    authorId: raw.author.id,
    authorName,
    content: cleanedText,
    createdAt: raw.timestamp ?? new Date().toISOString(),
  };
}

export function createBoundedIdTracker(limit = 500): (id: string) => boolean {
  const seen = new Set<string>();
  return (id: string): boolean => {
    if (seen.has(id)) return false;
    seen.add(id);
    if (seen.size > limit) {
      const oldest = seen.values().next().value;
      if (oldest) seen.delete(oldest);
    }
    return true;
  };
}

export function buildIdentifyPayload(opts: {
  token: string;
  intents: number;
  sessionId: string;
  resumeUrl: string;
  sequence: number | null;
}): Record<string, unknown> {
  if (opts.sessionId && opts.resumeUrl) {
    return {op: 6, d: {token: opts.token, session_id: opts.sessionId, seq: opts.sequence ?? 0}};
  }
  return {
    op: 2,
    d: {
      token: opts.token,
      intents: opts.intents,
      properties: {os: 'linux', browser: 'umakraft-server', device: 'umakraft-server'},
    },
  };
}
