import type {TurnContext} from '../Context/index.ts';
import type {
  ConversationEngine,
  ConversationEvaluation,
  ConversationIntent,
  ConversationStyleId,
  DialoguePhase,
  EmotionSignal,
  ResponseStrategyMode,
  SpeechAct,
} from '../Conversation/index.ts';
import type {LearningStore} from '../Learning/index.ts';
import type {ModelRouter} from '../ModelRouter/index.ts';
import {buildFallbackPrompt} from '../Prompts/index.ts';
import {composeResponse} from '../Response/index.ts';
import type {RouteResponse} from '../types.ts';

export interface ConversationTrace {
  intent: ConversationIntent;
  speechAct: SpeechAct;
  emotion: EmotionSignal;
  phase: DialoguePhase;
  style: ConversationStyleId;
  strategyMode: ResponseStrategyMode;
  activeTopic: string | null;
  turnCount: number;
  evaluation?: ConversationEvaluation;
}

export async function runConversationalTurn(params: {
  ctx: TurnContext;
  modelRouter: ModelRouter;
  learning: LearningStore;
  conversation?: ConversationEngine;
}): Promise<{
  response: RouteResponse;
  modelProvider: string;
  conversationTrace?: ConversationTrace;
}> {
  const {ctx, modelRouter, learning, conversation} = params;
  const plan = conversation?.planTurn(ctx);
  const generated = await modelRouter.generate({
    context: ctx,
    fallbackText: plan?.fallbackReply ?? buildFallbackPrompt(ctx),
    conversationPlan: plan,
  });

  const response = composeResponse(ctx, {ok: true, body: generated.text});
  if (!conversation || !plan) {
    return {response, modelProvider: generated.providerId};
  }

  const done = conversation.completeTurn(ctx, plan, response.replyText);
  learning.recordEvaluation({
    conversationId: ctx.message.conversationId,
    profileId: ctx.personality.id,
    providerId: generated.providerId,
    topic: done.state.activeTopic ?? ctx.topic.topic,
    style: done.state.activeStyle,
    evaluation: done.evaluation,
  });

  return {
    response,
    modelProvider: generated.providerId,
    conversationTrace: {
      intent: plan.analysis.intent,
      speechAct: done.state.speechAct,
      emotion: done.state.emotion,
      phase: done.state.phase,
      style: done.state.activeStyle,
      strategyMode: plan.strategyMode,
      activeTopic: done.state.activeTopic,
      turnCount: done.state.turnCount,
      evaluation: done.evaluation,
    },
  };
}
