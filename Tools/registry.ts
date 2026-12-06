import type {
  ToolContext,
  ToolDefinition,
  ToolExecutionResult,
  ToolRegistry,
} from './types.ts';

export function createToolRegistry(): ToolRegistry {
  const tools = new Map<string, ToolDefinition>();

  function register(tool: ToolDefinition): void {
    if (tools.has(tool.name)) {
      throw new Error(`Tool "${tool.name}" is already registered.`);
    }
    tools.set(tool.name, tool);
  }

  function list() {
    return Array.from(tools.values(), ({name, description}) => ({
      name,
      description,
    }));
  }

  async function execute(
    name: string,
    input: Record<string, unknown>,
    context: ToolContext,
  ): Promise<ToolExecutionResult> {
    const tool = tools.get(name);
    if (!tool) {
      return {
        ok: false,
        toolName: name,
        error: `Tool "${name}" is not registered.`,
      };
    }

    try {
      const output = await tool.execute(input, context);
      return {
        ok: true,
        toolName: name,
        output,
      };
    } catch (error) {
      return {
        ok: false,
        toolName: name,
        error: error instanceof Error ? error.message : 'Tool execution failed.',
      };
    }
  }

  return {
    register,
    list,
    execute,
  };
}
