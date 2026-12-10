export interface LlmToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  accessLevel: 'read' | 'write';
}

export interface LlmToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export type LlmChatMessage =
  | {role: 'user'; content: string}
  | {role: 'assistant'; content: string; toolCalls?: LlmToolCall[]}
  | {role: 'tool'; toolCallId: string; name: string; content: string};
