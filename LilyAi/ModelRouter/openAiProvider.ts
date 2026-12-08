import type {ModelProvider, ModelProviderInput, ModelProviderOutput} from './modelRouter.ts';

export interface OpenAiProviderOptions {
  id?: string;
  baseUrlEnvVar?: string;
  apiKeyEnvVar?: string;
  modelEnvVar?: string;
  timeoutMs?: number;
}

interface ChatCompletionPayload {
  model?: string;
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
  };
}

function resolveChatEndpoint(rawBaseUrl: string): URL | null {
  const trimmed = rawBaseUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (parsed.protocol !== 'https:' && !isLocalHttp) {
      return null;
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    parsed.pathname = cleanPath.endsWith('/chat/completions')
      ? cleanPath
      : `${cleanPath}/chat/completions`;
    return parsed;
  } catch {
    return null;
  }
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
    const modelName = (process.env[modelEnvVar] ?? 'gpt-4o-mini').trim() || 'gpt-4o-mini';
    const endpoint = resolveChatEndpoint(rawUrl);
    return {endpoint, apiKey, modelName};
  }

  function isAvailable(): boolean {
    const {endpoint, apiKey} = readConfig();
    return Boolean(endpoint && apiKey);
  }

  async function generate(input: ModelProviderInput): Promise<ModelProviderOutput> {
    const {endpoint, apiKey, modelName} = readConfig();
    if (!endpoint || !apiKey) {
      throw new Error('OpenAI-compatible endpoint is not configured.');
    }

    const plan = input.conversationPlan;
    const systemContent =
      plan?.systemPrompt ??
      `You are ${input.context.personality.name}, a warm, playful friend chatting naturally.`;
    const chatMessages =
      plan?.chatMessages && plan.chatMessages.length > 0
        ? plan.chatMessages
        : [{role: 'user' as const, content: plan?.userPrompt ?? input.context.message.text}];

    const response = await fetch(endpoint.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: modelName,
        messages: [
          {role: 'system', content: systemContent},
          ...chatMessages,
        ],
        temperature: 0.75,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      throw new Error(`LLM endpoint returned HTTP ${response.status}.`);
    }

    const data = (await response.json()) as ChatCompletionPayload;
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) {
      throw new Error('LLM endpoint returned an empty message.');
    }

    const resolvedModel = data.model?.trim() || modelName;
    return {
      text,
      providerId: id,
      modelName: resolvedModel,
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
