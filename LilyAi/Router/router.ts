import type {
  CapabilityHandler,
  CapabilityKind,
  LilyAiRouter,
  NormalizedMessage,
  RouteResponse,
  RouteRule,
} from '../types.ts';

function formatReply(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (value === undefined || value === null) {
    return 'Completed with no output.';
  }
  if (
    typeof value === 'object' &&
    'formattedText' in value &&
    typeof (value as {formattedText?: unknown}).formattedText === 'string'
  ) {
    return (value as {formattedText: string}).formattedText;
  }
  return JSON.stringify(value);
}

export interface ExtendedLilyAiRouter extends LilyAiRouter {
  matchRule: (message: NormalizedMessage) => RouteRule | undefined;
}

export function createRouter(): ExtendedLilyAiRouter {
  const routes: RouteRule[] = [];
  const handlers = new Map<CapabilityKind, CapabilityHandler>();

  function registerRoute(rule: RouteRule): void {
    const duplicate = routes.some((existing) => existing.id === rule.id);
    if (duplicate) {
      throw new Error(`Route "${rule.id}" is already registered.`);
    }
    routes.push(rule);
  }

  function registerCapability(
    kind: CapabilityKind,
    handler: CapabilityHandler,
  ): void {
    handlers.set(kind, handler);
  }

  function listRoutes() {
    return routes.map(({id, description, targetKind, targetName}) => ({
      id,
      description,
      targetKind,
      targetName,
    }));
  }

  function matchRule(message: NormalizedMessage): RouteRule | undefined {
    return routes.find((rule) => rule.match(message));
  }

  async function dispatch(message: NormalizedMessage): Promise<RouteResponse> {
    const matched = matchRule(message);
    if (!matched) {
      return {
        ok: false,
        channel: message.channel,
        conversationId: message.conversationId,
        replyText: 'No matching route found for this message.',
        error: 'ROUTE_NOT_FOUND',
      };
    }

    const handler = handlers.get(matched.targetKind);
    if (!handler) {
      return {
        ok: false,
        channel: message.channel,
        conversationId: message.conversationId,
        replyText: `No capability handler registered for "${matched.targetKind}".`,
        error: 'CAPABILITY_UNAVAILABLE',
      };
    }

    try {
      const input = matched.extractInput
        ? matched.extractInput(message)
        : {text: message.text};
      const payload = await handler({
        kind: matched.targetKind,
        target: matched.targetName,
        input,
        source: message,
      });

      return {
        ok: true,
        channel: message.channel,
        conversationId: message.conversationId,
        replyText: formatReply(payload),
        payload,
      };
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : 'Unknown router error';
      return {
        ok: false,
        channel: message.channel,
        conversationId: message.conversationId,
        replyText: `Routing failed: ${reason}`,
        error: reason,
      };
    }
  }

  return {
    registerRoute,
    registerCapability,
    listRoutes,
    matchRule,
    dispatch,
  };
}
