import type {MemoryTurn} from '../Memory/index.ts';
import type {TopicMatch} from '../Topic/index.ts';
import type {
  ConversationIntent,
  ConversationStyleId,
  DialogueState,
  EmotionSignal,
  IntentAnalysis,
  SpeechAct,
} from './types.ts';

const EMOTION_PATTERNS: Array<[EmotionSignal, RegExp]> = [
  ['sad', /\b(sad|down|lonely|heartbroken|depressed|crying|cry|upset|hurt|grief|miss you|feeling blue)\b|😢|😭|💔|😞|😔/i],
  ['tired', /\b(tired|exhausted|drained|burnout|burnt out|sleepy|long day)\b|😩|🥱|😴/i],
  ['frustrated', /\b(stuck|annoyed|frustrated|broken|bug|failing|again|hate|ugh)\b|😤|😠|🤦/i],
  ['stressed', /\b(stressed|overwhelmed|anxious|worried|deadline|panic)\b|😰|😥/i],
  ['surprised', /\b(whoa|woah|wait what|no way|omg|shocked|surprised|unbelievable)\b|😮|😲|🤯/i],
  ['playful', /\b(haha|hehe|lol|lmao|tease|joking|kidding|silly|boop|blep)\b|😜|😝|😏|🤭/i],
  ['excited', /\b(awesome|yay|woohoo|pumped|hyped|thrilled|excited|stoked)\b|🎉|🥳|🔥/i],
  ['happy', /\b(happy|glad|cheerful|smiling|grateful|love|worked|fixed|great|nice)\b|😊|😄|😁|❤️|💕/i],
  ['curious', /\b(wonder|curious|brainstorm|idea|imagine|what if|how does|why does)\b|🤔/i],
];

const TECHNICAL_PATTERN =
  /\b(api|backend|frontend|server|database|sql|bug|error|code|coding|typescript|python|express|route|deploy|docker|mcp|debug|endpoint|auth|regex)\b/i;
const TASK_PATTERN =
  /^\/|\b(create|add|schedule|remind|search|research|run|execute|fetch|fix my|help me|can you|please)\b/i;
const CREATIVE_PATTERN =
  /\b(story|brainstorm|idea|design|character|imagine|worldbuild|write a|concept|name ideas)\b/i;
const CLOSING_PATTERN =
  /^(bye|goodbye|see ya|good night|gn|thanks|thank you|ttyl|catch you later)\b/i;
const OPENING_PATTERN = /^(hi|hello|hey|yo|morning|evening|sup|hiya)\b/i;

function detectEmotion(text: string): EmotionSignal {
  for (const [emotion, pattern] of EMOTION_PATTERNS) {
    if (pattern.test(text)) return emotion;
  }
  return 'neutral';
}

function inferTopic(
  text: string,
  topicMatch: TopicMatch,
  state?: DialogueState,
): string {
  const trimmed = text.trim();
  const lower = trimmed.toLowerCase();
  if (OPENING_PATTERN.test(trimmed) && trimmed.split(/\s+/).length <= 4) {
    return 'general chat';
  }
  if (/backend|api|server|endpoint|database/.test(lower)) return 'backend troubleshooting';
  if (/coding|code|typescript|bug|debug|compile/.test(lower)) return 'software development';
  if (/tired|exhausted|break|rest|burnout|long day/.test(lower)) return 'energy and rest';
  if (CREATIVE_PATTERN.test(lower)) return 'creative exploration';
  if (topicMatch.topic !== 'general') return topicMatch.topic;
  if (state?.activeTopic && trimmed.split(/\s+/).length <= 8) {
    return state.activeTopic;
  }
  const cleaned = trimmed.replace(/[^\w\s]/g, ' ').trim().split(/\s+/).slice(0, 4).join(' ');
  return cleaned ? cleaned.toLowerCase() : 'general chat';
}

function detectSpeechAct(
  text: string,
  inferredTopic: string,
  state?: DialogueState,
): SpeechAct {
  const trimmed = text.trim();
  if (CLOSING_PATTERN.test(trimmed)) return 'closing';
  if (OPENING_PATTERN.test(trimmed) && trimmed.split(/\s+/).length <= 4) {
    return 'opening';
  }
  if (
    state &&
    state.topicHistory.includes(inferredTopic) &&
    state.activeTopic !== inferredTopic
  ) {
    return 'returning_topic';
  }
  if (state?.lastFollowUpQuestion && !trimmed.endsWith('?') && state.turnCount > 0) {
    return 'answering_question';
  }
  if (trimmed.endsWith('?') || /\b(how|what|why|can you|could you|help)\b/i.test(trimmed)) {
    return 'asking_help';
  }
  return 'sharing_experience';
}

function pickStyle(
  intent: ConversationIntent,
  emotion: EmotionSignal,
  speechAct: SpeechAct,
  text: string,
  profileId: string,
): ConversationStyleId {
  if (speechAct === 'opening') return 'casual';
  if (CREATIVE_PATTERN.test(text)) return 'creative';
  if (intent === 'emotional' || emotion === 'tired' || emotion === 'stressed' || emotion === 'sad') {
    return 'companion';
  }
  if (intent === 'technical') {
    return emotion === 'frustrated' ? 'companion' : 'technical';
  }
  if (profileId === 'operator' && intent === 'task_request') return 'professional';
  if ((profileId === 'researcher' || profileId === 'coder') && intent !== 'casual') return 'technical';
  if (profileId !== 'lily' && intent === 'task_request') return 'professional';
  return 'casual';
}

export function analyzeConversationInput(params: {
  text: string;
  topicMatch: TopicMatch;
  recentTurns: MemoryTurn[];
  dialogueState?: DialogueState;
  profileId: string;
}): IntentAnalysis {
  const {text, topicMatch, dialogueState, profileId} = params;
  const trimmed = text.trim();
  const emotion = detectEmotion(trimmed);
  const inferredTopic = inferTopic(trimmed, topicMatch, dialogueState);
  const speechAct = detectSpeechAct(trimmed, inferredTopic, dialogueState);

  let intent: ConversationIntent = 'casual';
  let confidence = 0.72;

  if (trimmed.split(/\s+/).length <= 2 && /^(it|this|that|hmm|uh|help|why)\??$/i.test(trimmed)) {
    intent = 'ambiguous';
    confidence = 0.78;
  } else if (emotion === 'sad' || emotion === 'tired' || emotion === 'frustrated' || emotion === 'stressed') {
    intent = 'emotional';
    confidence = 0.88;
  } else if (TECHNICAL_PATTERN.test(trimmed)) {
    intent = 'technical';
    confidence = 0.86;
  } else if (TASK_PATTERN.test(trimmed)) {
    intent = 'task_request';
    confidence = 0.82;
  } else if (dialogueState?.activeTopic && speechAct === 'answering_question') {
    intent = dialogueState.previousIntent ?? 'casual';
    confidence = 0.8;
  }

  const styleRecommendation = pickStyle(intent, emotion, speechAct, trimmed, profileId);
  const shouldAskFollowUp =
    speechAct !== 'closing' &&
    (intent === 'emotional' || intent === 'ambiguous' || speechAct === 'sharing_experience');

  return {
    intent,
    speechAct,
    emotion,
    confidence,
    inferredTopic,
    styleRecommendation,
    shouldAskFollowUp,
  };
}
