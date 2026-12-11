import type {
  BehaviorAction,
  BehaviorEngine,
  PendingConfirmation,
} from '../Behavior/index.ts';
import type {TurnContext} from '../Context/index.ts';
import {composeResponse} from '../Response/index.ts';
import type {RoleManager, RoleProfile} from '../Role/index.ts';
import type {ExtendedLilyAiRouter} from '../Router/index.ts';
import type {NormalizedMessage, RouteResponse, RouteRule} from '../types.ts';

export interface RouteFlowResult {
  response: RouteResponse;
  behaviorAction: BehaviorAction;
  routeMatched?: string;
}

export interface RouteFlowDeps {
  router: ExtendedLilyAiRouter;
  roles: RoleManager;
  behavior: BehaviorEngine;
  isWriteAction?: (rule: RouteRule, effectiveToolName: string) => boolean;
  authorizeTool?: (
    role: RoleProfile,
    toolName: string,
    message: NormalizedMessage,
  ) => string | null;
  executeConfirmedTool?: (
    pending: PendingConfirmation,
    message: NormalizedMessage,
  ) => Promise<RouteResponse>;
}

export async function handleConfirmationTurn(
  ctx: TurnContext,
  deps: RouteFlowDeps,
): Promise<RouteFlowResult | null> {
  const lower = ctx.message.text.trim().toLowerCase();
  const {behavior, authorizeTool, executeConfirmedTool} = deps;

  if (lower === '/cancel' || lower === 'cancel action') {
    const cancelled = behavior.cancelPending(ctx.message);
    return {
      behaviorAction: 'proceed',
      response: composeResponse(ctx, {
        ok: Boolean(cancelled),
        body: cancelled
          ? `Cancelled pending action ${cancelled.id} (${cancelled.toolName}).`
          : 'No pending write confirmation found for this session.',
      }),
    };
  }

  if (lower !== '/confirm' && lower !== 'confirm action') {
    return null;
  }

  const pending = behavior.consumePending(ctx.message);
  if (!pending) {
    return {
      behaviorAction: 'proceed',
      response: composeResponse(ctx, {
        ok: false,
        body: 'No active pending confirmation found (or it expired).',
        error: 'NO_PENDING_CONFIRMATION',
      }),
    };
  }

  const deniedReason = authorizeTool?.(ctx.role, pending.toolName, ctx.message);
  if (deniedReason) {
    return {
      behaviorAction: 'proceed',
      response: composeResponse(ctx, {
        ok: false,
        body: deniedReason,
        error: 'ROLE_FORBIDDEN',
      }),
    };
  }

  if (!executeConfirmedTool) {
    return {
      behaviorAction: 'proceed',
      response: composeResponse(ctx, {
        ok: false,
        body: 'Confirmed executor is unavailable.',
        error: 'EXECUTOR_UNAVAILABLE',
      }),
    };
  }

  const executed = await executeConfirmedTool(pending, ctx.message);
  return {
    behaviorAction: 'proceed',
    response: composeResponse(ctx, {
      ok: executed.ok,
      body: executed.replyText,
      payload: executed.payload,
      error: executed.error,
    }),
  };
}

export async function handleMatchedRouteTurn(
  ctx: TurnContext,
  matchedRule: RouteRule,
  deps: RouteFlowDeps,
): Promise<RouteFlowResult> {
  const {router, roles, behavior, authorizeTool, isWriteAction} = deps;
  const extracted = matchedRule.extractInput
    ? matchedRule.extractInput(ctx.message)
    : {};
  const effectiveTool =
    matchedRule.targetName === 'tool.dispatch' &&
    typeof extracted.toolName === 'string'
      ? extracted.toolName.trim()
      : matchedRule.targetName;

  if (!roles.canInvoke(ctx.role, matchedRule.targetKind)) {
    return {
      behaviorAction: 'proceed',
      routeMatched: matchedRule.id,
      response: composeResponse(ctx, {
        ok: false,
        body: `Role "${ctx.role.id}" is not permitted to invoke "${matchedRule.targetKind}".`,
        error: 'ROLE_FORBIDDEN',
      }),
    };
  }

  const deniedByTool = authorizeTool?.(ctx.role, effectiveTool, ctx.message);
  if (deniedByTool) {
    return {
      behaviorAction: 'proceed',
      routeMatched: matchedRule.id,
      response: composeResponse(ctx, {
        ok: false,
        body: deniedByTool,
        error: 'ROLE_FORBIDDEN',
      }),
    };
  }

  if (!ctx.role.unrestricted && isWriteAction?.(matchedRule, effectiveTool)) {
    const inputPayload =
      matchedRule.targetName === 'tool.dispatch' &&
      extracted.args &&
      typeof extracted.args === 'object'
        ? (extracted.args as Record<string, unknown>)
        : extracted;
    const staged = behavior.stageWriteConfirmation({
      ctx,
      rule: matchedRule,
      toolName: effectiveTool,
      input: inputPayload,
    });
    return {
      behaviorAction: staged.action,
      routeMatched: matchedRule.id,
      response: composeResponse(ctx, {
        ok: true,
        body: staged.prompt ?? 'Confirmation required.',
        payload: staged.pending,
      }),
    };
  }

  const routed = await router.dispatch(ctx.message);
  return {
    behaviorAction: 'proceed',
    routeMatched: matchedRule.id,
    response: composeResponse(ctx, {
      ok: routed.ok,
      body: routed.replyText,
      payload: routed.payload,
      error: routed.error,
    }),
  };
}
