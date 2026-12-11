import {count} from 'drizzle-orm';
import type {McpAuthConfig, McpServerConfig} from '../../Mcp/types.ts';
import type {
  ConversationIntent,
  ConversationPolicy,
  ConversationStyleId,
  DialoguePhase,
  DialogueState,
  EmotionSignal,
  SpeechAct,
} from '../Conversation/types.ts';
import type {PersonalityProfile, PersonalityTone} from '../Personality/profiles.ts';
import type {RouterResilienceConfig} from '../Gateway/resilienceTypes.ts';
import type {LilyTask, LilyTaskStatus} from '../Task/taskStore.ts';
import type {ChannelName} from '../types.ts';
import type {LilyNeonDb} from './neonClient.ts';
import {loadLearningFromNeon} from './neonLearningRepo.ts';
import {
  agentEmotePool, conversationEvaluations, dialogueStates, feedbackEntries, knowledgeEntries,
  learningPreferences, mcpServers, memoryFacts, memoryTurns, memberRoster,
  personalityProfiles, platformApiKeys, projectBlueprints, projectMemoryEntries,
  systemSettings, tasks, unverifiedDocs,
} from './schema.ts';
import type {RosterSyncReport} from '../Roster/types.ts';
import {decryptJsonPayload} from './secretCipher.ts';

export interface PersistenceCounts {
  memoryTurns: number;
  memoryFacts: number;
  dialogueStates: number;
  knowledgeEntries: number;
  learningPreferences: number;
  feedbackEntries: number;
  conversationEvaluations: number;
  tasks: number;
  personalityProfiles: number;
  mcpServers: number;
  memberRoster: number;
  unverifiedDocs: number;
  platformApiKeys: number;
  projectBlueprints?: number;
  projectMemoryEntries?: number;
  agentEmotes?: number;
}

export async function queryNeonTableCounts(
  db: LilyNeonDb,
): Promise<PersistenceCounts> {
  const [
    turnsC,
    factsC,
    dialogueC,
    knowC,
    prefC,
    fbC,
    evalC,
    taskC,
    profC,
    mcpC,
    rosterC,
    unverifiedC,
    apiKeysC,
    bpC, pmC, emoteC,
  ] = await Promise.all([
    db.select({c: count()}).from(memoryTurns),
    db.select({c: count()}).from(memoryFacts),
    db.select({c: count()}).from(dialogueStates),
    db.select({c: count()}).from(knowledgeEntries),
    db.select({c: count()}).from(learningPreferences),
    db.select({c: count()}).from(feedbackEntries),
    db.select({c: count()}).from(conversationEvaluations),
    db.select({c: count()}).from(tasks),
    db.select({c: count()}).from(personalityProfiles),
    db.select({c: count()}).from(mcpServers),
    db.select({c: count()}).from(memberRoster),
    db.select({c: count()}).from(unverifiedDocs),
    db.select({c: count()}).from(platformApiKeys),
    db.select({c: count()}).from(projectBlueprints),
    db.select({c: count()}).from(projectMemoryEntries),
    db.select({c: count()}).from(agentEmotePool),
  ]);

  return {
    memoryTurns: Number(turnsC[0]?.c ?? 0),
    memoryFacts: Number(factsC[0]?.c ?? 0),
    dialogueStates: Number(dialogueC[0]?.c ?? 0),
    knowledgeEntries: Number(knowC[0]?.c ?? 0),
    learningPreferences: Number(prefC[0]?.c ?? 0),
    feedbackEntries: Number(fbC[0]?.c ?? 0),
    conversationEvaluations: Number(evalC[0]?.c ?? 0),
    tasks: Number(taskC[0]?.c ?? 0),
    personalityProfiles: Number(profC[0]?.c ?? 0),
    mcpServers: Number(mcpC[0]?.c ?? 0),
    memberRoster: Number(rosterC[0]?.c ?? 0),
    unverifiedDocs: Number(unverifiedC[0]?.c ?? 0),
    platformApiKeys: Number(apiKeysC[0]?.c ?? 0),
    projectBlueprints: Number(bpC[0]?.c ?? 0),
    projectMemoryEntries: Number(pmC[0]?.c ?? 0),
    agentEmotes: Number(emoteC[0]?.c ?? 0),
  };
}

