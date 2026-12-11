import type {McpSecretSyncer} from '../../Mcp/index.ts';
import type {ToolRegistry} from '../../Tools/index.ts';
import type {AgentProfileStore} from '../AgentProfile/index.ts';
import type {PersistenceTracker, UsageLogStore} from '../Database/index.ts';
import {buildCodingProjectContext} from '../CodingAgent/projectMemorySync.ts';
import {buildGatewayLilyLockPrefix} from '../Conversation/index.ts';
import type {KnowledgeStore} from '../Knowledge/knowledgeStore.ts';
import type {ProjectBlueprintStore} from '../Memory/index.ts';
import type {LlmChatMessage, ModelRouter} from '../ModelRouter/index.ts';
import {classifyToolOutputsForSelfHeal, GatewayTurnGuard} from './codingErrorClassifier.ts';
import {applyContextBudget, resolveTaskSessionId, syncTaskSessionAndContext} from './contextBudgeter.ts';
import type {GatewayRuntime} from './gatewayRuntime.ts';
import {buildCodingKnowledgeContext, extractLatestUserQuery} from './knowledgeContext.ts';
import {normalizeIncomingConversation} from './openAiMessageMapper.ts';
import {UpstreamGatewayError, type GatewayRawToolCall, type OpenAiChatRequest} from './openAiTypes.ts';
import type {CodingTaskSessionStore, RouterResilienceStore} from './resilienceTypes.ts';
import {buildChatCompletionJson, OpenAiSseWriter} from './sseFormatter.ts';
import {dispatchWithRouterFailover} from './streamFailover.ts';
import {prepareGatewayTools, runServerGatewayTool} from './toolBridge.ts';
import type {ApiKeyStore, VerifiedApiKeyIdentity} from './types.ts';
import {resolveRouterPrimaryTarget} from './upstreamAdapter.ts';

export interface CodingExecutorDeps {
  modelRouter: ModelRouter;
  knowledge: KnowledgeStore;
  projectMemory?: ProjectBlueprintStore;
  persistence?: PersistenceTracker;
  tools?: ToolRegistry;
  mcpSync?: McpSecretSyncer;
  usageLogs?: UsageLogStore;
  apiKeys?: ApiKeyStore;
  resilience?: RouterResilienceStore;
  taskSessions?: CodingTaskSessionStore;
  gateway?: GatewayRuntime;
  agentProfile?: AgentProfileStore;
  maxContextChars?: number;
}

