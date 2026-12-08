import type {
  BehaviorAction,
  BehaviorEngine,
  PendingConfirmation,
} from '../Behavior/index.ts';
import {buildTurnContext} from '../Context/index.ts';
import type {ConversationEngine} from '../Conversation/index.ts';
import type {KnowledgeEntry, KnowledgeStore} from '../Knowledge/index.ts';
import type {LearningStore} from '../Learning/index.ts';
import type {MemoryFact, MemoryStore} from '../Memory/index.ts';
import type {ModelRouter} from '../ModelRouter/index.ts';
import type {PersonalityManager} from '../Personality/index.ts';
import {buildSystemPromptSnapshot} from '../Prompts/index.ts';
import {composeResponse} from '../Response/index.ts';
import type {RoleId, RoleManager, RoleProfile} from '../Role/index.ts';
import type {ExtendedLilyAiRouter} from '../Router/index.ts';
import type {TaskManager} from '../Task/index.ts';
import type {TopicClassifier, TopicId} from '../Topic/index.ts';
import type {NormalizedMessage, RouteResponse, RouteRule} from '../types.ts';
import {handleBuiltInAgentCommand} from './agentCommands.ts';
import {
  runConversationalTurn,
  type ConversationTrace,
} from './agentConversationFlow.ts';
import {handleConfirmationTurn, handleMatchedRouteTurn} from './agentRouteFlow.ts';

export interface AgentCoreDeps {
  router: ExtendedLilyAiRouter;
  roles: RoleManager;
  topics: TopicClassifier;
  memory: MemoryStore;
  personality: PersonalityManager;
  tasks: TaskManager;
  knowledge: KnowledgeStore;
  learning: LearningStore;
  behavior: BehaviorEngine;
  modelRouter: ModelRouter;
  conversation?: ConversationEngine;
  isWriteAction?: (rule: RouteRule, effectiveToolName: string) => boolean;
  authorizeTool?: (
    role: RoleProfile,
    toolName: string,
    message: NormalizedMessage,
  ) => string | null;
  executeConfirmedTool?: (
    pending: PendingConfirmation,
    message: NormalizedMessage,
  ) => Promise<RouteResponse>;
  hybridRecall?: (query: string) => Promise<{
    facts: MemoryFact[];
    knowledge: KnowledgeEntry[];
  }>;
}

export interface AgentTrace {
  role: RoleId;
  profileId: string;
  topic: TopicId;
  confidence: number;
  behaviorAction: BehaviorAction;
  modelProvider: string;
  routeMatched?: string;
  promptSnapshot: string;
  memoryRecorded: boolean;
  conversation?: ConversationTrace;
}

export interface AgentProcessResult {
  response: RouteResponse;
  trace: AgentTrace;
}

export interface AgentCore {
  processMessage: (message: NormalizedMessage) => Promise<AgentProcessResult>;
}

export function createAgentCore(deps: AgentCoreDeps): AgentCore {
  const {
    router,
    roles,
    topics,
    memory,
    personality,
    tasks,
    knowledge,
    learning,
    behavior,
    modelRouter,
    conversation,
  } = deps;

  async function processMessage(
    message: NormalizedMessage,
  ): Promise<AgentProcessResult> {
    const role = roles.resolveRole(message);
    const topicMatch = topics.classify(message);
    const activeProfile = personality.getProfile();
    const recalled = deps.hybridRecall
      ? await deps.hybridRecall(message.text)
      : {
          facts: memory.recallFacts(message.text),
          knowledge: knowledge.searchDocuments(message.text, 3),
        };
    const ctx = buildTurnContext({
      message,
      role,
      topic: topicMatch,
      personality: activeProfile,
      recentTurns: memory.getRecentTurns(message.conversationId, 6),
      relevantFacts: recalled.facts,
      relevantKnowledge: recalled.knowledge,
      preferences: learning.getAllPreferences(),
      activeTasks: tasks.listTasks('in_progress').concat(tasks.listTasks('queued')),
    });

    let behaviorAction: BehaviorAction = 'proceed';
    let modelProvider = 'deterministic';
    let routeMatched: string | undefined;
    let conversationTrace: ConversationTrace | undefined;
    let response: RouteResponse;

    const confirmedTurn = await handleConfirmationTurn(ctx, deps);
    if (confirmedTurn) {
      response = confirmedTurn.response;
      behaviorAction = confirmedTurn.behaviorAction;
    } else {
      const missing = behavior.evaluateMissingInput(ctx);
      if (missing) {
        behaviorAction = missing.action;
        response = composeResponse(ctx, {
          ok: true,
          body: missing.prompt ?? 'Additional details required.',
          payload: {rulesApplied: missing.rulesApplied},
        });
      } else {
        const matchedRule = router.matchRule(message);
        if (matchedRule) {
          const routed = await handleMatchedRouteTurn(ctx, matchedRule, deps);
          response = routed.response;
          behaviorAction = routed.behaviorAction;
          routeMatched = routed.routeMatched;
        } else {
          const builtIn = handleBuiltInAgentCommand(ctx, {
            memory,
            personality,
            tasks,
            knowledge,
            learning,
          });
          if (builtIn) {
            response = builtIn;
          } else {
            const turnResult = await runConversationalTurn({
              ctx,
              modelRouter,
              learning,
              conversation,
            });
            response = turnResult.response;
            modelProvider = turnResult.modelProvider;
            conversationTrace = turnResult.conversationTrace;
          }
        }
      }
    }

    memory.recordTurn({
      channel: message.channel,
      conversationId: message.conversationId,
      senderId: message.senderId,
      userText: message.text,
      replyText: response.replyText,
      topic: conversationTrace?.activeTopic ?? topicMatch.topic,
      timestamp: message.timestamp,
    });

    return {
      response,
      trace: {
        role: role.id,
        profileId: activeProfile.id,
        topic: topicMatch.topic,
        confidence: topicMatch.confidence,
        behaviorAction,
        modelProvider,
        routeMatched,
        promptSnapshot: buildSystemPromptSnapshot(ctx),
        memoryRecorded: true,
        conversation: conversationTrace,
      },
    };
  }

  return {processMessage};
}
