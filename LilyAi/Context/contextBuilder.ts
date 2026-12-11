import type {AgentProfileData} from '../AgentProfile/index.ts';
import type {KnowledgeEntry} from '../Knowledge/index.ts';
import type {MemoryFact, MemoryTurn} from '../Memory/index.ts';
import type {PersonalityProfile} from '../Personality/index.ts';
import type {RoleProfile} from '../Role/index.ts';
import type {RosterMemberEntry, RosterStats} from '../Roster/index.ts';
import type {LilyTask} from '../Task/index.ts';
import type {TopicMatch} from '../Topic/index.ts';
import type {NormalizedMessage} from '../types.ts';

export interface TurnContext {
  message: NormalizedMessage;
  role: RoleProfile;
  topic: TopicMatch;
  personality: PersonalityProfile;
  agentProfile?: AgentProfileData;
  recentTurns: MemoryTurn[];
  channelActivity?: MemoryTurn[];
  relevantFacts: MemoryFact[];
  relevantKnowledge: KnowledgeEntry[];
  preferences: Record<string, string>;
  activeTasks: LilyTask[];
  speakerRoster?: RosterMemberEntry;
  rosterStats?: RosterStats;
  conversationSummary?: string;
  autoSwapped?: boolean;
  taskRoleReason?: string;
  builtAt: string;
}

export interface ContextInputs {
  message: NormalizedMessage;
  role: RoleProfile;
  topic: TopicMatch;
  personality: PersonalityProfile;
  agentProfile?: AgentProfileData;
  recentTurns: MemoryTurn[];
  channelActivity?: MemoryTurn[];
  relevantFacts: MemoryFact[];
  relevantKnowledge?: KnowledgeEntry[];
  preferences?: Record<string, string>;
  activeTasks: LilyTask[];
  speakerRoster?: RosterMemberEntry;
  rosterStats?: RosterStats;
  conversationSummary?: string;
  autoSwapped?: boolean;
  taskRoleReason?: string;
}

export function buildTurnContext(inputs: ContextInputs): TurnContext {
  return {
    message: inputs.message,
    role: inputs.role,
    topic: inputs.topic,
    personality: inputs.personality,
    agentProfile: inputs.agentProfile,
    recentTurns: inputs.recentTurns,
    channelActivity: inputs.channelActivity ?? [],
    relevantFacts: inputs.relevantFacts,
    relevantKnowledge: inputs.relevantKnowledge ?? [],
    preferences: inputs.preferences ?? {},
    activeTasks: inputs.activeTasks,
    speakerRoster: inputs.speakerRoster,
    rosterStats: inputs.rosterStats,
    conversationSummary: inputs.conversationSummary,
    autoSwapped: inputs.autoSwapped,
    taskRoleReason: inputs.taskRoleReason,
    builtAt: new Date().toISOString(),
  };
}
