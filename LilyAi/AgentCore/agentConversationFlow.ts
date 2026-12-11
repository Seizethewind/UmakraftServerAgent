import type {McpSecretSyncer} from '../../Mcp/index.ts';
import type {ToolRegistry} from '../../Tools/index.ts';
import {prepareAuthorizedLlmTools} from '../agentToolWiring.ts';
import type {BehaviorAction, BehaviorEngine} from '../Behavior/index.ts';
import type {TurnContext} from '../Context/index.ts';
import type {
  ConversationEngine,
  ConversationEvaluation,
  ConversationIntent,
  ConversationPlan,
  ConversationStyleId,
  DialoguePhase,
  EmotionSignal,
  ResponseStrategyMode,
  SpeechAct,
} from '../Conversation/index.ts';
import type {LearningStore} from '../Learning/index.ts';
import type {LlmChatMessage, ModelRouter} from '../ModelRouter/index.ts';
import {buildFallbackPrompt} from '../Prompts/index.ts';
import {composeResponse} from '../Response/index.ts';
import type {RoleManager, RoleProfile} from '../Role/index.ts';
import type {MessageAttachment, MessageEmbed, NormalizedMessage, RouteResponse} from '../types.ts';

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

export interface ConversationalTurnParams {
  ctx: TurnContext;
  modelRouter: ModelRouter;
  learning: LearningStore;
  conversation?: ConversationEngine;
  tools?: ToolRegistry;
  mcpSync?: McpSecretSyncer;
  behavior?: BehaviorEngine;
  roles?: RoleManager;
  authorizeTool?: (role: RoleProfile, toolName: string, message: NormalizedMessage) => string | null;
}

const MAX_TOOL_ROUNDS = 4;

function serializeToolResult(output: unknown): string {
  if (typeof output === 'string') return output.slice(0, 3500);
  if (output && typeof output === 'object' && typeof (output as {formattedText?: unknown}).formattedText === 'string') {
    return (output as {formattedText: string}).formattedText.slice(0, 3500);
  }
  try {
    return JSON.stringify(output ?? {ok: true}).slice(0, 3500);
  } catch {
    return String(output).slice(0, 3500);
  }
}

function attachToolSummary(plan: ConversationPlan, names: string[]): ConversationPlan {
  if (names.length === 0) return plan;
  const preview = names.slice(0, 35).join(', ');
  const suffix = names.length > 35 ? ` (+${names.length - 35} more)` : '';
  const imgHint = names.includes('lily_attach_image')
    ? ' You may call lily_attach_image (up to 2 per reply) to attach an EmotePool reaction, generated image, or safe https:// URL, plus optional embedTitle/embedFields.'
    : '';
  return {...plan, systemPrompt: `${plan.systemPrompt}\nAvailable tools (${names.length}): ${preview}${suffix}.${imgHint}`};
}

