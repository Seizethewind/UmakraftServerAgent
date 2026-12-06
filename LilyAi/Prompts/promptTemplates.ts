import type {TurnContext} from '../Context/index.ts';

export function buildGreetingPrompt(ctx: TurnContext): string {
  const {personality, role} = ctx;
  return `${personality.greeting} Active profile: ${personality.id} (${personality.roleTitle}), Role: ${role.id}. Say "help" for commands.`;
}

export function buildHelpPrompt(ctx: TurnContext): string {
  return [
    `${ctx.personality.name} (${ctx.personality.id}) deterministic commands:`,
    '- /status, /routes, /tools, /mcp — inspect system and connected tools',
    '- /search <query>, /research <topic> — search and research the web',
    '- /ask <question>, /uma <tool> [args], /mcp-sync — use and sync MCP tools',
    '- /profile <lily|researcher|operator>, /profiles — switch personality profile',
    '- /note add <title> | <content>, /note search <query> — manage Knowledge notes',
    '- /prefer <key> = <value>, /feedback good|bad [note] — Learning updates',
    '- /confirm, /cancel — approve or discard staged write actions',
    '- "remember <key> = <value>", "recall <query>", "task add <title>", "tasks"',
  ].join('\n');
}

export function buildFallbackPrompt(ctx: TurnContext): string {
  const factLine =
    ctx.relevantFacts.length > 0
      ? ` Relevant facts: ${ctx.relevantFacts.map((f) => `${f.key}=${f.value}`).join(', ')}.`
      : '';
  return `No exact route matched "${ctx.message.text}" (profile: ${ctx.personality.id}, topic: ${ctx.topic.topic}).${factLine} Say "help" for available commands.`;
}

export function buildSystemPromptSnapshot(ctx: TurnContext): string {
  return [
    `Profile: ${ctx.personality.id}/${ctx.personality.name} (tone: ${ctx.personality.tone})`,
    `Role: ${ctx.role.id}`,
    `Topic: ${ctx.topic.topic} (${ctx.topic.confidence.toFixed(2)})`,
    `Knowledge hits: ${ctx.relevantKnowledge.length}, Active tasks: ${ctx.activeTasks.length}`,
  ].join(' | ');
}
