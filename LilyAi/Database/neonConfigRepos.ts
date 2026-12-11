import {eq} from 'drizzle-orm';
import type {McpServerConfig} from '../../Mcp/types.ts';
import type {DialogueState} from '../Conversation/types.ts';
import type {PersonalityProfile} from '../Personality/profiles.ts';
import type {LilyTask} from '../Task/taskStore.ts';
import type {LilyNeonDb} from './neonClient.ts';
import {
  dialogueStates,
  mcpServers,
  personalityProfiles,
  systemSettings,
  tasks,
} from './schema.ts';
import {encryptJsonPayload} from './secretCipher.ts';

export async function upsertDialogueStateToNeon(
  db: LilyNeonDb,
  state: DialogueState,
): Promise<void> {
  await db
    .insert(dialogueStates)
    .values({
      conversationId: state.conversationId,
      activeTopic: state.activeTopic,
      topicHistory: state.topicHistory,
      previousIntent: state.previousIntent,
      phase: state.phase,
      speechAct: state.speechAct,
      emotion: state.emotion,
      activeStyle: state.activeStyle,
      turnCount: state.turnCount,
      lastFollowUpQuestion: state.lastFollowUpQuestion,
      updatedAt: state.updatedAt,
    })
    .onConflictDoUpdate({
      target: dialogueStates.conversationId,
      set: {
        activeTopic: state.activeTopic,
        topicHistory: state.topicHistory,
        previousIntent: state.previousIntent,
        phase: state.phase,
        speechAct: state.speechAct,
        emotion: state.emotion,
        activeStyle: state.activeStyle,
        turnCount: state.turnCount,
        lastFollowUpQuestion: state.lastFollowUpQuestion,
        updatedAt: state.updatedAt,
      },
    });
}

export async function deleteDialogueStateFromNeon(
  db: LilyNeonDb,
  conversationId: string,
): Promise<void> {
  await db
    .delete(dialogueStates)
    .where(eq(dialogueStates.conversationId, conversationId));
}

export async function upsertTaskToNeon(
  db: LilyNeonDb,
  task: LilyTask,
): Promise<void> {
  await db
    .insert(tasks)
    .values(task)
    .onConflictDoUpdate({
      target: tasks.id,
      set: {
        title: task.title,
        status: task.status,
        updatedAt: task.updatedAt,
      },
    });
}

export async function deleteTaskFromNeon(
  db: LilyNeonDb,
  taskId: string,
): Promise<void> {
  await db.delete(tasks).where(eq(tasks.id, taskId));
}

export async function upsertPersonalityProfileToNeon(
  db: LilyNeonDb,
  profile: PersonalityProfile,
): Promise<void> {
  const updatedAt = new Date().toISOString();
  await db
    .insert(personalityProfiles)
    .values({
      id: profile.id,
      name: profile.name,
      roleTitle: profile.roleTitle,
      tone: profile.tone,
      greeting: profile.greeting,
      signOff: profile.signOff,
      traits: profile.traits,
      behaviorRules: profile.behaviorRules,
      updatedAt,
    })
    .onConflictDoUpdate({
      target: personalityProfiles.id,
      set: {
        name: profile.name,
        roleTitle: profile.roleTitle,
        tone: profile.tone,
        greeting: profile.greeting,
        signOff: profile.signOff,
        traits: profile.traits,
        behaviorRules: profile.behaviorRules,
        updatedAt,
      },
    });
}

export async function deletePersonalityProfileFromNeon(
  db: LilyNeonDb,
  profileId: string,
): Promise<void> {
  await db.delete(personalityProfiles).where(eq(personalityProfiles.id, profileId));
}

export async function upsertSystemSettingToNeon(
  db: LilyNeonDb,
  key: string,
  value: unknown,
): Promise<void> {
  const updatedAt = new Date().toISOString();
  await db
    .insert(systemSettings)
    .values({key, value, updatedAt})
    .onConflictDoUpdate({
      target: systemSettings.key,
      set: {value, updatedAt},
    });
}

export async function upsertMcpServerToNeon(
  db: LilyNeonDb,
  server: McpServerConfig,
): Promise<void> {
  const encryptedAuth = encryptJsonPayload(server.auth ?? {type: 'none'});
  const updatedAt = new Date().toISOString();
  await db
    .insert(mcpServers)
    .values({
      id: server.id,
      name: server.name,
      transport: server.transport,
      endpoint: server.endpoint,
      encryptedAuth,
      defaultHeaders: server.defaultHeaders ?? null,
      timeoutMs: server.timeoutMs ?? null,
      updatedAt,
    })
    .onConflictDoUpdate({
      target: mcpServers.id,
      set: {
        name: server.name,
        transport: server.transport,
        endpoint: server.endpoint,
        encryptedAuth,
        defaultHeaders: server.defaultHeaders ?? null,
        timeoutMs: server.timeoutMs ?? null,
        updatedAt,
      },
    });
}

export async function deleteMcpServerFromNeon(
  db: LilyNeonDb,
  serverId: string,
): Promise<void> {
  await db.delete(mcpServers).where(eq(mcpServers.id, serverId));
}
