import type {TurnContext} from '../Context/index.ts';
import type {
  ChatMessage,
  ConversationPlan,
  ConversationPolicy,
  DialogueState,
  IntentAnalysis,
  ResponseStrategyMode,
  StyleProfile,
} from './types.ts';

function buildChatMessages(ctx: TurnContext): ChatMessage[] {
  const history: ChatMessage[] = [];
  for (const turn of ctx.recentTurns.slice(-6)) {
    const userText = turn.userText.trim();
    const replyText = turn.replyText.trim();
    if (userText) history.push({role: 'user', content: userText});
    if (replyText) history.push({role: 'assistant', content: replyText});
  }
  history.push({role: 'user', content: ctx.message.text.trim()});
  return history;
}

function formatChannelActivity(ctx: TurnContext): string {
  const activity = ctx.channelActivity ?? [];
  if (activity.length === 0) return '';
  const lines = activity.map((t) => {
    const label = t.senderName?.trim() || t.senderId;
    return `- [${label}]: ${t.userText.slice(0, 90)}`;
  });
  return `Other members who spoke recently in this channel (separate people—do NOT continue their thread as the current speaker's):\n${lines.join('\n')}`;
}

function formatSpeakerRosterCard(ctx: TurnContext): string {
  const entry = ctx.speakerRoster;
  if (!entry) return '';
  const trainerText = entry.trainerId
    ? `Trainer ID: ${entry.trainerId}, IGN: ${entry.ingameName ?? 'pending MCP sync'}`
    : 'Trainer ID: not linked yet (they can link in chat or with /link <trainerId>)';
  return `[Active Speaker Roster] Discord: ${entry.discordUsername} (ID: ${entry.discordUserId}) | ${trainerText}.`;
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
  const speakerLabel = ctx.message.senderName?.trim() || ctx.message.senderId;
  const otherMembersNote = formatChannelActivity(ctx);
  const facts =
    ctx.relevantFacts.length > 0
      ? ctx.relevantFacts.map((f) => `${f.key}=${f.value}`).join('; ')
      : '';
  const knowledge =
    ctx.relevantKnowledge.length > 0
      ? ctx.relevantKnowledge
          .map((k) => {
            const body = k.content.trim();
            const excerpt = body.length > 1200 ? `${body.slice(0, 1200)}…` : body;
            return `${k.title}: ${excerpt}`;
          })
          .join('\n\n')
      : '';
  const rules = ctx.personality.behaviorRules.join(' ');
  const isWarmCompanion =
    ctx.personality.tone === 'warm' || ctx.personality.tone === 'playful';

  const speakerCard = formatSpeakerRosterCard(ctx);
  const lines = [
    `You are ${ctx.personality.name}, chatting naturally on ${ctx.message.channel}.`,
    `Active speaker: ${speakerLabel} (account ID: ${ctx.message.senderId}, role: ${ctx.role.id}). Treat each member as a separate individual and address ${speakerLabel} directly when natural.`,
    speakerCard,
    isWarmCompanion
      ? 'Personality: warm, playful friend who talks like a real person in chat—relaxed, curious, supportive, never stiff or robotic.'
      : `Persona: ${ctx.personality.roleTitle} (${ctx.personality.traits.join(', ')}).`,
    `Style: ${style.label} — ${style.guidance}`,
    'Length & energy: match the user naturally. Keep casual hellos and quick banter short and breezy (1-2 sentences); go deeper only when they write more or ask for detail.',
    'Never mention profile IDs, router status, turn counts, or command menus like /help unless the user explicitly asks.',
    rules ? `Rules: ${rules}` : '',
    analysis.emotion !== 'neutral'
      ? `Mood cue: ${speakerLabel} seems ${analysis.emotion}; respond with matching care (${strategyMode}).`
      : '',
    state.activeTopic ? `Current topic with ${speakerLabel}: ${state.activeTopic}.` : '',
    otherMembersNote,
    `Principles: ${policy.principles.join(' ')} Avoid: ${policy.avoid.join(', ')}.`,
    ctx.conversationSummary ? `[Conversation Summary]: ${ctx.conversationSummary}` : '',
    facts ? `Verified memory facts: ${facts}.` : '',
    knowledge ? `Relevant notes: ${knowledge}.` : '',
    'For "memberlist", member lookups, or linking a Trainer ID in chat, use roster_list, roster_lookup, or roster_link_self.',
    'When tools are provided, call read tools directly to fetch real data before answering instead of guessing; never claim a tool ran if it did not.',
    'Never invent facts, tool outputs, or past messages that were not actually shared.',
  ];

  return lines.filter(Boolean).join('\n');
}

function buildConversationalFallback(params: {
  ctx: TurnContext;
  state: DialogueState;
  analysis: IntentAnalysis;
  strategyMode: ResponseStrategyMode;
}): string {
  const {ctx, state, analysis, strategyMode} = params;
  const lower = ctx.message.text.trim().toLowerCase();
  const topic = state.activeTopic ?? 'that';
  const prevTurn = ctx.recentTurns[ctx.recentTurns.length - 1];

  if (analysis.speechAct === 'closing') {
    return 'Anytime! Get some good rest, and ping me whenever you want to hang out or pick this back up.';
  }
  if (analysis.speechAct === 'opening') {
    return prevTurn
      ? 'Hey again! Good to see you—what are you up to now?'
      : 'Hey!! Good to see you—how is your day going so far?';
  }
  if (strategyMode === 'clarify') {
    return 'Wait, give me a tiny bit more context—what are we looking at right now?';
  }
  if (/backend|api|server|database|endpoint/.test(lower)) {
    const continuing = prevTurn ? 'Ohhh, the backend is acting up again?' : 'Sounds like a tricky backend snag.';
    return `${continuing} Is it a route failing, auth, or something else acting weird?`;
  }
  if (analysis.emotion === 'tired' || analysis.emotion === 'stressed') {
    return "Aww, sounds like you've had a heavy day! Take a quick breather if you can—what's been draining you?";
  }
  if (analysis.emotion === 'frustrated') {
    return 'Ugh, I feel that—nothing drains energy faster than hitting the same snag. Want to vent about it or look at what broke together?';
  }
  if (analysis.emotion === 'excited') {
    return 'Nice!! Love hearing wins like that—what happened?';
  }
  if (analysis.styleRecommendation === 'creative') {
    return `Ooh, that sounds fun to riff on! What vibe are you leaning toward for ${topic}?`;
  }
  if (strategyMode === 'explanatory' || analysis.intent === 'technical') {
    return `Gotcha—for ${topic}, drop the exact error or behavior you're seeing and we'll figure it out together.`;
  }
  if (strategyMode === 'action_oriented') {
    return `I'm on it! Tell me what details you want me to use for ${topic} and we'll get it rolling.`;
  }
  if (prevTurn && state.phase === 'continuing') {
    return `Makes sense—staying on ${topic}, how are you feeling about it from here?`;
  }
  return `I'm listening! Tell me more—I'm right here with you.`;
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
    userPrompt: ctx.message.text.trim(),
    chatMessages: buildChatMessages(ctx),
    fallbackReply: buildConversationalFallback({ctx, state, analysis, strategyMode}),
  };
}
