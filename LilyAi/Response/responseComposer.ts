import type {TurnContext} from '../Context/index.ts';
import type {RouteResponse} from '../types.ts';

export interface ComposeOptions {
  ok: boolean;
  body: string;
  payload?: unknown;
  error?: string;
}

function applyPersonalityTone(ctx: TurnContext, body: string): string {
  const {tone, signOff} = ctx.personality;
  let formatted = body.trim();

  if (tone === 'warm' && !formatted.startsWith('Hi')) {
    formatted = `${formatted}`;
  } else if (tone === 'technical') {
    formatted = `[${ctx.topic.topic}:${ctx.role.id}] ${formatted}`;
  }

  if (signOff.trim()) {
    formatted = `${formatted}\n${signOff.trim()}`;
  }

  if (ctx.message.channel === 'telegram' && formatted.length > 3800) {
    formatted = `${formatted.slice(0, 3790)}...`;
  }

  return formatted;
}

export function composeResponse(
  ctx: TurnContext,
  options: ComposeOptions,
): RouteResponse {
  return {
    ok: options.ok,
    channel: ctx.message.channel,
    conversationId: ctx.message.conversationId,
    replyText: applyPersonalityTone(ctx, options.body),
    payload: options.payload,
    error: options.error,
  };
}
