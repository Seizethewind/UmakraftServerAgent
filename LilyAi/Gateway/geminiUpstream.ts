import {GoogleGenAI} from '@google/genai';
import type {LlmChatMessage} from '../ModelRouter/toolTypes.ts';
import {
  isTimeoutError,
  UpstreamGatewayError,
  type GatewayCallInput,
  type GatewayCallOutput,
  type GatewayRawToolCall,
} from './openAiTypes.ts';

let cachedKey = '';
let cachedClient: GoogleGenAI | null = null;

function getGeminiClient(apiKey: string): GoogleGenAI {
  if (!cachedClient || cachedKey !== apiKey) {
    cachedKey = apiKey;
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
    });
  }
  return cachedClient;
}

function toGeminiContents(history: LlmChatMessage[]) {
  return history.map((m) => {
    if (m.role === 'tool') {
      return {
        role: 'user',
        parts: [{functionResponse: {name: m.name, response: {output: m.content}}}],
      };
    }
    if (m.role === 'assistant' && m.toolCalls?.length) {
      return {
        role: 'model',
        parts: m.toolCalls.map((tc) => ({functionCall: {name: tc.name, args: tc.arguments}})),
      };
    }
    return {role: m.role === 'assistant' ? 'model' : 'user', parts: [{text: m.content}]};
  });
}

function mapGeminiCalls(
  raw?: Array<{name?: string; id?: string; args?: Record<string, unknown>}>,
): GatewayRawToolCall[] | undefined {
  if (!raw?.length) return undefined;
  const list: GatewayRawToolCall[] = [];
  for (const fc of raw) {
    if (!fc.name) continue;
    const args = fc.args ?? {};
    list.push({
      id: fc.id ?? `gfc_${list.length + 1}`,
      name: fc.name,
      arguments: args,
      argumentsJson: JSON.stringify(args),
    });
  }
  return list.length > 0 ? list : undefined;
}

export async function callGeminiUpstream(
  input: GatewayCallInput,
): Promise<GatewayCallOutput> {
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) {
    throw new UpstreamGatewayError(502, 'upstream_unconfigured', 'Gemini API key is not configured.');
  }

  const configuredModel = (process.env.GEMINI_MODEL ?? 'gemini-4-hydrogen').trim() || 'gemini-4-hydrogen';
  const requested = input.requestedModel?.trim();
  const modelName = requested && requested.startsWith('gemini-') ? requested : configuredModel;

  const config: Record<string, unknown> = {
    abortSignal: AbortSignal.timeout(input.timeoutMs),
  };
  if (input.systemPrompt.trim()) config.systemInstruction = input.systemPrompt;
  if (!modelName.startsWith('gemini-4') && typeof input.temperature === 'number') {
    config.temperature = input.temperature;
  }
  if (typeof input.maxTokens === 'number' && input.maxTokens > 0) {
    config.maxOutputTokens = input.maxTokens;
  }
  if (input.tools?.length) {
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

  const client = getGeminiClient(apiKey);
  const contents = toGeminiContents(input.messages);

  try {
    if (input.stream) {
      const streamResp = await client.models.generateContentStream({model: modelName, contents, config});
      let text = '';
      let toolCalls: GatewayRawToolCall[] | undefined;
      let promptTokens = 0;
      let completionTokens = 0;
      for await (const chunk of streamResp) {
        const delta = chunk.text ?? '';
        if (delta) {
          text += delta;
          input.onDelta?.(delta);
        }
        const calls = mapGeminiCalls(chunk.functionCalls);
        if (calls) toolCalls = [...(toolCalls ?? []), ...calls];
        if (chunk.usageMetadata) {
          promptTokens = Math.max(promptTokens, Number(chunk.usageMetadata.promptTokenCount ?? 0) || 0);
          completionTokens = Math.max(completionTokens, Number(chunk.usageMetadata.candidatesTokenCount ?? 0) || 0);
        }
      }
      if (!text && !toolCalls?.length) {
        throw new UpstreamGatewayError(502, 'upstream_empty', 'Gemini stream completed without output.');
      }
      return {
        text,
        providerId: 'gemini',
        modelName,
        toolCalls,
        finishReason: toolCalls?.length ? 'tool_calls' : 'stop',
        promptTokens,
        completionTokens,
      };
    }

    const response = await client.models.generateContent({model: modelName, contents, config});
    const text = response.text ?? '';
    const toolCalls = mapGeminiCalls(response.functionCalls);
    if (!text && !toolCalls?.length) {
      throw new UpstreamGatewayError(502, 'upstream_empty', 'Gemini returned an empty response.');
    }
    return {
      text,
      providerId: 'gemini',
      modelName,
      toolCalls,
      finishReason: toolCalls?.length ? 'tool_calls' : 'stop',
      promptTokens: Math.max(0, Number(response.usageMetadata?.promptTokenCount ?? 0) || 0),
      completionTokens: Math.max(0, Number(response.usageMetadata?.candidatesTokenCount ?? 0) || 0),
    };
  } catch (err) {
    if (err instanceof UpstreamGatewayError) throw err;
    if (isTimeoutError(err)) throw new UpstreamGatewayError(504, 'upstream_timeout', 'Gemini request timed out.');
    throw new UpstreamGatewayError(502, 'upstream_error', 'Gemini upstream request failed.');
  }
}
