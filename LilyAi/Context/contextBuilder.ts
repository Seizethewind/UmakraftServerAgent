import type {MemoryFact, MemoryTurn} from '../Memory/index.ts';
import type {PersonalityProfile} from '../Personality/index.ts';
import type {RoleProfile} from '../Role/index.ts';
import type {LilyTask} from '../Task/index.ts';
import type {TopicMatch} from '../Topic/index.ts';
import type {NormalizedMessage} from '../types.ts';

export interface TurnContext {
  message: NormalizedMessage;
  role: RoleProfile;
  topic: TopicMatch;
  personality: PersonalityProfile;
  recentTurns: MemoryTurn[];
  relevantFacts: MemoryFact[];
  activeTasks: LilyTask[];
  builtAt: string;
}

export interface ContextInputs {
  message: NormalizedMessage;
  role: RoleProfile;
  topic: TopicMatch;
  personality: PersonalityProfile;
  recentTurns: MemoryTurn[];
  relevantFacts: MemoryFact[];
  activeTasks: LilyTask[];
}

export function buildTurnContext(inputs: ContextInputs): TurnContext {
  return {
    message: inputs.message,
    role: inputs.role,
    topic: inputs.topic,
    personality: inputs.personality,
    recentTurns: inputs.recentTurns,
    relevantFacts: inputs.relevantFacts,
    activeTasks: inputs.activeTasks,
    builtAt: new Date().toISOString(),
  };
}
