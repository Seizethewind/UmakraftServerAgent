import type {ModelProvider, ModelProviderInput, ModelProviderOutput} from './modelRouter.ts';
import type {LlmChatMessage, LlmToolCall} from './toolTypes.ts';

export interface OpenAiProviderOptions {
  id?: string;
  baseUrlEnvVar?: string;
  apiKeyEnvVar?: string;
  modelEnvVar?: string;
  timeoutMs?: number;
}

interface RawOpenAiToolCall {
  id?: string;
  function?: {name?: string; arguments?: string};
}

interface ChatCompletionPayload {
  model?: string;
  choices?: Array<{
    message?: {
      content?: string | null;
      tool_calls?: RawOpenAiToolCall[];
    };
  }>;
  usage?: {prompt_tokens?: number; completion_tokens?: number};
}

function resolveChatEndpoint(rawBaseUrl: string): URL | null {
  const trimmed = rawBaseUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (parsed.protocol !== 'https:' && !isLocalHttp) return null;
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    parsed.pathname = cleanPath.endsWith('/chat/completions')
      ? cleanPath
      : `${cleanPath}/chat/completions`;
    return parsed;
  } catch {
    return null;
  }
}

function toOpenAiMessages(systemContent: string, history: LlmChatMessage[]) {
  return [
    {role: 'system', content: systemContent},
    ...history.map((m) => {
      if (m.role === 'tool') {
        return {role: 'tool', tool_call_id: m.toolCallId, content: m.content};
      }
      if (m.role === 'assistant' && m.toolCalls && m.toolCalls.length > 0) {
        return {
          role: 'assistant',
          content: m.content || null,
          tool_calls: m.toolCalls.map((tc) => ({
            id: tc.id,
            type: 'function',
            function: {name: tc.name, arguments: JSON.stringify(tc.arguments)},
          })),
        };
      }
      return {role: m.role, content: m.content};
    }),
  ];
}

function parseToolCalls(raw?: RawOpenAiToolCall[]): LlmToolCall[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const parsed: LlmToolCall[] = [];
  for (const item of raw) {
    const name = item.function?.name?.trim();
    if (!name) continue;
    let args: Record<string, unknown> = {};
    if (item.function?.arguments) {
      try {
        const dec = JSON.parse(item.function.arguments) as unknown;
        if (dec && typeof dec === 'object' && !Array.isArray(dec)) args = dec as Record<string, unknown>;
      } catch {
        args = {};
      }
    }
    parsed.push({id: item.id ?? `tc-${parsed.length + 1}`, name, arguments: args});
  }
  return parsed.length > 0 ? parsed : undefined;
}

export function createOpenAiCompatibleProvider(
  options: OpenAiProviderOptions = {},
): ModelProvider {
  const id = options.id ?? 'openai-compatible';
  const baseUrlEnvVar = options.baseUrlEnvVar ?? 'LLM_BASE_URL';
  const apiKeyEnvVar = options.apiKeyEnvVar ?? 'LLM_API_KEY';
  const modelEnvVar = options.modelEnvVar ?? 'LLM_MODEL';
  const timeoutMs = options.timeoutMs ?? 12_000;

  function readConfig() {
    const rawUrl = process.env[baseUrlEnvVar] ?? '';
    const apiKey = (process.env[apiKeyEnvVar] ?? '').trim();
    const modelName = (process.env[modelEnvVar] ?? 'auto').trim() || 'auto';
    return {endpoint: resolveChatEndpoint(rawUrl), apiKey, modelName};
  }

  function isAvailable(): boolean {
    const {endpoint, apiKey} = readConfig();
    return Boolean(endpoint && apiKey);
  }

  async function generate(input: ModelProviderInput): Promise<ModelProviderOutput> {
    const {endpoint, apiKey, modelName} = readConfig();
    if (!endpoint || !apiKey) throw new Error('OpenAI-compatible endpoint is not configured.');

    const plan = input.conversationPlan;
    const systemContent =
      input.systemPromptOverride ??
      plan?.systemPrompt ??
      `You are ${input.context.personality.name}, a warm, playful friend chatting naturally.`;
    const chatMessages: LlmChatMessage[] =
      input.messagesOverride && input.messagesOverride.length > 0
        ? input.messagesOverride
        : plan?.chatMessages && plan.chatMessages.length > 0
          ? plan.chatMessages
          : [{role: 'user', content: plan?.userPrompt ?? input.context.message.text}];

    const requested = input.modelOverride?.trim();
    const effectiveModel =
      requested && requested !== 'lilyai-router' && requested !== 'auto'
        ? requested
        : modelName;

    const payload: Record<string, unknown> = {
      model: effectiveModel,
      messages: toOpenAiMessages(systemContent, chatMessages),
      temperature: input.temperature ?? 0.75,
    };
    if (input.tools && input.tools.length > 0) {
      payload.tools = input.tools.map((t) => ({
        type: 'function',
        function: {name: t.name, description: t.description, parameters: t.parameters},
      }));
      payload.tool_choice = 'auto';
    }

    const effectiveTimeout = input.timeoutMs ?? timeoutMs;
    const response = await fetch(endpoint.toString(), {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}`},
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(effectiveTimeout),
    });
    if (!response.ok) throw new Error(`LLM endpoint returned HTTP ${response.status}.`);

    const data = (await response.json()) as ChatCompletionPayload;
    const msg = data.choices?.[0]?.message;
    const text = msg?.content?.trim() ?? '';
    const toolCalls = parseToolCalls(msg?.tool_calls);
    if (!text && !toolCalls) throw new Error('LLM endpoint returned an empty message.');

    return {
      text,
      providerId: id,
      modelName: data.model?.trim() || effectiveModel,
      toolCalls,
      usage: {
        promptTokens: Math.max(0, Number(data.usage?.prompt_tokens ?? 0) || 0),
        completionTokens: Math.max(0, Number(data.usage?.completion_tokens ?? 0) || 0),
      },
    };
  }

  return {
    id,
    kind: 'external',
    get modelName() {
      return readConfig().modelName;
    },
    isAvailable,
    generate,
  };
}
