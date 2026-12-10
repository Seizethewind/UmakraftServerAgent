import type {LlmChatMessage, ModelRouter} from '../ModelRouter/index.ts';
import {UpstreamGatewayError, type GatewayCallInput, type GatewayCallOutput} from './openAiTypes.ts';
import type {RouterResilienceStore} from './resilienceTypes.ts';
import {dispatchUpstreamCodingCall, resolveRouterPrimaryTarget} from './upstreamAdapter.ts';

const RETRYABLE_CODES = new Set([
  'upstream_timeout', 'stream_stall', 'upstream_unreachable', 'upstream_http_error',
  'upstream_no_stream', 'upstream_stream_error', 'upstream_empty', 'rate_limit_exceeded', 'upstream_error',
]);

function isRetryableError(err: unknown): err is UpstreamGatewayError {
  if (!(err instanceof UpstreamGatewayError)) return true;
  return err.status === 429 || err.status >= 500 || RETRYABLE_CODES.has(err.code);
}

function stripBoundaryOverlap(existing: string, incoming: string): string {
  if (!existing || !incoming) return incoming;
  for (let len = Math.min(existing.length, incoming.length, 80); len >= 4; len -= 1) {
    if (existing.endsWith(incoming.slice(0, len))) return incoming.slice(len);
  }
  return incoming;
}

function buildContinuationMessages(base: LlmChatMessage[], partialText: string): LlmChatMessage[] {
  return [
    ...base,
    {role: 'assistant', content: partialText.slice(-1800)},
    {
      role: 'user',
      content: 'Your previous response was interrupted mid-output right after the exact tail above. Continue IMMEDIATELY from the next character without repeating, summarizing, or apologizing.',
    },
  ];
}

function buildCandidateList(primary: string, fallbacks: string[], resilience?: RouterResilienceStore, allowFailover = true): string[] {
  const unique = Array.from(new Set((allowFailover ? [primary, ...fallbacks] : [primary]).map((m) => m.trim()).filter(Boolean)));
  if (!resilience || unique.length <= 1) return unique;
  return [...unique.filter((m) => !resilience.isCoolingDown(m)), ...unique.filter((m) => resilience.isCoolingDown(m))];
}

export async function dispatchWithRouterFailover(params: {
  modelRouter: ModelRouter;
  resilience?: RouterResilienceStore;
  input: Omit<GatewayCallInput, 'timeoutMs' | 'stallTimeoutMs'>;
}): Promise<GatewayCallOutput> {
  const {modelRouter, resilience, input} = params;
  const cfg = resilience?.getConfig();
  const timeoutMs = cfg?.requestTimeoutMs ?? 120_000;
  const stallTimeoutMs = cfg?.stallTimeoutMs ?? 25_000;
  const maxContinuations = cfg?.maxContinuations ?? 2;
  const target = resolveRouterPrimaryTarget(modelRouter, input.requestedModel);

  let checkpointText = '';
  let promptTokens = 0;
  let completionTokens = 0;
  let continuationHops = 0;
  let hadFailoverRecovery = false;
  let lastError: unknown;

  while (continuationHops <= maxContinuations) {
    const candidates = buildCandidateList(target.primaryModel, cfg?.fallbackModels ?? [], resilience, target.isRouterOnlyFailover);
    let completedHop: GatewayCallOutput | null = null;

    for (let i = 0; i < candidates.length; i += 1) {
      const modelId = candidates[i];
      let retried429 = false;

      while (true) {
        let pendingBuf = '';
        let prefixResolved = checkpointText.length === 0;
        let emittedThisAttempt = false;

        const flushBuf = () => {
          if (!pendingBuf) return;
          const clean = prefixResolved ? pendingBuf : stripBoundaryOverlap(checkpointText, pendingBuf);
          pendingBuf = '';
          prefixResolved = true;
          if (clean) {
            checkpointText += clean;
            emittedThisAttempt = true;
            input.onDelta?.(clean);
          }
        };

        const onChunk = (chunk: string) => {
          if (!chunk) return;
          if (prefixResolved) {
            checkpointText += chunk;
            emittedThisAttempt = true;
            input.onDelta?.(chunk);
            return;
          }
          pendingBuf += chunk;
          if (pendingBuf.length >= 64) flushBuf();
        };

        try {
          const hopMessages = checkpointText ? buildContinuationMessages(input.messages, checkpointText) : input.messages;
          const out = await dispatchUpstreamCodingCall(modelRouter, {
            ...input,
            requestedModel: modelId,
            messages: hopMessages,
            timeoutMs,
            stallTimeoutMs,
            onDelta: input.stream ? onChunk : undefined,
          });
          if (!input.stream && out.text) onChunk(out.text);
          flushBuf();

          promptTokens += out.promptTokens;
          completionTokens += out.completionTokens;
          resilience?.recordSuccess(modelId);
          if (hadFailoverRecovery || continuationHops > 0) resilience?.recordRecoveredStream(modelId);
          completedHop = out;
          break;
        } catch (err) {
          flushBuf();
          lastError = err;
          const isRateLimit = err instanceof UpstreamGatewayError && (err.status === 429 || err.code === 'rate_limit_exceeded');
          if (isRateLimit && !retried429 && !emittedThisAttempt && (err.retryAfterMs ?? 0) <= 5_000) {
            retried429 = true;
            const waitMs = Math.max(10, Math.min(5_000, (err.retryAfterMs ?? 150) + Math.floor(Math.random() * 50)));
            await new Promise((r) => setTimeout(r, waitMs));
            continue;
          }
          if (!isRetryableError(err)) throw err;
          resilience?.recordFailure(modelId, err instanceof Error ? err.message : 'Upstream fault.', isRateLimit ? err.retryAfterMs : undefined);
          if (i + 1 < candidates.length) {
            resilience?.recordFailoverOut(modelId);
            hadFailoverRecovery = true;
          }
          break;
        }
      }
      if (completedHop) break;
    }

    if (!completedHop) {
      if (lastError instanceof UpstreamGatewayError) throw lastError;
      throw new UpstreamGatewayError(502, 'router_failover_exhausted', 'All configured router models failed.');
    }

    if (completedHop.finishReason === 'length' && !completedHop.toolCalls?.length && continuationHops < maxContinuations) {
      continuationHops += 1;
      continue;
    }

    return {
      text: checkpointText || completedHop.text,
      providerId: completedHop.providerId,
      modelName: completedHop.modelName,
      toolCalls: completedHop.toolCalls,
      finishReason: completedHop.finishReason,
      promptTokens,
      completionTokens,
    };
  }

  throw lastError instanceof Error ? lastError : new UpstreamGatewayError(502, 'router_failover_exhausted', 'Router continuation cap reached.');
}
