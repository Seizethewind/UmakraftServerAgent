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
    const existingState = stateManager.getState(ctx.message.conversationId);
    const analysis = analyzeConversationInput({
      text: ctx.message.text,
      topicMatch: ctx.topic,
      recentTurns: ctx.recentTurns,
      dialogueState: existingState,
      profileId: ctx.personality.id,
    });
    const nextState = stateManager.advanceUserTurn(ctx.message.conversationId, analysis);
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
    const updatedState =
      stateManager.recordAssistantTurn(ctx.message.conversationId, replyText) ??
      plan.state;
    const evaluation = evaluateConversationTurn({ctx, plan, replyText});
    return {state: updatedState, evaluation};
  }

  return {
    hydrate: (data) => {
      if (data.states) stateManager.hydrate(data.states);
      if (data.policy) policyStore.hydrate(data.policy);
    },
    planTurn,
    completeTurn,
    getState: stateManager.getState,
    listStates: stateManager.listStates,
    clearState: stateManager.clearState,
    getPolicy: policyStore.getPolicy,
    updatePolicy: policyStore.updatePolicy,
  };
}
