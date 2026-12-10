import type {
  ToolContext,
  ToolDefinition,
  ToolExecutionResult,
  ToolRegistry,
  ToolSummary,
} from './types.ts';

export function createToolRegistry(): ToolRegistry {
  const tools = new Map<string, ToolDefinition>();

  function register(tool: ToolDefinition): void {
    if (tools.has(tool.name)) {
      throw new Error(`Tool "${tool.name}" is already registered.`);
    }
    tools.set(tool.name, tool);
  }

  function upsert(tool: ToolDefinition): void {
    tools.set(tool.name, tool);
  }

  function list(): ReadonlyArray<ToolSummary> {
    return Array.from(
      tools.values(),
      ({name, description, accessLevel, source, inputSchema}) => ({
        name,
        description,
        accessLevel: accessLevel ?? 'read',
        source: source ?? 'local',
        inputSchema,
      }),
    );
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

  function remove(name: string): boolean {
    return tools.delete(name);
  }

  return {
    register,
    upsert,
    remove,
    list,
    execute,
  };
}