export async function runConversationalTurn(params: ConversationalTurnParams): Promise<{
  response: RouteResponse;
  modelProvider: string;
  behaviorAction?: BehaviorAction;
  conversationTrace?: ConversationTrace;
}> {
  const {ctx, modelRouter, learning, conversation, tools, mcpSync, behavior, authorizeTool} = params;
  const basePlan = conversation?.planTurn(ctx);
  const prepared = tools
    ? await prepareAuthorizedLlmTools(tools, ctx.role, mcpSync, ctx.personality.toolGroups)
    : {declarations: [], registryNameByLlmName: new Map<string, string>()};

  const plan = basePlan
    ? attachToolSummary(basePlan, Array.from(prepared.registryNameByLlmName.values()))
    : undefined;
  const fallbackText = plan?.fallbackReply ?? buildFallbackPrompt(ctx);
  let messages: LlmChatMessage[] = plan?.chatMessages
    ? [...plan.chatMessages]
    : [{role: 'user', content: ctx.message.text.trim()}];

  let providerId = 'deterministic';
  let finalBody = '';
  let behaviorAction: BehaviorAction = 'proceed';
  const turnAttachments: MessageAttachment[] = [];
  let turnEmbed: MessageEmbed | undefined;

  for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
    const generated = await modelRouter.generate({
      context: ctx,
      fallbackText,
      conversationPlan: plan,
      tools: prepared.declarations,
      messagesOverride: messages,
    });
    providerId = generated.providerId;
    if (!generated.toolCalls?.length || !tools) {
      finalBody = generated.text || fallbackText;
      break;
    }

    const writeCall = !ctx.role.unrestricted
      ? generated.toolCalls.find((call) => {
          const regName = prepared.registryNameByLlmName.get(call.name) ?? call.name;
          return tools.list().find((t) => t.name === regName)?.accessLevel === 'write';
        })
      : undefined;
    if (writeCall && behavior) {
      const regName = prepared.registryNameByLlmName.get(writeCall.name) ?? writeCall.name;
      const denied = authorizeTool?.(ctx.role, regName, ctx.message);
      if (denied) {
        finalBody = denied;
        break;
      }
      const staged = behavior.stageWriteConfirmation({
        ctx,
        rule: {id: 'agent.tool.write', description: regName, match: () => false, targetKind: 'tool', targetName: regName},
        toolName: regName,
        input: writeCall.arguments,
      });
      behaviorAction = staged.action;
      finalBody = staged.prompt ?? `Reply /confirm to run "${regName}" or /cancel to skip.`;
      break;
    }

    messages = [...messages, {role: 'assistant', content: generated.text, toolCalls: generated.toolCalls}];
    for (const call of generated.toolCalls) {
      const regName = prepared.registryNameByLlmName.get(call.name) ?? call.name;
      const denied = authorizeTool?.(ctx.role, regName, ctx.message);
      const resultText = denied
        ? `Permission denied: ${denied}`
        : serializeToolResult(
            await (async () => {
              const res = await tools.execute(regName, call.arguments, {
                channel: ctx.message.channel,
                senderId: ctx.message.senderId,
                conversationId: ctx.message.conversationId,
              });
              if (res.ok && res.output && typeof res.output === 'object') {
                const bag = res.output as {__lilyAttachment?: MessageAttachment; __lilyEmbed?: MessageEmbed};
                if (bag.__lilyAttachment && turnAttachments.length < 2) turnAttachments.push(bag.__lilyAttachment);
                if (bag.__lilyEmbed) turnEmbed = bag.__lilyEmbed;
              }
              return res.ok ? res.output : {error: res.error ?? 'Tool execution failed.'};
            })(),
          );
      messages.push({role: 'tool', toolCallId: call.id, name: call.name, content: resultText});
    }
  }

  if (!finalBody) finalBody = fallbackText;
  const response = composeResponse(ctx, {
    ok: true,
    body: finalBody,
    attachments: turnAttachments.length > 0 ? turnAttachments : undefined,
    embed: turnEmbed,
  });
  if (!conversation || !basePlan) {
    return {response, modelProvider: providerId, behaviorAction};
  }

  const done = conversation.completeTurn(ctx, basePlan, response.replyText);
  learning.recordEvaluation({
    conversationId: ctx.message.conversationId,
    profileId: ctx.personality.id,
    providerId,
    topic: done.state.activeTopic ?? ctx.topic.topic,
    style: done.state.activeStyle,
    evaluation: done.evaluation,
  });

  return {
    response,
    modelProvider: providerId,
    behaviorAction,
    conversationTrace: {
      intent: basePlan.analysis.intent,
      speechAct: done.state.speechAct,
      emotion: done.state.emotion,
      phase: done.state.phase,
      style: done.state.activeStyle,
      strategyMode: basePlan.strategyMode,
      activeTopic: done.state.activeTopic,
      turnCount: done.state.turnCount,
      evaluation: done.evaluation,
    },
  };
}
