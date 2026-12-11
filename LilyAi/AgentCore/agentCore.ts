import type {McpSecretSyncer} from '../../Mcp/index.ts';
import type {ToolRegistry} from '../../Tools/index.ts';
import type {AgentProfileStore} from '../AgentProfile/index.ts';
import type {BehaviorAction, BehaviorEngine, PendingConfirmation} from '../Behavior/index.ts';
import {buildTurnContext} from '../Context/index.ts';
import type {ConversationEngine} from '../Conversation/index.ts';
import type {HybridRecallParams} from '../Database/index.ts';
import type {KnowledgeEntry, KnowledgeStore} from '../Knowledge/index.ts';
import type {LearningStore} from '../Learning/index.ts';
import {defaultCategoriesForChannel, type MemoryFact, type MemoryStore, type RollingSummaryStore} from '../Memory/index.ts';
import type {ModelRouter} from '../ModelRouter/index.ts';
import {resolveTaskRoleForTurn, type PersonalityManager} from '../Personality/index.ts';
import {canRoleReadProjectMemory} from '../projectToolWiring.ts';
import {buildSystemPromptSnapshot} from '../Prompts/index.ts';
import {composeResponse} from '../Response/index.ts';
import type {RoleId, RoleManager, RoleProfile} from '../Role/index.ts';
import type {RosterStore, RosterSyncService} from '../Roster/index.ts';
import type {ExtendedLilyAiRouter} from '../Router/index.ts';
import type {TaskManager} from '../Task/index.ts';
import type {TopicClassifier, TopicId} from '../Topic/index.ts';
import type {NormalizedMessage, RouteResponse, RouteRule} from '../types.ts';
import {handleBuiltInAgentCommand} from './agentCommands.ts';
import {runConversationalTurn, type ConversationTrace} from './agentConversationFlow.ts';
import {handleConfirmationTurn, handleMatchedRouteTurn} from './agentRouteFlow.ts';

export interface AgentCoreDeps {
  router: ExtendedLilyAiRouter;
  roles: RoleManager;
  topics: TopicClassifier;
  memory: MemoryStore;
  personality: PersonalityManager;
  agentProfile?: AgentProfileStore;
  tasks: TaskManager;
  knowledge: KnowledgeStore;
  learning: LearningStore;
  behavior: BehaviorEngine;
  modelRouter: ModelRouter;
  conversation?: ConversationEngine;
  tools?: ToolRegistry;
  mcpSync?: McpSecretSyncer;
  roster?: RosterStore;
  rosterSync?: RosterSyncService;
  summaries?: RollingSummaryStore;
  onTurnRecorded?: (message: NormalizedMessage) => void;
  isWriteAction?: (rule: RouteRule, effectiveToolName: string) => boolean;
  authorizeTool?: (role: RoleProfile, toolName: string, message: NormalizedMessage) => string | null;
  executeConfirmedTool?: (pending: PendingConfirmation, message: NormalizedMessage) => Promise<RouteResponse>;
  hybridRecall?: (query: string | HybridRecallParams) => Promise<{facts: MemoryFact[]; knowledge: KnowledgeEntry[]}>;
}

export interface AgentTrace {
  role: RoleId;
  profileId: string;
  profileName?: string;
  autoSwapped?: boolean;
  swapReason?: string;
  topic: TopicId;
  confidence: number;
  behaviorAction: BehaviorAction;
  modelProvider: string;
  routeMatched?: string;
  promptSnapshot: string;
  memoryRecorded: boolean;
  conversation?: ConversationTrace;
  emoteUrl?: string | null;
  emoteEmotion?: string;
  avatarUrl?: string | null;
}

export interface AgentProcessResult {
  response: RouteResponse;
  trace: AgentTrace;
}

export interface AgentCore {
  processMessage: (message: NormalizedMessage) => Promise<AgentProcessResult>;
}

