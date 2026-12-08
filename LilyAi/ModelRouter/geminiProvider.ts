import {GoogleGenAI} from '@google/genai';
import type {
  ModelProvider,
  ModelProviderInput,
  ModelProviderOutput,
} from './modelRouter.ts';

export interface GeminiProviderOptions {
  id?: string;
  apiKeyEnvVar?: string;
  modelEnvVar?: string;
  defaultModel?: string;
}

const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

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
    const modelName =
      (process.env[modelEnvVar] ?? fallbackModel).trim() || fallbackModel;
    return {apiKey, modelName};
  }

  function getClient(apiKey: string): GoogleGenAI {
    if (!cachedClient || cachedKey !== apiKey) {
      cachedKey = apiKey;
      cachedClient = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
    }
    return cachedClient;
  }

  function isAvailable(): boolean {
    return Boolean(readConfig().apiKey);
  }

  async function generate(
    input: ModelProviderInput,
  ): Promise<ModelProviderOutput> {
    const {apiKey, modelName} = readConfig();
    if (!apiKey) {
      throw new Error(`Gemini API key is not configured in ${apiKeyEnvVar}.`);
    }

    const plan = input.conversationPlan;
    const systemContent =
      plan?.systemPrompt ??
      `You are ${input.context.personality.name}, a warm, playful friend chatting naturally.`;
    const contents =
      plan?.chatMessages && plan.chatMessages.length > 0
        ? plan.chatMessages.map((m) => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{text: m.content}],
          }))
        : plan?.userPrompt ?? input.context.message.text;

    const ai = getClient(apiKey);
    const response = await ai.models.generateContent({
      model: modelName,
      contents,
      config: {
        systemInstruction: systemContent,
      },
    });

    const text = response.text?.trim();
    if (!text) {
      throw new Error('Gemini API returned an empty response.');
    }

    return {
      text,
      providerId: id,
      modelName,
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
