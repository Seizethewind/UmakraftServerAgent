import {tryRepairJsonArgs} from './codingErrorClassifier.ts';
import {
  UpstreamGatewayError,
  type GatewayCallOutput,
  type GatewayRawToolCall,
} from './openAiTypes.ts';

export interface RawDeltaToolCall {
  index?: number;
  id?: string;
  function?: {name?: string; arguments?: string};
}

export interface UpstreamSsePayload {
  model?: string;
  error?: {message?: string};
  choices?: Array<{
    finish_reason?: string | null;
    delta?: {content?: string | null; tool_calls?: RawDeltaToolCall[]};
    message?: {content?: string | null; tool_calls?: RawDeltaToolCall[]};
  }>;
  usage?: {prompt_tokens?: number; completion_tokens?: number};
}

export function finalizeToolCalls(
  acc: Map<number, {id: string; name: string; args: string}>,
): GatewayRawToolCall[] | undefined {
  if (acc.size === 0) return undefined;
  const list: GatewayRawToolCall[] = [];
  const entries = Array.from(acc.entries()).sort((a, b) => a[0] - b[0]);
  for (const [, item] of entries) {
    const name = item.name.trim();
    if (!name) continue;
    const argsRaw = item.args.trim() || '{}';
    const repaired = tryRepairJsonArgs(argsRaw);
    list.push({
      id: item.id || `call_${list.length + 1}`,
      name,
      arguments: repaired.args,
      argumentsJson: repaired.json,
      argsValid: repaired.ok,
    });
  }
  return list.length > 0 ? list : undefined;
}

export interface SseConsumeOptions {
  stallTimeoutMs?: number;
  onIdleTimeout?: () => void;
}

async function readChunkWithWatchdog(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  stallTimeoutMs?: number,
  onIdleTimeout?: () => void,
) {
  if (!stallTimeoutMs || stallTimeoutMs <= 0) return reader.read();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stalled = false;
  try {
    const result = await Promise.race([
      reader.read(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          stalled = true;
          reject(
            new UpstreamGatewayError(
              504,
              'stream_stall',
              `Upstream SSE stream stalled after ${stallTimeoutMs}ms without chunks.`,
            ),
          );
          onIdleTimeout?.();
          void reader.cancel().catch(() => {});
        }, stallTimeoutMs);
      }),
    ]);
    if (stalled) {
      throw new UpstreamGatewayError(504, 'stream_stall', `Upstream SSE stream stalled after ${stallTimeoutMs}ms.`);
    }
    return result;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export async function consumeOpenAiSse(
  body: ReadableStream<Uint8Array>,
  fallbackModel: string,
  onDelta?: (delta: string) => void,
  options: SseConsumeOptions = {},
): Promise<GatewayCallOutput> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let text = '';
  let modelName = fallbackModel;
  let finishReason: 'stop' | 'tool_calls' | 'length' = 'stop';
  let promptTokens = 0;
  let completionTokens = 0;
  const toolAcc = new Map<number, {id: string; name: string; args: string}>();

  const processLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) return;
    const data = trimmed.slice(5).trim();
    if (!data || data === '[DONE]') return;
    let payload: UpstreamSsePayload;
    try {
      payload = JSON.parse(data) as UpstreamSsePayload;
    } catch {
      return;
    }
    if (payload.error) {
      throw new UpstreamGatewayError(
        502,
        'upstream_error',
        payload.error.message?.slice(0, 200) || 'Upstream stream error.',
      );
    }
    if (payload.model?.trim()) modelName = payload.model.trim();
    if (payload.usage) {
      promptTokens = Math.max(0, Number(payload.usage.prompt_tokens ?? promptTokens) || 0);
      completionTokens = Math.max(0, Number(payload.usage.completion_tokens ?? completionTokens) || 0);
    }
    const choice = payload.choices?.[0];
    if (!choice) return;
    if (choice.finish_reason === 'tool_calls') finishReason = 'tool_calls';
    else if (choice.finish_reason === 'length') finishReason = 'length';
    const deltaText = choice.delta?.content;
    if (typeof deltaText === 'string' && deltaText.length > 0) {
      text += deltaText;
      onDelta?.(deltaText);
    }
    if (Array.isArray(choice.delta?.tool_calls)) {
      for (const tc of choice.delta.tool_calls) {
        const idx = typeof tc.index === 'number' ? tc.index : 0;
        const prev = toolAcc.get(idx) ?? {id: '', name: '', args: ''};
        if (tc.id) prev.id = tc.id;
        if (tc.function?.name) prev.name += tc.function.name;
        if (tc.function?.arguments) prev.args += tc.function.arguments;
        toolAcc.set(idx, prev);
      }
    }
  };

  while (true) {
    const {done, value} = await readChunkWithWatchdog(
      reader,
      options.stallTimeoutMs,
      options.onIdleTimeout,
    );
    if (done) break;
    buffer += decoder.decode(value, {stream: true});
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) processLine(line);
  }
  if (buffer.trim()) processLine(buffer);

  const toolCalls = finalizeToolCalls(toolAcc);
  if (toolCalls?.length) finishReason = 'tool_calls';
  if (!text && !toolCalls?.length) {
    throw new UpstreamGatewayError(502, 'upstream_empty', 'Upstream LLM stream completed without content.');
  }
  return {
    text,
    providerId: 'openai-compatible',
    modelName,
    toolCalls,
    finishReason,
    promptTokens,
    completionTokens,
  };
}
