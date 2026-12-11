import type {Response} from 'express';
import type {GatewayRawToolCall} from './openAiTypes.ts';

export function buildOpenAiErrorPayload(
  message: string,
  code = 'gateway_error',
  type = 'server_error',
) {
  return {
    error: {
      message,
      type,
      param: null,
      code,
    },
  };
}

export function buildChatCompletionJson(params: {
  id: string;
  created: number;
  model: string;
  text: string;
  toolCalls?: GatewayRawToolCall[];
  finishReason: 'stop' | 'tool_calls' | 'length';
  promptTokens: number;
  completionTokens: number;
}) {
  const openAiToolCalls = params.toolCalls?.map((tc) => ({
    id: tc.id,
    type: 'function' as const,
    function: {
      name: tc.name,
      arguments: tc.argumentsJson,
    },
  }));

  return {
    id: params.id,
    object: 'chat.completion',
    created: params.created,
    model: params.model,
    choices: [
      {
        index: 0,
        message: {
          role: 'assistant',
          content: openAiToolCalls?.length ? (params.text || null) : params.text,
          ...(openAiToolCalls?.length ? {tool_calls: openAiToolCalls} : {}),
        },
        finish_reason: params.finishReason,
      },
    ],
    usage: {
      prompt_tokens: params.promptTokens,
      completion_tokens: params.completionTokens,
      total_tokens: params.promptTokens + params.completionTokens,
    },
  };
}

export class OpenAiSseWriter {
  private readonly res: Response;
  private readonly id: string;
  private readonly created: number;
  private started = false;
  private sentRole = false;

  constructor(res: Response, id: string, created: number) {
    this.res = res;
    this.id = id;
    this.created = created;
  }

  get hasStarted(): boolean {
    return this.started;
  }

  private ensureStarted(): void {
    if (this.started) return;
    this.started = true;
    this.res.status(200);
    this.res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    this.res.setHeader('Cache-Control', 'no-cache, no-store, no-transform');
    this.res.setHeader('Connection', 'keep-alive');
    this.res.setHeader('X-Accel-Buffering', 'no');
  }

  writeHeartbeat(): void {
    this.ensureStarted();
    if (!this.res.writableEnded) {
      this.res.write(': keepalive\n\n');
    }
  }

  private writeData(payload: unknown): void {
    this.ensureStarted();
    this.res.write(`data: ${JSON.stringify(payload)}\n\n`);
  }

  writeDeltaText(model: string, content: string): void {
    if (!content) return;
    const delta: Record<string, unknown> = this.sentRole
      ? {content}
      : {role: 'assistant', content};
    this.sentRole = true;
    this.writeData({
      id: this.id,
      object: 'chat.completion.chunk',
      created: this.created,
      model,
      choices: [{index: 0, delta, finish_reason: null}],
    });
  }

  writeToolCalls(model: string, calls: GatewayRawToolCall[]): void {
    if (calls.length === 0) return;
    const delta: Record<string, unknown> = {
      ...(this.sentRole ? {} : {role: 'assistant'}),
      tool_calls: calls.map((tc, index) => ({
        index,
        id: tc.id,
        type: 'function',
        function: {name: tc.name, arguments: tc.argumentsJson},
      })),
    };
    this.sentRole = true;
    this.writeData({
      id: this.id,
      object: 'chat.completion.chunk',
      created: this.created,
      model,
      choices: [{index: 0, delta, finish_reason: null}],
    });
  }

  finish(
    model: string,
    finishReason: 'stop' | 'tool_calls' | 'length',
    promptTokens: number,
    completionTokens: number,
  ): void {
    this.writeData({
      id: this.id,
      object: 'chat.completion.chunk',
      created: this.created,
      model,
      choices: [{index: 0, delta: {}, finish_reason: finishReason}],
      usage: {
        prompt_tokens: promptTokens,
        completion_tokens: completionTokens,
        total_tokens: promptTokens + completionTokens,
      },
    });
    this.res.write('data: [DONE]\n\n');
    this.res.end();
  }

  writeError(message: string, code: string): void {
    this.writeData(buildOpenAiErrorPayload(message, code));
    this.res.write('data: [DONE]\n\n');
    this.res.end();
  }
}
