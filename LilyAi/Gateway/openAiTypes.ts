import type {LlmChatMessage, LlmToolCall, LlmToolDefinition} from '../ModelRouter/toolTypes.ts';

export interface OpenAiContentPart {
  type?: string;
  text?: string;
}

export interface OpenAiIncomingToolCall {
  id?: string;
  type?: string;
  function?: {name?: string; arguments?: string};
}

export interface OpenAiIncomingMessage {
  role: 'system' | 'developer' | 'user' | 'assistant' | 'tool';
  content: string | OpenAiContentPart[] | null;
  name?: string;
  tool_call_id?: string;
  tool_calls?: OpenAiIncomingToolCall[];
}

export interface OpenAiIncomingTool {
  type?: string;
  function?: {
    name?: string;
    description?: string;
    parameters?: Record<string, unknown>;
  };
}

export interface OpenAiChatRequest {
  model?: string;
  messages: OpenAiIncomingMessage[];
  stream?: boolean;
  temperature?: number;
  max_tokens?: number;
  max_completion_tokens?: number;
  tools?: OpenAiIncomingTool[];
  tool_choice?: unknown;
  user?: string;
}

export interface GatewayCallInput {
  requestedModel?: string;
  systemPrompt: string;
  messages: LlmChatMessage[];
  tools?: LlmToolDefinition[];
  temperature?: number;
  maxTokens?: number;
  toolChoice?: unknown;
  stream: boolean;
  timeoutMs: number;
  stallTimeoutMs?: number;
  signal?: AbortSignal;
  onDelta?: (text: string) => void;
}

export interface GatewayRawToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  argumentsJson: string;
  argsValid?: boolean;
}

export interface GatewayCallOutput {
  text: string;
  providerId: string;
  modelName: string;
  toolCalls?: GatewayRawToolCall[];
  finishReason: 'stop' | 'tool_calls' | 'length';
  promptTokens: number;
  completionTokens: number;
}

export class UpstreamGatewayError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfterMs?: number;

  constructor(status: number, code: string, message: string, retryAfterMs?: number) {
    super(message);
    this.name = 'UpstreamGatewayError';
    this.status = status;
    this.code = code;
    this.retryAfterMs = retryAfterMs;
  }
}

export function isTimeoutError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const name = (error as {name?: string}).name;
  return name === 'TimeoutError' || name === 'AbortError';
}

export function toGatewayToolCallList(calls?: LlmToolCall[]): GatewayRawToolCall[] | undefined {
  if (!calls || calls.length === 0) return undefined;
  return calls.map((tc) => ({
    id: tc.id,
    name: tc.name,
    arguments: tc.arguments,
    argumentsJson: JSON.stringify(tc.arguments ?? {}),
  }));
}
