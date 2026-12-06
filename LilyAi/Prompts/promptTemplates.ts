import type {TurnContext} from '../Context/index.ts';

export function buildGreetingPrompt(ctx: TurnContext): string {
  const {personality, role} = ctx;
  return `${personality.greeting} Active role: ${role.id}. Ask about routes, tools, MCP, tasks, or memory.`;
}

export function buildHelpPrompt(ctx: TurnContext): string {
  return [
    `${ctx.personality.name} deterministic commands:`,
    '- /status or "status" — inspect router, memory, and tasks',
    '- "remember <key> = <value>" — save a memory fact',
    '- "recall <query>" — search saved memory facts',
    '- "task add <title>" / "tasks" — manage tasks',
    '- /search <query>, /research <topic> — search and research the web',
    '- /ask <question>, /uma <tool> [args], /mcp-sync — use and sync MCP tools',
    '- /routes, /tools, /mcp — inspect connected modules',
  ].join('\n');
}

export function buildFallbackPrompt(ctx: TurnContext): string {
  const factLine =
    ctx.relevantFacts.length > 0
      ? ` Relevant facts: ${ctx.relevantFacts.map((f) => `${f.key}=${f.value}`).join(', ')}.`
      : '';
  return `No exact route matched "${ctx.message.text}" (topic: ${ctx.topic.topic}).${factLine} Say "help" for available commands.`;
}

export function buildSystemPromptSnapshot(ctx: TurnContext): string {
  return [
    `Name: ${ctx.personality.name} (tone: ${ctx.personality.tone})`,
    `Role: ${ctx.role.id} — ${ctx.role.description}`,
    `Topic: ${ctx.topic.topic} (confidence: ${ctx.topic.confidence.toFixed(2)})`,
    `Recent turns: ${ctx.recentTurns.length}, Active tasks: ${ctx.activeTasks.length}`,
  ].join(' | ');
}
