import type {TurnContext} from '../Context/index.ts';
import type {ModelProvider, ModelRouter} from '../ModelRouter/index.ts';
import {callGeminiUpstream} from './geminiUpstream.ts';
import {
  isTimeoutError,
  toGatewayToolCallList,
  UpstreamGatewayError,
  type GatewayCallInput,
  type GatewayCallOutput,
} from './openAiTypes.ts';
import {callOpenAiUpstream} from './openAiUpstream.ts';

function buildMinimalContext(systemPrompt: string): TurnContext {
  return {
    message: {
      id: `gw-${Date.now()}`,
      channel: 'http',
      senderId: 'gateway',
      conversationId: 'gateway',
      text: '',
      timestamp: new Date().toISOString(),
    },
    role: {
      id: 'owner',
      description: 'Gateway coding execution',
      allowedCapabilities: ['tool', 'mcp', 'discord', 'telegram'],
      canMutateState: true,
    },
    topic: {topic: 'tools', confidence: 1, matchedKeywords: []},
    personality: {
      id: 'coding-gateway',
      name: 'Coding Gateway',
      roleTitle: 'Assistant',
      tone: 'concise',
      greeting: '',
      signOff: '',
      traits: [],
      behaviorRules: [systemPrompt],
    },
    preferences: {},
    recentTurns: [],
    relevantFacts: [],
    relevantKnowledge: [],
    activeTasks: [],
    builtAt: new Date().toISOString(),
  };
}

export async function callRegisteredProviderDirect(
  provider: ModelProvider,
  input: GatewayCallInput,
): Promise<GatewayCallOutput> {
  let streamedAny = false;
  const handleDelta = input.onDelta
    ? (chunk: string) => {
        if (!chunk) return;
        streamedAny = true;
        input.onDelta?.(chunk);
      }
    : undefined;

  try {
    const out = await provider.generate({
      context: buildMinimalContext(input.systemPrompt),
      fallbackText: '',
      tools: input.tools,
      messagesOverride: input.messages,
      systemPromptOverride: input.systemPrompt,
      temperature: input.temperature,
      timeoutMs: input.timeoutMs,
      skipTelemetry: true,
      modelOverride: input.requestedModel,
      onDelta: handleDelta,
    });
    const toolCalls = toGatewayToolCallList(out.toolCalls);
    if (!out.text && !toolCalls?.length) {
      throw new UpstreamGatewayError(502, 'upstream_empty', 'Upstream provider returned an empty response.');
    }
    if (input.stream && out.text && !streamedAny) {
      input.onDelta?.(out.text);
    }
    const rawFinish = (out as {finishReason?: string}).finishReason;
    const finishReason: GatewayCallOutput['finishReason'] = toolCalls?.length
      ? 'tool_calls'
      : rawFinish === 'length'
        ? 'length'
        : 'stop';
    return {
      text: out.text,
      providerId: out.providerId,
      modelName: out.modelName,
      toolCalls,
      finishReason,
      promptTokens: Math.max(0, out.usage?.promptTokens ?? 0),
      completionTokens: Math.max(0, out.usage?.completionTokens ?? 0),
    };
  } catch (err) {
    if (err instanceof UpstreamGatewayError) throw err;
    if (isTimeoutError(err)) throw new UpstreamGatewayError(504, 'upstream_timeout', 'Upstream provider timed out.');
    throw new UpstreamGatewayError(
      502,
      'upstream_error',
      err instanceof Error ? err.message : 'Upstream provider request failed.',
    );
  }
}

export function resolveRouterPrimaryTarget(modelRouter: ModelRouter, requestedModel?: string) {
  const summaries = modelRouter.listProviders();
  const activeId = modelRouter.getActiveProviderId();
  const req = requestedModel?.trim();
  const matchedProvider = req
    ? summaries.find((p) => p.id === req && p.available && p.kind === 'external')
    : undefined;
  const targetId = matchedProvider ? matchedProvider.id : activeId;
  const summary = summaries.find((p) => p.id === targetId);
  const envOpenAiModel = (process.env.LLM_MODEL ?? 'auto').trim() || 'auto';
  const primaryModel =
    req && req !== 'lilyai-router' && req !== 'auto' && !matchedProvider
      ? req
      : targetId === 'openai-compatible'
        ? envOpenAiModel
        : summary?.kind === 'external' && summary.modelName
          ? summary.modelName
          : envOpenAiModel;
  return {
    targetId,
    primaryModel,
    isRouterOnlyFailover: targetId !== 'gemini',
  };
}

export async function dispatchUpstreamCodingCall(
  modelRouter: ModelRouter,
  input: GatewayCallInput,
): Promise<GatewayCallOutput> {
  const summaries = modelRouter.listProviders();
  const {targetId} = resolveRouterPrimaryTarget(modelRouter, input.requestedModel);

  if (targetId === 'openai-compatible') {
    return callOpenAiUpstream(input);
  }
  if (targetId === 'gemini') {
    return callGeminiUpstream(input);
  }

  const customProvider = modelRouter.getProvider(targetId);
  if (customProvider && customProvider.isAvailable() && customProvider.kind === 'external') {
    return callRegisteredProviderDirect(customProvider, input);
  }

  const activeSummary = summaries.find((p) => p.id === targetId);
  if (!activeSummary || !activeSummary.available || activeSummary.kind !== 'external') {
    throw new UpstreamGatewayError(
      502,
      'no_upstream_provider',
      'No external AI model provider is active. Configure LLM_BASE_URL + LLM_API_KEY or GEMINI_API_KEY.',
    );
  }

  if (targetId.includes('gemini')) return callGeminiUpstream(input);
  return callOpenAiUpstream(input);
}
