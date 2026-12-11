import type {TurnContext} from '../Context/index.ts';
import type {NormalizedMessage, RouteRule} from '../types.ts';

export type BehaviorAction = 'proceed' | 'ask' | 'confirm';

export interface PendingConfirmation {
  id: string;
  channel: NormalizedMessage['channel'];
  senderId: string;
  conversationId: string;
  toolName: string;
  input: Record<string, unknown>;
  description: string;
  createdAt: string;
  expiresAt: string;
}

export interface BehaviorEvaluation {
  action: BehaviorAction;
  prompt?: string;
  pending?: PendingConfirmation;
  rulesApplied: string[];
}

export interface BehaviorEngine {
  evaluateMissingInput: (ctx: TurnContext) => BehaviorEvaluation | null;
  stageWriteConfirmation: (params: {
    ctx: TurnContext;
    rule: RouteRule;
    toolName: string;
    input: Record<string, unknown>;
  }) => BehaviorEvaluation;
  consumePending: (message: NormalizedMessage) => PendingConfirmation | undefined;
  cancelPending: (message: NormalizedMessage) => PendingConfirmation | undefined;
  consumePendingById: (
    id: string,
    scope: {channel: string; senderId: string; conversationId: string},
  ) => PendingConfirmation | undefined;
  listPending: () => PendingConfirmation[];
}

const CONFIRM_TTL_MS = 5 * 60 * 1000;

const MISSING_INPUT_PROMPTS: Array<[RegExp, string]> = [
  [/^\/?(?:search|websearch)$/i, 'What should I search for? Example: /search TypeScript 5'],
  [/^\/?(?:research|webresearch)$/i, 'Share a topic or public URL to research. Example: /research Model Context Protocol'],
  [/^\/(?:ask|lily)$/i, 'What question should I ask LilyAi? Example: /ask How are Club 1 & 2 pacing?'],
  [/^\/(?:uma|tool)$/i, 'Which tool should I run? Example: /uma uma_version (or /tools to list all).'],
  [/^remember(?:\s+\S+)?$/i, 'To save a fact, use: "remember <key> = <value>".'],
  [/^task add$/i, 'What task title should I add? Example: "task add Review daily quotas".'],
  [/^\/?profile$/i, 'Which profile should I activate? Available: auto, lily, coder, researcher, operator.'],
];

function makeScopeKey(msg: {
  channel: string;
  conversationId: string;
  senderId: string;
}): string {
  return `${msg.channel}:${msg.conversationId}:${msg.senderId}`;
}

export function createBehaviorEngine(): BehaviorEngine {
  const pendingByScope = new Map<string, PendingConfirmation>();
  let seq = 1;

  function purgeExpired(): void {
    const now = Date.now();
    for (const [key, item] of pendingByScope.entries()) {
      if (Date.parse(item.expiresAt) <= now) {
        pendingByScope.delete(key);
      }
    }
  }

  function evaluateMissingInput(ctx: TurnContext): BehaviorEvaluation | null {
    const text = ctx.message.text.trim();
    if (/^remember\s+/i.test(text) && !text.includes('=')) {
      return {
        action: 'ask',
        prompt: 'To save a fact, include "=": "remember <key> = <value>".',
        rulesApplied: ['ask_when_missing_input'],
      };
    }

    for (const [pattern, prompt] of MISSING_INPUT_PROMPTS) {
      if (pattern.test(text)) {
        return {
          action: 'ask',
          prompt,
          rulesApplied: ['ask_when_missing_input', ...ctx.personality.behaviorRules.slice(0, 1)],
        };
      }
    }
    return null;
  }

  function stageWriteConfirmation(params: {
    ctx: TurnContext;
    rule: RouteRule;
    toolName: string;
    input: Record<string, unknown>;
  }): BehaviorEvaluation {
    purgeExpired();
    const {ctx, toolName, input} = params;
    const now = Date.now();
    const pending: PendingConfirmation = {
      id: `cfm-${seq++}`,
      channel: ctx.message.channel,
      senderId: ctx.message.senderId,
      conversationId: ctx.message.conversationId,
      toolName,
      input,
      description: `Execute write tool "${toolName}"`,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + CONFIRM_TTL_MS).toISOString(),
    };
    pendingByScope.set(makeScopeKey(ctx.message), pending);

    return {
      action: 'confirm',
      pending,
      prompt: `Confirmation required (${pending.id}) to run write action "${toolName}". Reply "/confirm" to proceed or "/cancel" to discard (expires in 5m).`,
      rulesApplied: ['confirm_before_write_action'],
    };
  }

  function consumePending(message: NormalizedMessage): PendingConfirmation | undefined {
    purgeExpired();
    const key = makeScopeKey(message);
    const pending = pendingByScope.get(key);
    if (!pending) return undefined;
    pendingByScope.delete(key);
    return pending;
  }

  function cancelPending(message: NormalizedMessage): PendingConfirmation | undefined {
    return consumePending(message);
  }

  function consumePendingById(
    id: string,
    scope: {channel: string; senderId: string; conversationId: string},
  ): PendingConfirmation | undefined {
    purgeExpired();
    const key = makeScopeKey(scope);
    const pending = pendingByScope.get(key);
    if (!pending || pending.id !== id) return undefined;
    pendingByScope.delete(key);
    return pending;
  }

  function listPending(): PendingConfirmation[] {
    purgeExpired();
    return Array.from(pendingByScope.values());
  }

  return {
    evaluateMissingInput,
    stageWriteConfirmation,
    consumePending,
    cancelPending,
    consumePendingById,
    listPending,
  };
}
