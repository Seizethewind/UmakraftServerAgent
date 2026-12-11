import {buildDefaultSpeakingVoice, normalizeSpeakingVoice} from '../AgentProfile/index.ts';
import type {TurnContext} from '../Context/index.ts';
import type {ConversationEvaluation, ConversationPlan} from './types.ts';
import {detectRoboticPhrasing} from './voiceLockPrompt.ts';

function normalizeWords(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 3),
  );
}

export function evaluateConversationTurn(params: {
  ctx: TurnContext;
  plan: ConversationPlan;
  replyText: string;
}): ConversationEvaluation {
  const {ctx, plan, replyText} = params;
  const cleanReply = replyText.trim();
  const lowerReply = cleanReply.toLowerCase();
  const notes: string[] = [];

  const answeredMeaning =
    cleanReply.length >= 12 &&
    !/no exact route matched/i.test(cleanReply) &&
    !/say "help" for available commands/i.test(cleanReply);
  if (!answeredMeaning) notes.push('Reply felt generic or command-fallback oriented.');

  const topicWords = normalizeWords(plan.state.activeTopic ?? '');
  const replyWords = normalizeWords(cleanReply);
  const preservedTopic =
    plan.state.phase === 'opening' ||
    topicWords.size === 0 ||
    Array.from(topicWords).some((w) => replyWords.has(w)) ||
    cleanReply.length > 20;

  const hasRoboticLeak = detectRoboticPhrasing(cleanReply);
  const voice = normalizeSpeakingVoice(ctx.agentProfile?.speakingVoice, buildDefaultSpeakingVoice());
  const characterVoiceConsistent = !hasRoboticLeak;
  const appropriateTone = !(
    ((plan.style.id === 'casual' || plan.style.id === 'companion') && hasRoboticLeak) ||
    (voice.forceRouterLock && hasRoboticLeak)
  );
  if (!appropriateTone) notes.push('Tone sounded too formal or robotic for Lily character lock.');

  const prevReplies = ctx.recentTurns.slice(-3).map((t) => t.replyText.trim().toLowerCase());
  const nonRepetitive = !prevReplies.includes(lowerReply);
  if (!nonRepetitive) notes.push('Reply repeated a recent assistant response.');

  const hasQuestion = cleanReply.includes('?');
  const usefulFollowUp = plan.analysis.shouldAskFollowUp ? hasQuestion : true;
  if (!usefulFollowUp) notes.push('Missed helpful follow-up in an open/emotional turn.');

  const noInventedContext = !/\b(earlier you told me your password|as you emailed)\b/i.test(
    cleanReply,
  );

  return {
    answeredMeaning,
    preservedTopic,
    appropriateTone,
    nonRepetitive,
    usefulFollowUp,
    noInventedContext,
    characterVoiceConsistent,
    notes,
  };
}
