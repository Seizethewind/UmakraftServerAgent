import {GoogleGenAI} from '@google/genai';
import type {ModelProvider, ModelProviderInput, ModelProviderOutput} from './modelRouter.ts';
import type {LlmChatMessage, LlmToolCall} from './toolTypes.ts';

export interface GeminiProviderOptions {
  id?: string;
  apiKeyEnvVar?: string;
  modelEnvVar?: string;
  defaultModel?: string;
}

const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

function toGeminiContents(history: LlmChatMessage[]) {
  return history.map((m) => {
    if (m.role === 'tool') {
      return {
        role: 'user',
        parts: [{functionResponse: {name: m.name, response: {output: m.content}}}],
      };
    }
    if (m.role === 'assistant' && m.toolCalls && m.toolCalls.length > 0) {
      return {
        role: 'model',
        parts: m.toolCalls.map((tc) => ({functionCall: {name: tc.name, args: tc.arguments}})),
      };
    }
    return {role: m.role === 'assistant' ? 'model' : 'user', parts: [{text: m.content}]};
  });
}

export function createGeminiProvider(
  options: GeminiProviderOptions = {},
): ModelProvider {
  const id = options.id ?? 'gemini';
  const apiKeyEnvVar = options.apiKeyEnvVar ?? 'GEMINI_API_KEY';
  const modelEnvVar = options.modelEnvVar ?? 'GEMINI_MODEL';
  const fallbackModel = options.defaultModel ?? DEFAULT_GEMINI_MODEL;

  let cachedKey = '';
  let cachedClient: GoogleGenAI | null = null;

  function readConfig() {
    const apiKey = (process.env[apiKeyEnvVar] ?? '').trim();
    const modelName = (process.env[modelEnvVar] ?? fallbackModel).trim() || fallbackModel;
    return {apiKey, modelName};
  }

  function getClient(apiKey: string): GoogleGenAI {
    if (!cachedClient || cachedKey !== apiKey) {
      cachedKey = apiKey;
      cachedClient = new GoogleGenAI({
        apiKey,
        httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
      });
    }
    return cachedClient;
  }

  function isAvailable(): boolean {
    return Boolean(readConfig().apiKey);
  }

  async function generate(input: ModelProviderInput): Promise<ModelProviderOutput> {
    const {apiKey, modelName} = readConfig();
    if (!apiKey) throw new Error(`Gemini API key is not configured in ${apiKeyEnvVar}.`);

    const plan = input.conversationPlan;
    const systemContent =
      input.systemPromptOverride ??
      plan?.systemPrompt ??
      `You are ${input.context.personality.name}, a warm, playful friend chatting naturally.`;
    const history: LlmChatMessage[] =
      input.messagesOverride && input.messagesOverride.length > 0
        ? input.messagesOverride
        : plan?.chatMessages && plan.chatMessages.length > 0
          ? plan.chatMessages
          : [{role: 'user', content: plan?.userPrompt ?? input.context.message.text}];

    const config: Record<string, unknown> = {systemInstruction: systemContent};
    if (input.temperature !== undefined) {
      config.temperature = input.temperature;
    }
    if (input.timeoutMs !== undefined && input.timeoutMs > 0) {
      config.abortSignal = AbortSignal.timeout(input.timeoutMs);
    }
    if (input.tools && input.tools.length > 0) {
      config.tools = [
        {
          functionDeclarations: input.tools.map((t) => ({
            name: t.name,
            description: t.description,
            parametersJsonSchema: t.parameters,
          })),
        },
      ];
    }

    const response = await getClient(apiKey).models.generateContent({
      model: modelName,
      contents: toGeminiContents(history),
      config,
    });

    const toolCalls: LlmToolCall[] | undefined = response.functionCalls?.length
      ? response.functionCalls
          .filter((fc): fc is {name: string; id?: string; args?: Record<string, unknown>} => Boolean(fc.name))
          .map((fc, idx) => ({
            id: fc.id ?? `gfc-${idx + 1}`,
            name: fc.name,
            arguments: fc.args ?? {},
          }))
      : undefined;

    const text = response.text?.trim() ?? '';
    if (!text && !toolCalls?.length) throw new Error('Gemini API returned an empty response.');

    return {
      text,
      providerId: id,
      modelName,
      toolCalls,
      usage: {
        promptTokens: Math.max(0, Number(response.usageMetadata?.promptTokenCount ?? 0) || 0),
        completionTokens: Math.max(0, Number(response.usageMetadata?.candidatesTokenCount ?? 0) || 0),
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
