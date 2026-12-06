import type {TurnContext} from '../Context/index.ts';
import {
  createDialogueStateManager,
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
}

export interface ConversationEngine {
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
  const policyStore: ConversationPolicyStore = createConversationPolicyStore(options);
  const stateManager: DialogueStateManager = createDialogueStateManager(options);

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
    planTurn,
    completeTurn,
    getState: stateManager.getState,
    listStates: stateManager.listStates,
    clearState: stateManager.clearState,
    getPolicy: policyStore.getPolicy,
    updatePolicy: policyStore.updatePolicy,
  };
}