export function createAgentCore(deps: AgentCoreDeps): AgentCore {
  const {router, roles, topics, memory, personality, tasks, knowledge, learning, behavior, modelRouter, conversation} = deps;

  async function processMessage(message: NormalizedMessage): Promise<AgentProcessResult> {
    if (deps.roster && message.channel === 'discord') {
      deps.roster.recordIncomingMember({
        discordUserId: message.senderId,
        discordUsername: message.senderName,
        guildId: typeof message.metadata?.guildId === 'string' ? message.metadata.guildId : undefined,
        timestamp: message.timestamp,
      });
    }
    const role = roles.resolveRole(message);
    const topicMatch = topics.classify(message);
    const resolvedRole = resolveTaskRoleForTurn({
      messageText: message.text,
      topic: topicMatch,
      profiles: personality.listProfiles(),
      defaultProfileId: personality.getActiveProfileId(),
      autoSwapEnabled: personality.isAutoSwapEnabled(),
    });
    const activeProfile = resolvedRole.profile;
    const allowProjectRead = canRoleReadProjectMemory(role);
    const projectId = typeof message.metadata?.projectId === 'string' ? message.metadata.projectId : undefined;
    const recalled = deps.hybridRecall
      ? await deps.hybridRecall({query: message.text, channel: message.channel, roleId: role.id, senderId: message.senderId, projectId, allowProjectRead})
      : {
          facts: memory.recallFacts(message.text, {
            categories: defaultCategoriesForChannel(message.channel).filter((c) => allowProjectRead || c !== 'project'),
            senderId: message.senderId, allowOperator: allowProjectRead,
          }),
          knowledge: knowledge.searchDocuments(message.text, 3),
        };
    const ctx = buildTurnContext({
      message, role, topic: topicMatch, personality: activeProfile,
      agentProfile: deps.agentProfile?.getProfile(),
      recentTurns: memory.getRecentTurns(message.conversationId, 6, message.senderId),
      channelActivity: memory.getRecentTurns(message.conversationId, 10).filter((t) => t.senderId !== message.senderId).slice(-4),
      relevantFacts: recalled.facts, relevantKnowledge: recalled.knowledge,
      preferences: learning.getAllPreferences(),
      activeTasks: tasks.listTasks('in_progress').concat(tasks.listTasks('queued')),
      speakerRoster: deps.roster?.getMember(message.senderId),
      rosterStats: deps.roster?.getStats(),
      conversationSummary: deps.summaries?.getSummary(message.conversationId, message.senderId)?.summaryText,
      autoSwapped: resolvedRole.autoSwapped,
      taskRoleReason: resolvedRole.reason,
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
        response = composeResponse(ctx, {ok: true, body: missing.prompt ?? 'Additional details required.', payload: {rulesApplied: missing.rulesApplied}});
      } else {
        const matchedRule = router.matchRule(message);
        if (matchedRule) {
          const routed = await handleMatchedRouteTurn(ctx, matchedRule, deps);
          response = routed.response;
          behaviorAction = routed.behaviorAction;
          routeMatched = routed.routeMatched;
        } else {
          const builtIn = await handleBuiltInAgentCommand(ctx, {
            memory, personality, tasks, knowledge, learning,
            roster: deps.roster, rosterSync: deps.rosterSync, mcpSync: deps.mcpSync, tools: deps.tools,
          });
          if (builtIn) { response = builtIn; } else {
            const turnResult = await runConversationalTurn({
              ctx, modelRouter, learning, conversation, tools: deps.tools,
              mcpSync: deps.mcpSync, behavior, roles, authorizeTool: deps.authorizeTool,
            });
            response = turnResult.response;
            modelProvider = turnResult.modelProvider;
            behaviorAction = turnResult.behaviorAction ?? behaviorAction;
            conversationTrace = turnResult.conversationTrace;
          }
        }
      }
    }

    memory.recordTurn({
      channel: message.channel, conversationId: message.conversationId,
      senderId: message.senderId, senderName: message.senderName,
      userText: message.text, replyText: response.replyText,
      topic: conversationTrace?.activeTopic ?? topicMatch.topic, timestamp: message.timestamp,
    });
    deps.onTurnRecorded?.(message);

    const detectedEmotion = conversationTrace?.emotion ?? 'neutral';
    const portrait = deps.agentProfile?.resolvePortraitForEmotion(detectedEmotion);

    return {
      response,
      trace: {
        role: role.id, profileId: activeProfile.id, profileName: activeProfile.name,
        autoSwapped: resolvedRole.autoSwapped, swapReason: resolvedRole.reason,
        topic: topicMatch.topic, confidence: topicMatch.confidence,
        behaviorAction, modelProvider, routeMatched, promptSnapshot: buildSystemPromptSnapshot(ctx),
        memoryRecorded: true, conversation: conversationTrace,
        emoteUrl: portrait?.mediaUrl ?? null,
        emoteEmotion: portrait?.matchedEmotion ?? detectedEmotion,
        avatarUrl: deps.agentProfile?.getEffectiveAvatarUrl() ?? null,
      },
    };
  }

  return {processMessage};
}
