import type {TurnContext} from '../Context/index.ts';
import {
  createDialogueStateManager,
  type DialogueStateHooks,
  type DialogueStateManager,
} from './dialogueState.ts';
import {evaluateConversationTurn} from './feedbackEvaluator.ts';
import {analyzeConversationInput} from './intentRecognizer.ts';
import {
  createConversationPolicyStore,
  type ConversationPolicyStore,
} from './policy.ts';
import {buildConversationPlan} from './promptBuilder.ts';
import type {
  ConversationEvaluation,
  ConversationPlan,
  ConversationPolicy,
  DialogueState,
} from './types.ts';

export interface ConversationEngineOptions {
  persistDir?: string;
  stateHooks?: DialogueStateHooks;
  onPolicyUpdate?: (policy: ConversationPolicy) => void;
}

export interface ConversationEngine {
  hydrate: (data: {states?: DialogueState[]; policy?: ConversationPolicy}) => void;
  planTurn: (ctx: TurnContext) => ConversationPlan;
  completeTurn: (
    ctx: TurnContext,
    plan: ConversationPlan,
    replyText: string,
  ) => {state: DialogueState; evaluation: ConversationEvaluation};
  getState: (conversationId: string) => DialogueState | undefined;
  listStates: () => DialogueState[];
  clearState: (conversationId: string) => boolean;
  getPolicy: () => ConversationPolicy;
  updatePolicy: (patch: Partial<ConversationPolicy>) => ConversationPolicy;
}

function resolveSpeakerKey(ctx: TurnContext): string {
  const sender = ctx.message.senderId.trim();
  return sender ? `${ctx.message.conversationId}::member:${sender}` : ctx.message.conversationId;
}

export function createConversationEngine(
  options: ConversationEngineOptions = {},
): ConversationEngine {
  const policyStore: ConversationPolicyStore = createConversationPolicyStore({
    persistDir: options.persistDir,
    onUpdate: options.onPolicyUpdate,
  });
  const stateManager: DialogueStateManager = createDialogueStateManager({
    persistDir: options.persistDir,
    hooks: options.stateHooks,
  });

  function planTurn(ctx: TurnContext): ConversationPlan {
    const key = resolveSpeakerKey(ctx);
    const existingState = stateManager.getState(key);
    const analysis = analyzeConversationInput({
      text: ctx.message.text,
      topicMatch: ctx.topic,
      recentTurns: ctx.recentTurns,
      dialogueState: existingState,
      profileId: ctx.personality.id,
    });
    const nextState = stateManager.advanceUserTurn(key, analysis);
    return buildConversationPlan({
      ctx,
      policy: policyStore.getPolicy(),
      state: nextState,
      analysis,
    });
  }

  function completeTurn(
    ctx: TurnContext,
    plan: ConversationPlan,
    replyText: string,
  ): {state: DialogueState; evaluation: ConversationEvaluation} {
    const key = resolveSpeakerKey(ctx);
    const updatedState =
      stateManager.recordAssistantTurn(key, replyText) ??
      plan.state;
    const evaluation = evaluateConversationTurn({ctx, plan, replyText});
    return {state: updatedState, evaluation};
  }

  function getState(conversationId: string): DialogueState | undefined {
    const exact = stateManager.getState(conversationId);
    if (exact) return exact;
    const prefix = `${conversationId}::member:`;
    return stateManager
      .listStates()
      .filter((s) => s.conversationId.startsWith(prefix))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  }

  function clearState(conversationId: string): boolean {
    let cleared = stateManager.clearState(conversationId);
    const prefix = `${conversationId}::member:`;
    for (const s of stateManager.listStates()) {
      if (s.conversationId.startsWith(prefix)) {
        cleared = stateManager.clearState(s.conversationId) || cleared;
      }
    }
    return cleared;
  }

  return {
    hydrate: (data) => {
      if (data.states) stateManager.hydrate(data.states);
      if (data.policy) policyStore.hydrate(data.policy);
    },
    planTurn,
    completeTurn,
    getState,
    listStates: stateManager.listStates,
    clearState,
    getPolicy: policyStore.getPolicy,
    updatePolicy: policyStore.updatePolicy,
  };
}
