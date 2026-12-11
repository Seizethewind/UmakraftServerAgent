export type ChannelMode = 'http' | 'discord' | 'telegram';
export type ProfileId = 'lily' | 'coder' | 'researcher' | 'operator' | string;
export type PersonalityTone = 'concise' | 'warm' | 'technical' | 'playful';

export type ToolFocusGroup =
  | 'coding_mcp'
  | 'project_read'
  | 'web'
  | 'knowledge'
  | 'ops'
  | 'memory'
  | 'tasks'
  | 'roster';

export interface TaskRoleItem {
  id: string;
  name: string;
  roleTitle: string;
  tone: PersonalityTone;
  greeting: string;
  signOff: string;
  traits: string[];
  behaviorRules: string[];
  isBuiltIn?: boolean;
  enabled?: boolean;
  toolGroups?: ToolFocusGroup[];
  triggerKeywords?: string[];
}

export interface TaskRoleStateResponse {
  autoSwapEnabled: boolean;
  activeProfileId: string;
  profiles: TaskRoleItem[];
}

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
    profileName?: string;
    autoSwapped?: boolean;
    swapReason?: string;
    topic: string;
    confidence: number;
    modelProvider: string;
    routeMatched?: string;
    conversation?: ConversationTraceSnapshot;
    emoteUrl?: string | null;
    emoteEmotion?: string;
    avatarUrl?: string | null;
  };
}

export interface ChatTurnItem {
  id: string;
  userText: string;
  replyText: string;
  channel: ChannelMode;
  profileId: string;
  profileName?: string;
  autoSwapped?: boolean;
  swapReason?: string;
  modelProvider: string;
  timestamp: string;
  conversation?: ConversationTraceSnapshot;
  feedbackSent?: 'positive' | 'negative';
  emoteUrl?: string | null;
  emoteEmotion?: string;
}

export interface ModelProviderItem {
  id: string;
  kind: 'deterministic' | 'external';
  modelName: string;
  available: boolean;
  active: boolean;
}
