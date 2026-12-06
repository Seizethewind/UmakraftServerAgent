export type ChannelMode = 'http' | 'discord' | 'telegram';
export type ProfileId = 'lily' | 'researcher' | 'operator';

export interface ConversationEvalSnapshot {
  answeredMeaning: boolean;
  preservedTopic: boolean;
  appropriateTone: boolean;
  nonRepetitive: boolean;
  usefulFollowUp: boolean;
  noInventedContext: boolean;
  notes: string[];
}

export interface ConversationTraceSnapshot {
  intent: string;
  speechAct: string;
  emotion: string;
  phase: string;
  style: string;
  strategyMode: string;
  activeTopic: string | null;
  turnCount: number;
  evaluation?: ConversationEvalSnapshot;
}

export interface AgentProcessPayload {
  response: {
    ok: boolean;
    channel: ChannelMode;
    conversationId: string;
    replyText: string;
    error?: string;
  };
  trace: {
    role: string;
    profileId: string;
    topic: string;
    confidence: number;
    modelProvider: string;
    routeMatched?: string;
    conversation?: ConversationTraceSnapshot;
  };
}

export interface ChatTurnItem {
  id: string;
  userText: string;
  replyText: string;
  channel: ChannelMode;
  profileId: string;
  modelProvider: string;
  timestamp: string;
  conversation?: ConversationTraceSnapshot;
  feedbackSent?: 'positive' | 'negative';
}

export interface ModelProviderItem {
  id: string;
  kind: 'deterministic' | 'external';
  modelName: string;
  available: boolean;
  active: boolean;
}
