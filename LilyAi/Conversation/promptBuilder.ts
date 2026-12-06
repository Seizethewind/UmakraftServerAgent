import type {TurnContext} from '../Context/index.ts';
import type {
  ConversationPlan,
  ConversationPolicy,
  DialogueState,
  IntentAnalysis,
  ResponseStrategyMode,
  StyleProfile,
} from './types.ts';

function formatRecentTurns(ctx: TurnContext): string {
  if (ctx.recentTurns.length === 0) return 'None (fresh conversation).';
  return ctx.recentTurns
    .slice(-4)
    .map((t) => `User: ${t.userText}\n${ctx.personality.name}: ${t.replyText}`)
    .join('\n');
}

function buildSystemPrompt(params: {
  ctx: TurnContext;
  policy: ConversationPolicy;
  state: DialogueState;
  analysis: IntentAnalysis;
  strategyMode: ResponseStrategyMode;
  style: StyleProfile;
}): string {
  const {ctx, policy, state, analysis, strategyMode, style} = params;
  const facts =
    ctx.relevantFacts.length > 0
      ? ctx.relevantFacts.map((f) => `${f.key}=${f.value}`).join('; ')
      : 'None';
  const knowledge =
    ctx.relevantKnowledge.length > 0
      ? ctx.relevantKnowledge.map((k) => `${k.title}: ${k.content.slice(0, 140)}`).join(' | ')
      : 'None';

  return [
    `You are ${ctx.personality.name} (${ctx.personality.roleTitle}).`,
    `Objective: ${policy.objective}. Core traits: ${ctx.personality.traits.join(', ')}.`,
    `Active Style: ${style.label} — ${style.guidance}`,
    `Response Strategy: ${strategyMode} (intent=${analysis.intent}, emotion=${analysis.emotion}, phase=${state.phase}, topic=${state.activeTopic ?? 'general'}).`,
    `Principles: ${policy.principles.join(' ')}`,
    `Avoid: ${policy.avoid.join(', ')}.`,
    `Known verified facts: ${facts}.`,
    `Relevant knowledge notes: ${knowledge}.`,
    'Never invent facts, tool results, or prior context that is not present.',
  ].join('\n');
}

function buildUserPrompt(ctx: TurnContext, state: DialogueState): string {
  return [
    `Channel: ${ctx.message.channel} | Role: ${ctx.role.id} | Turn #${state.turnCount}`,
    `Topic history: ${state.topicHistory.join(' -> ') || 'none'}`,
    'Recent conversation:',
    formatRecentTurns(ctx),
    '',
    `Latest message from user: ${ctx.message.text}`,
  ].join('\n');
}

function buildConversationalFallback(params: {
  ctx: TurnContext;
  state: DialogueState;
  analysis: IntentAnalysis;
  strategyMode: ResponseStrategyMode;
}): string {
  const {ctx, state, analysis, strategyMode} = params;
  const text = ctx.message.text.trim();
  const lower = text.toLowerCase();
  const topic = state.activeTopic ?? 'that';
  const prevTurn = ctx.recentTurns[ctx.recentTurns.length - 1];

  if (analysis.speechAct === 'closing') {
    return 'Anytime! Get some good rest, and ping me whenever you want to pick this back up.';
  }
  if (analysis.speechAct === 'opening' && state.turnCount <= 1) {
    return `Hey! Good to see you—how is your day going so far?`;
  }
  if (strategyMode === 'clarify') {
    return `Wait, tell me a bit more—what are we looking at right now?`;
  }
  if (/backend|api|server|database|endpoint/.test(lower)) {
    const continuing = prevTurn ? 'Ohhh, the backend is giving you trouble again?' : 'Sounds like a tricky backend issue.';
    return `${continuing} Is it an API connection issue, auth, or something failing in a route this time?`;
  }
  if (analysis.emotion === 'tired' || analysis.emotion === 'stressed') {
    return `Aww, you've been pushing really hard today! Maybe take a short breather first. What were you working on?`;
  }
  if (analysis.emotion === 'frustrated') {
    return `Ugh, I feel that—nothing drains energy faster than hitting the same snag. Want to vent about it or walk through what broke?`;
  }
  if (analysis.emotion === 'excited') {
    return `Nice!! I love hearing wins like that—what finally clicked?`;
  }
  if (analysis.styleRecommendation === 'creative') {
    return `Ooh, that sounds fun to explore! What vibe or direction are you leaning toward for ${topic}?`;
  }
  if (strategyMode === 'explanatory' || analysis.intent === 'technical') {
    return `Got it—for ${topic}, let's narrow down the exact symptom or error message you're seeing so we can tackle it step by step.`;
  }
  if (strategyMode === 'action_oriented') {
    return `On it! If you want me to run a web search, save a note, or queue a task for ${topic}, just tell me the details (or say "help" for slash shortcuts).`;
  }
  if (prevTurn && state.phase === 'continuing') {
    return `Makes sense—staying on ${topic}, how are you feeling about the next step from here?`;
  }
  return `I hear you! Tell me more about ${topic}—I'm right here with you.`;
}

export function buildConversationPlan(params: {
  ctx: TurnContext;
  policy: ConversationPolicy;
  state: DialogueState;
  analysis: IntentAnalysis;
}): ConversationPlan {
  const {ctx, policy, state, analysis} = params;
  const strategyMode = policy.responseStrategy[analysis.intent];
  const style = policy.styles[analysis.styleRecommendation];

  return {
    analysis,
    state,
    strategyMode,
    style,
    systemPrompt: buildSystemPrompt({ctx, policy, state, analysis, strategyMode, style}),
    userPrompt: buildUserPrompt(ctx, state),
    fallbackReply: buildConversationalFallback({ctx, state, analysis, strategyMode}),
  };
}
