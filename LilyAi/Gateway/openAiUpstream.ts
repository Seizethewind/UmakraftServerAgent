import type {LlmChatMessage} from '../ModelRouter/toolTypes.ts';
import {
  consumeOpenAiSse,
  finalizeToolCalls,
  type UpstreamSsePayload,
} from './openAiStreamParser.ts';
import {
  isTimeoutError,
  UpstreamGatewayError,
  type GatewayCallInput,
  type GatewayCallOutput,
} from './openAiTypes.ts';

function resolveOpenAiChatEndpoint(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const isLocal =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (parsed.protocol !== 'https:' && !isLocal) return null;
    const clean = parsed.pathname.replace(/\/+$/, '');
    parsed.pathname = clean.endsWith('/chat/completions')
      ? clean
      : `${clean}/chat/completions`;
    return parsed.toString();
  } catch {
    return null;
  }
}

function serializeMessages(systemPrompt: string, history: LlmChatMessage[]) {
  const out: Array<Record<string, unknown>> = [];
  if (systemPrompt.trim()) {
    out.push({role: 'system', content: systemPrompt});
  }
  for (const m of history) {
    if (m.role === 'tool') {
      out.push({role: 'tool', tool_call_id: m.toolCallId, content: m.content});
    } else if (m.role === 'assistant' && m.toolCalls?.length) {
      out.push({
        role: 'assistant',
        content: m.content || null,
        tool_calls: m.toolCalls.map((tc) => ({
          id: tc.id,
          type: 'function',
          function: {name: tc.name, arguments: JSON.stringify(tc.arguments)},
        })),
      });
    } else {
      out.push({role: m.role, content: m.content});
    }
  }
  return out;
}

function parseRetryAfterMs(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const sec = Number(raw.trim());
  if (Number.isFinite(sec) && sec >= 0) return Math.min(60_000, Math.round(sec * 1000));
  const atMs = Date.parse(raw);
  if (Number.isFinite(atMs)) return Math.max(0, Math.min(60_000, atMs - Date.now()));
  return undefined;
}

export async function callOpenAiUpstream(
  input: GatewayCallInput,
): Promise<GatewayCallOutput> {
  const endpoint = resolveOpenAiChatEndpoint(process.env.LLM_BASE_URL ?? '');
  const apiKey = (process.env.LLM_API_KEY ?? '').trim();
  const configuredModel = (process.env.LLM_MODEL ?? 'gpt-4o-mini').trim() || 'gpt-4o-mini';
  if (!endpoint || !apiKey) {
    throw new UpstreamGatewayError(
      502,
      'upstream_unconfigured',
      'Upstream OpenAI-compatible router is not configured.',
    );
  }

  const requested = input.requestedModel?.trim();
  const model =
    requested && requested !== 'lilyai-router' && requested !== 'auto'
      ? requested
      : configuredModel;
  const payload: Record<string, unknown> = {
    model,
    messages: serializeMessages(input.systemPrompt, input.messages),
    stream: input.stream,
  };
  if (input.stream) payload.stream_options = {include_usage: true};
  if (typeof input.temperature === 'number') payload.temperature = input.temperature;
  if (typeof input.maxTokens === 'number' && input.maxTokens > 0) {
    payload.max_tokens = input.maxTokens;
  }
  if (input.tools?.length) {
    payload.tools = input.tools.map((t) => ({
      type: 'function',
      function: {name: t.name, description: t.description, parameters: t.parameters},
    }));
    payload.tool_choice = input.toolChoice ?? 'auto';
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(100, input.timeoutMs));
  const onParentAbort = () => controller.abort();
  input.signal?.addEventListener('abort', onParentAbort, {once: true});

  try {
    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}`},
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } catch (err) {
      if (isTimeoutError(err) || controller.signal.aborted) {
        throw new UpstreamGatewayError(504, 'upstream_timeout', 'Upstream LLM request timed out.');
      }
      throw new UpstreamGatewayError(502, 'upstream_unreachable', 'Failed to reach upstream LLM router.');
    }

    if (!res.ok) {
      const retryAfterMs = parseRetryAfterMs(res.headers.get('retry-after'));
      const errSnippet = (await res.text().catch(() => '')).slice(0, 220).replace(/\s+/g, ' ').trim();
      const code =
        res.status === 429
          ? 'rate_limit_exceeded'
          : errSnippet.includes('context_length') || res.status === 413
            ? 'context_length_exceeded'
            : 'upstream_http_error';
      throw new UpstreamGatewayError(
        res.status >= 400 && res.status < 600 ? res.status : 502,
        code,
        `Upstream LLM returned HTTP ${res.status}${errSnippet ? `: ${errSnippet}` : '.'}`,
        retryAfterMs,
      );
    }

    if (input.stream) {
      if (!res.body) {
        throw new UpstreamGatewayError(502, 'upstream_no_stream', 'Upstream LLM did not return a stream body.');
      }
      try {
        return await consumeOpenAiSse(res.body, model, input.onDelta, {
          stallTimeoutMs: input.stallTimeoutMs,
          onIdleTimeout: () => controller.abort(),
        });
      } catch (err) {
        if (err instanceof UpstreamGatewayError) throw err;
        if (isTimeoutError(err) || controller.signal.aborted) {
          throw new UpstreamGatewayError(504, 'upstream_timeout', 'Upstream LLM stream timed out.');
        }
        throw new UpstreamGatewayError(502, 'upstream_stream_error', 'Upstream LLM stream interrupted.');
      }
    }

    const json = (await res.json()) as UpstreamSsePayload;
    const choice = json.choices?.[0];
    const msg = choice?.message;
    const text = msg?.content ?? '';
    const toolAcc = new Map<number, {id: string; name: string; args: string}>();
    (msg?.tool_calls ?? []).forEach((tc, i) => {
      toolAcc.set(i, {
        id: tc.id ?? `call_${i + 1}`,
        name: tc.function?.name ?? '',
        args: tc.function?.arguments ?? '{}',
      });
    });
    const toolCalls = finalizeToolCalls(toolAcc);
    if (!text && !toolCalls?.length) {
      throw new UpstreamGatewayError(502, 'upstream_empty', 'Upstream LLM returned an empty response.');
    }
    return {
      text,
      providerId: 'openai-compatible',
      modelName: json.model?.trim() || model,
      toolCalls,
      finishReason: toolCalls?.length ? 'tool_calls' : choice?.finish_reason === 'length' ? 'length' : 'stop',
      promptTokens: Math.max(0, Number(json.usage?.prompt_tokens ?? 0) || 0),
      completionTokens: Math.max(0, Number(json.usage?.completion_tokens ?? 0) || 0),
    };
  } finally {
    clearTimeout(timer);
    input.signal?.removeEventListener('abort', onParentAbort);
  }
}
