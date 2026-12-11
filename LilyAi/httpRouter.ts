import {Router} from 'express';
import type {AgentCore} from './AgentCore/index.ts';
import type {BehaviorEngine} from './Behavior/index.ts';
import type {ConversationEngine} from './Conversation/index.ts';
import type {AgentProfileStore, MediaAttachmentService} from './AgentProfile/index.ts';
import type {LocalSnapshotReaders, PersistenceTracker, UsageLogStore} from './Database/index.ts';
import {getSystemSecretsStatus} from './envSecrets.ts';
import {mountLilyAiAgentProfileRoutes} from './httpAgentProfileRoutes.ts';
import {mountLilyAiCodingAgentRoutes} from './httpCodingAgentRoutes.ts';
import {mountLilyAiAssistantRoutes} from './httpAssistantRoutes.ts';
import {mountLilyAiConversationRoutes} from './httpConversationRoutes.ts';
import {mountLilyAiDocsRoutes} from './httpDocsRoutes.ts';
import {mountLilyAiPersistenceRoutes} from './httpPersistenceRoutes.ts';
import {mountLilyAiProjectMemoryRoutes} from './httpProjectMemoryRoutes.ts';
import {mountLilyAiRoleRoutes} from './httpRoleRoutes.ts';
import {mountLilyAiRosterRoutes} from './httpRosterRoutes.ts';
import {getBodyObject, mountLilyAiStateRoutes} from './httpStateRoutes.ts';
import {mountLilyAiSummaryRoutes} from './httpSummaryRoutes.ts';
import {mountLilyAiGatewayKeyRoutes, type ApiKeyStore, type GatewayRuntime} from './Gateway/index.ts';
import type {McpBridge, McpSecretSyncer} from '../Mcp/index.ts';
import type {ToolRegistry} from '../Tools/index.ts';
import type {UnverifiedDocsStore} from './Docs/index.ts';
import type {RosterStore, RosterSyncService} from './Roster/index.ts';
import type {KnowledgeStore} from './Knowledge/index.ts';
import type {LearningStore} from './Learning/index.ts';
import type {MemoryStore, ProjectBlueprintStore, RollingSummaryStore} from './Memory/index.ts';
import type {ModelRouter} from './ModelRouter/index.ts';
import type {PersonalityManager} from './Personality/index.ts';
import type {RoleManager} from './Role/index.ts';
import type {TaskManager} from './Task/index.ts';
import type {TopicClassifier} from './Topic/index.ts';
import type {ChannelName, LilyAiRouter} from './types.ts';

export interface LilyAiHttpDeps {
  agent: AgentCore;
  router: LilyAiRouter;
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
  persistence?: PersistenceTracker;
  usageLogs?: UsageLogStore;
  localSnapshotReaders?: LocalSnapshotReaders;
  roster?: RosterStore;
  rosterSync?: RosterSyncService;
  summaries?: RollingSummaryStore;
  projectMemory?: ProjectBlueprintStore;
  unverifiedDocs?: UnverifiedDocsStore;
  mcp?: McpBridge;
  mcpSync?: McpSecretSyncer;
  tools?: ToolRegistry;
  apiKeys?: ApiKeyStore;
  gateway?: GatewayRuntime;
  agentProfile?: AgentProfileStore;
  mediaService?: MediaAttachmentService;
}

const VALID_CHANNELS = new Set<ChannelName>(['discord', 'telegram', 'http']);

export function createLilyAiExpressRouter(deps: LilyAiHttpDeps): Router {
  const http = Router();
  const {
    agent, router, roles, topics, memory, personality, tasks, knowledge, learning,
    behavior, modelRouter, conversation, persistence, usageLogs, localSnapshotReaders,
    roster, rosterSync, summaries, projectMemory, unverifiedDocs, mcp, mcpSync,
    tools, apiKeys, gateway, agentProfile, mediaService,
  } = deps;

  http.get('/status', (_req, res) => {
    res.json({
      ok: true,
      data: {
        activeProfileId: personality.getActiveProfileId(),
        autoSwapEnabled: personality.isAutoSwapEnabled(),
        permissionMode: roles.getPermissionMode(),
        personality: personality.getProfile(),
        routesCount: router.listRoutes().length,
        rolesCount: roles.listRoles().length,
        topicsCount: topics.listTopics().length,
        memory: memory.getStats(),
        tasks: tasks.getStats(),
        knowledge: knowledge.getStats(),
        learning: learning.getStats(),
        modelProvider: modelRouter.getActiveProviderId(),
        pendingConfirmations: behavior.listPending().length,
        conversationStatesCount: conversation?.listStates().length ?? 0,
        secrets: getSystemSecretsStatus(),
      },
    });
  });

  http.get('/env', (_req, res) => {
    res.json({ok: true, data: getSystemSecretsStatus()});
  });

  http.post('/process', async (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) {
      res.status(400).json({ok: false, error: 'Field "text" is required.'});
      return;
    }

    const channelRaw = body.channel as ChannelName | undefined;
    const channel: ChannelName =
      channelRaw && VALID_CHANNELS.has(channelRaw) ? channelRaw : 'http';
    const senderId =
      typeof body.senderId === 'string' && body.senderId.trim()
        ? body.senderId.trim()
        : 'http-user';
    const conversationId =
      typeof body.conversationId === 'string' && body.conversationId.trim()
        ? body.conversationId.trim()
        : 'http-default';

    const result = await agent.processMessage({
      id: `http-${Date.now()}`,
      channel,
      senderId,
      conversationId,
      text,
      timestamp: new Date().toISOString(),
    });
    res.json({ok: true, data: result});
  });

  mountLilyAiStateRoutes(http, {memory, personality, tasks, agentProfile});
  mountLilyAiAgentProfileRoutes(http, {agentProfile, personality, mediaService});
  mountLilyAiProjectMemoryRoutes(http, {memory, summaries, projectMemory, mcp});
  mountLilyAiAssistantRoutes(http, {agent, personality, knowledge, learning, behavior, modelRouter, persistence});
  mountLilyAiConversationRoutes(http, {conversation, learning, modelRouter, summaries});
  mountLilyAiSummaryRoutes(http, {summaries, memory, modelRouter});
  mountLilyAiPersistenceRoutes(http, {persistence, usageLogs, modelRouter, localSnapshotReaders, memory, learning});
  mountLilyAiRosterRoutes(http, {roster, rosterSync, mcpSync, tools});
  mountLilyAiDocsRoutes(http, {unverifiedDocs, knowledge, modelRouter, persistence});
  mountLilyAiGatewayKeyRoutes(http, {apiKeys: apiKeys ?? gateway?.apiKeys, resilience: gateway?.resilience, modelRouter});
  mountLilyAiCodingAgentRoutes(http, {mcp, mcpSync, modelRouter, knowledge, projectMemory, memory, persistence, usageLogs, gateway});
  mountLilyAiRoleRoutes(http, {personality, topics, roles});

  http.get('/roles', (_req, res) => {
    res.json({ok: true, data: roles.listRoles()});
  });

  http.get('/topics', (_req, res) => {
    res.json({ok: true, data: topics.listTopics()});
  });

  http.get('/routes', (_req, res) => {
    res.json({ok: true, data: router.listRoutes()});
  });

  return http;
}
