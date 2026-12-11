import type {TurnContext} from '../Context/index.ts';
import type {MessageAttachment, MessageEmbed, RouteResponse} from '../types.ts';

export interface ComposeOptions {
  ok: boolean;
  body: string;
  payload?: unknown;
  attachments?: MessageAttachment[];
  embed?: MessageEmbed;
  error?: string;
}

function applyPersonalityTone(ctx: TurnContext, body: string): string {
  const {signOff} = ctx.personality;
  let formatted = body.trim();
  const cleanSignOff = signOff.trim();

  if (cleanSignOff && !formatted.endsWith(cleanSignOff)) {
    formatted = `${formatted}\n${cleanSignOff}`;
  }

  if (ctx.message.channel === 'discord' && formatted.length > 1950) {
    formatted = `${formatted.slice(0, 1940)}...`;
  } else if (ctx.message.channel === 'telegram' && formatted.length > 3800) {
    formatted = `${formatted.slice(0, 3790)}...`;
  }

  return formatted;
}

function normalizeSystemizedEmbed(
  ctx: TurnContext,
  embed?: MessageEmbed,
): MessageEmbed | undefined {
  if (!embed) return undefined;
  const personaName = ctx.agentProfile?.name ?? ctx.personality.name;
  const roleLabel = ctx.personality.roleTitle || ctx.personality.name;
  return {
    ...embed,
    footer: embed.footer?.trim() || `${personaName} · ${roleLabel}`,
  };
}

export function composeResponse(
  ctx: TurnContext,
  options: ComposeOptions,
): RouteResponse {
  const attachments = options.attachments?.slice(0, 2);
  return {
    ok: options.ok,
    channel: ctx.message.channel,
    conversationId: ctx.message.conversationId,
    replyText: applyPersonalityTone(ctx, options.body),
    payload: options.payload,
    attachments: attachments && attachments.length > 0 ? attachments : undefined,
    embed: normalizeSystemizedEmbed(ctx, options.embed),
    error: options.error,
  };
}
