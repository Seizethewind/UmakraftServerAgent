export interface ToolContext {
  channel: string;
  senderId: string;
  conversationId: string;
}

export interface ToolDefinition<
  TInput extends Record<string, unknown> = Record<string, unknown>,
  TOutput = unknown,
> {
  name: string;
  description: string;
  execute: (input: TInput, context: ToolContext) => Promise<TOutput>;
}

export interface ToolExecutionResult {
  ok: boolean;
  toolName: string;
  output?: unknown;
  error?: string;
}

export interface ToolRegistry {
  register: (tool: ToolDefinition) => void;
  list: () => ReadonlyArray<Pick<ToolDefinition, 'name' | 'description'>>;
  execute: (
    name: string,
    input: Record<string, unknown>,
    context: ToolContext,
  ) => Promise<ToolExecutionResult>;
}
