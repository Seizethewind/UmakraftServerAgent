export type ConversationIntent =
  | 'casual'
  | 'technical'
  | 'emotional'
  | 'ambiguous'
  | 'task_request';

export type SpeechAct =
  | 'opening'
  | 'sharing_experience'
  | 'asking_help'
  | 'answering_question'
  | 'returning_topic'
  | 'closing';

export type EmotionSignal =
  | 'neutral'
  | 'happy'
  | 'sad'
  | 'curious'
  | 'excited'
  | 'frustrated'
  | 'tired'
  | 'stressed'
  | 'playful'
  | 'surprised';

export type ConversationStyleId =
  | 'casual'
  | 'technical'
  | 'companion'
  | 'professional'
  | 'creative';

export type DialoguePhase = 'opening' | 'continuing' | 'returning' | 'closing';

export type ResponseStrategyMode =
  | 'conversational'
  | 'explanatory'
  | 'empathetic'
  | 'clarify'
  | 'action_oriented';

export interface StyleProfile {
  id: ConversationStyleId;
  label: string;
  guidance: string;
}

export interface ConversationPolicy {
  objective: string;
  principles: string[];
  responseStrategy: Record<ConversationIntent, ResponseStrategyMode>;
  styles: Record<ConversationStyleId, StyleProfile>;
  avoid: string[];
}

export interface IntentAnalysis {
  intent: ConversationIntent;
  speechAct: SpeechAct;
  emotion: EmotionSignal;
  confidence: number;
  inferredTopic: string;
  styleRecommendation: ConversationStyleId;
  shouldAskFollowUp: boolean;
}

export interface DialogueState {
  conversationId: string;
  activeTopic: string | null;
  topicHistory: string[];
  previousIntent: ConversationIntent | null;
  phase: DialoguePhase;
  speechAct: SpeechAct;
  emotion: EmotionSignal;
  activeStyle: ConversationStyleId;
  turnCount: number;
  lastFollowUpQuestion: string | null;
  updatedAt: string;
}

export interface ConversationEvaluation {
  answeredMeaning: boolean;
  preservedTopic: boolean;
  appropriateTone: boolean;
  nonRepetitive: boolean;
  usefulFollowUp: boolean;
  noInventedContext: boolean;
  characterVoiceConsistent?: boolean;
  notes: string[];
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ConversationPlan {
  analysis: IntentAnalysis;
  state: DialogueState;
  strategyMode: ResponseStrategyMode;
  style: StyleProfile;
  systemPrompt: string;
  userPrompt: string;
  chatMessages: ChatMessage[];
  fallbackReply: string;
}