export async function loadAllStateFromNeon(db: LilyNeonDb) {
  const [
    dialogueRows,
    learning,
    taskRows,
    profileRows,
    settingRows,
    mcpRows,
  ] = await Promise.all([
    db.select().from(dialogueStates),
    loadLearningFromNeon(db),
    db.select().from(tasks),
    db.select().from(personalityProfiles),
    db.select().from(systemSettings),
    db.select().from(mcpServers),
  ]);

  const settingsMap = new Map(settingRows.map((s) => [s.key, s.value]));

  return {
    dialogueStates: dialogueRows.map((d): DialogueState => ({
      conversationId: d.conversationId,
      activeTopic: d.activeTopic,
      topicHistory: Array.isArray(d.topicHistory) ? d.topicHistory : [],
      previousIntent: (d.previousIntent as ConversationIntent | null) ?? null,
      phase: d.phase as DialoguePhase,
      speechAct: d.speechAct as SpeechAct,
      emotion: d.emotion as EmotionSignal,
      activeStyle: d.activeStyle as ConversationStyleId,
      turnCount: d.turnCount,
      lastFollowUpQuestion: d.lastFollowUpQuestion,
      updatedAt: d.updatedAt,
    })),
    ...learning,
    tasks: taskRows.map((t): LilyTask => ({
      id: t.id,
      title: t.title,
      status: t.status as LilyTaskStatus,
      channel: t.channel as ChannelName,
      createdBy: t.createdBy,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    })),
    profiles: profileRows.map((p): PersonalityProfile => ({
      id: p.id,
      name: p.name,
      roleTitle: p.roleTitle,
      tone: p.tone as PersonalityTone,
      greeting: p.greeting,
      signOff: p.signOff,
      traits: Array.isArray(p.traits) ? p.traits : [],
      behaviorRules: Array.isArray(p.behaviorRules) ? p.behaviorRules : [],
    })),
    activeProfileId:
      typeof settingsMap.get('active_profile_id') === 'string'
        ? (settingsMap.get('active_profile_id') as string)
        : undefined,
    autoSwapEnabled:
      typeof settingsMap.get('role_auto_swap_enabled') === 'boolean'
        ? (settingsMap.get('role_auto_swap_enabled') as boolean)
        : undefined,
    rolePermissionMode:
      settingsMap.get('role_permission_mode') === 'strict'
        ? ('strict' as const)
        : settingsMap.get('role_permission_mode') === 'auto'
          ? ('auto' as const)
          : undefined,
    taskRoleMeta: settingsMap.get('task_role_meta') as
      | Record<string, {isBuiltIn?: boolean; enabled?: boolean; toolGroups?: PersonalityProfile['toolGroups']; triggerKeywords?: string[]}>
      | undefined,
    conversationPolicy: settingsMap.get('conversation_policy') as
      | ConversationPolicy
      | undefined,
    gatewayResilience: settingsMap.get('gateway_resilience_config') as
      | Partial<RouterResilienceConfig>
      | undefined,
    rosterSyncReport: settingsMap.get('roster_sync_report') as
      | RosterSyncReport
      | undefined,
    mcpServers: mcpRows.map((m): McpServerConfig => ({
      id: m.id,
      name: m.name,
      transport: m.transport as McpServerConfig['transport'],
      endpoint: m.endpoint,
      auth: decryptJsonPayload<McpAuthConfig>(m.encryptedAuth) ?? {type: 'none'},
      defaultHeaders: m.defaultHeaders ?? undefined,
      timeoutMs: m.timeoutMs ?? undefined,
    })),
  };
}