export async function executeCodingChatCompletion(params: {
  deps: CodingExecutorDeps;
  key: VerifiedApiKeyIdentity;
  request: OpenAiChatRequest;
  sse?: OpenAiSseWriter;
  taskId?: string;
  projectId?: string;
}): Promise<ReturnType<typeof buildChatCompletionJson> | null> {
  const {deps, key, request, sse} = params;
  if (!Array.isArray(request.messages) || request.messages.length === 0) {
    throw new UpstreamGatewayError(400, 'invalid_messages', 'Field "messages" must be a non-empty array.');
  }

  const resilience = deps.resilience ?? deps.gateway?.resilience;
  const taskSessions = deps.taskSessions ?? deps.gateway?.taskSessions;
  const maxToolRounds = resilience?.getConfig().maxToolRounds ?? 8;
  const startMs = Date.now();
  const completionId = `chatcmpl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const created = Math.floor(Date.now() / 1000);
  const {callerSystemPrompt, history} = normalizeIncomingConversation(request.messages);

  let systemPrompt = callerSystemPrompt;
  if (key.enforceLilyCharacter) {
    const lilyPrefix = buildGatewayLilyLockPrefix(deps.agentProfile?.getProfile());
    systemPrompt = systemPrompt ? `${lilyPrefix}\n\n${systemPrompt}` : lilyPrefix;
  }
  if (key.injectKnowledge) {
    const query = extractLatestUserQuery(request.messages);
    const [rag, projCtx] = await Promise.all([
      buildCodingKnowledgeContext({query, knowledge: deps.knowledge, persistence: deps.persistence}),
      params.projectId && deps.projectMemory
        ? buildCodingProjectContext({projectId: params.projectId, query, projectMemory: deps.projectMemory, persistence: deps.persistence})
        : Promise.resolve(''),
    ]);
    if (projCtx) systemPrompt = systemPrompt ? `${systemPrompt}\n\n${projCtx}` : projCtx;
    if (rag.block) systemPrompt = systemPrompt ? `${systemPrompt}\n\n${rag.block}` : rag.block;
  }

  const selfHeal = classifyToolOutputsForSelfHeal(history, deps.knowledge);
  if (selfHeal.promptHint) systemPrompt = systemPrompt ? `${systemPrompt}\n\n${selfHeal.promptHint}` : selfHeal.promptHint;

  systemPrompt = syncTaskSessionAndContext({
    taskSessions,
    keyId: key.id,
    taskId: resolveTaskSessionId(params.taskId, request),
    systemPrompt,
    messages: history,
    detectedNote: selfHeal.detectedNote,
  });

  const preparedTools = await prepareGatewayTools({key, clientTools: request.tools, tools: deps.tools, mcpSync: deps.mcpSync});
  const allowedToolNames = new Set(preparedTools.declarations.map((d) => d.name));
  const guard = new GatewayTurnGuard();
  const maxTokens = typeof request.max_completion_tokens === 'number' ? request.max_completion_tokens : request.max_tokens;

  let messages: LlmChatMessage[] = applyContextBudget(systemPrompt, history, deps.maxContextChars).messages;
  let totalPrompt = 0;
  let totalCompletion = 0;
  let finalModel = resolveRouterPrimaryTarget(deps.modelRouter, request.model).primaryModel || 'auto';
  let finalProviderId = deps.modelRouter.getActiveProviderId();
  let finalText = '';
  let finalClientCalls: GatewayRawToolCall[] | undefined;
  let finishReason: 'stop' | 'tool_calls' | 'length' = 'stop';

  for (let round = 0; round < maxToolRounds; round += 1) {
    messages = applyContextBudget(systemPrompt, messages, deps.maxContextChars).messages;
    const output = await dispatchWithRouterFailover({
      modelRouter: deps.modelRouter,
      resilience,
      input: {
        requestedModel: request.model,
        systemPrompt,
        messages,
        tools: preparedTools.declarations.length > 0 ? preparedTools.declarations : undefined,
        temperature: typeof request.temperature === 'number' ? request.temperature : undefined,
        maxTokens,
        toolChoice: request.tool_choice,
        stream: Boolean(sse),
        onDelta: sse ? (delta) => sse.writeDeltaText(finalModel, delta) : undefined,
      },
    });

    totalPrompt += output.promptTokens;
    totalCompletion += output.completionTokens;
    finalModel = output.modelName;
    finalProviderId = output.providerId;
    finishReason = output.finishReason;

    if (output.toolCalls?.length) {
      const invalidFeedback = guard.findInvalidToolFeedback(output.toolCalls, allowedToolNames);
      if (invalidFeedback) {
        if (invalidFeedback.fatalReason) {
          finalText = invalidFeedback.fatalReason;
          finishReason = 'stop';
          break;
        }
        messages = [...messages, {role: 'assistant', content: output.text, toolCalls: output.toolCalls.map((tc) => ({id: tc.id, name: tc.name, arguments: tc.arguments}))}, ...invalidFeedback.repairMessages];
        continue;
      }

      const loopWarning = guard.isDuplicateLoop(output.toolCalls);
      if (loopWarning) {
        finalText = output.text ? `${output.text}\n\n${loopWarning}` : loopWarning;
        finishReason = 'stop';
        break;
      }

      const serverCalls = deps.tools ? output.toolCalls.filter((tc) => preparedTools.serverRegistryByLlmName.has(tc.name)) : [];
      const clientCalls = output.toolCalls.filter((tc) => !deps.tools || !preparedTools.serverRegistryByLlmName.has(tc.name));

      if (clientCalls.length === 0 && serverCalls.length > 0 && deps.tools) {
        messages = [...messages, {role: 'assistant', content: output.text, toolCalls: serverCalls.map((tc) => ({id: tc.id, name: tc.name, arguments: tc.arguments}))}];
        for (const call of serverCalls) {
          let result = guard.getCachedToolResult(call.id);
          if (result === undefined) {
            result = await runServerGatewayTool({tools: deps.tools, registryName: preparedTools.serverRegistryByLlmName.get(call.name)!, args: call.arguments, key});
            guard.cacheToolResult(call.id, result);
          }
          messages.push({role: 'tool', toolCallId: call.id, name: call.name, content: result});
        }
        continue;
      }

      finalClientCalls = clientCalls.length > 0 ? clientCalls : output.toolCalls;
      finalText = output.text;
      finishReason = 'tool_calls';
      break;
    }

    finalText = output.text;
    break;
  }

  deps.usageLogs?.record({
    id: `usage-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    channel: 'gateway',
    providerId: finalProviderId,
    modelName: finalModel,
    promptTokens: totalPrompt,
    completionTokens: totalCompletion,
    latencyMs: Math.max(1, Date.now() - startMs),
    timestamp: new Date().toISOString(),
  });
  const apiKeys = deps.apiKeys ?? deps.gateway?.apiKeys;
  if (!key.isEnvKey) apiKeys?.recordUsage(key.id, totalPrompt, totalCompletion);

  if (sse) {
    if (finalClientCalls?.length) sse.writeToolCalls(finalModel, finalClientCalls);
    sse.finish(finalModel, finishReason, totalPrompt, totalCompletion);
    return null;
  }
  return buildChatCompletionJson({id: completionId, created, model: finalModel, text: finalText, toolCalls: finalClientCalls, finishReason, promptTokens: totalPrompt, completionTokens: totalCompletion});
}
