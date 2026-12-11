import type {McpSecretSyncer} from '../../Mcp/index.ts';
import type {ToolRegistry} from '../../Tools/index.ts';
import type {TurnContext} from '../Context/index.ts';
import type {KnowledgeStore} from '../Knowledge/index.ts';
import type {LearningStore} from '../Learning/index.ts';
import type {MemoryStore} from '../Memory/index.ts';
import type {PersonalityManager} from '../Personality/index.ts';
import {buildHelpPrompt} from '../Prompts/index.ts';
import {composeResponse} from '../Response/index.ts';
import {
  handleRosterAgentCommand,
  type RosterStore,
  type RosterSyncService,
} from '../Roster/index.ts';
import type {TaskManager} from '../Task/index.ts';
import type {RouteResponse} from '../types.ts';

export interface BuiltInCommandDeps {
  memory: MemoryStore;
  personality: PersonalityManager;
  tasks: TaskManager;
  knowledge: KnowledgeStore;
  learning: LearningStore;
  roster?: RosterStore;
  rosterSync?: RosterSyncService;
  mcpSync?: McpSecretSyncer;
  tools?: ToolRegistry;
}

function requireMutation(ctx: TurnContext, action: string): RouteResponse | null {
  if (!ctx.role.canMutateState) {
    return composeResponse(ctx, {
      ok: false,
      body: `Role "${ctx.role.id}" cannot ${action}.`,
      error: 'ROLE_FORBIDDEN',
    });
  }
  return null;
}

export async function handleBuiltInAgentCommand(
  ctx: TurnContext,
  deps: BuiltInCommandDeps,
): Promise<RouteResponse | null> {
  const rosterReply = await handleRosterAgentCommand(ctx, deps);
  if (rosterReply) return rosterReply;
  const trimmed = ctx.message.text.trim();
  const lower = trimmed.toLowerCase();

  if (lower === 'help' || lower === '/help') {
    return composeResponse(ctx, {ok: true, body: buildHelpPrompt(ctx)});
  }
  if (lower === '/profiles' || lower === 'profiles') {
    const list = deps.personality.listProfiles();
    const active = deps.personality.getActiveProfileId();
    const body = list
      .map((p) => `${p.id === active ? '*' : '-'} ${p.id} (${p.name}): ${p.roleTitle}`)
      .join('\n');
    return composeResponse(ctx, {ok: true, body, payload: list});
  }
  if (lower.startsWith('/profile ') || lower.startsWith('profile ')) {
    const denied = requireMutation(ctx, 'switch personality profile');
    if (denied) return denied;
    const id = trimmed.replace(/^\/?profile\s+/i, '').trim().toLowerCase();
    if (id === 'auto') {
      deps.personality.setAutoSwapEnabled(true);
      const base = deps.personality.switchProfile('lily');
      return composeResponse(ctx, {
        ok: true,
        body: 'Task-based auto-role swapping enabled (Companion default).',
        payload: {autoSwapEnabled: true, profile: base},
      });
    }
    const switched = deps.personality.switchProfile(id);
    if (!switched) {
      const available = deps.personality.listProfiles().map((p) => p.id).join(', ');
      return composeResponse(ctx, {
        ok: false,
        body: `Unknown profile "${id}". Available: auto, ${available}.`,
        error: 'UNKNOWN_PROFILE',
      });
    }
    deps.personality.setAutoSwapEnabled(false);
    return composeResponse(ctx, {
      ok: true,
      body: `Pinned profile "${switched.id}" (${switched.name} — ${switched.roleTitle}). Use "/profile auto" to resume auto-swap.`,
      payload: switched,
    });
  }
  if (lower.startsWith('/note add ') || lower.startsWith('note add ')) {
    const denied = requireMutation(ctx, 'add knowledge documents');
    if (denied) return denied;
    const bodyText = trimmed.replace(/^\/?note add\s+/i, '');
    const [rawTitle, ...rest] = bodyText.split('|');
    const title = rawTitle?.trim() ?? '';
    const content = rest.join('|').trim();
    if (!title || !content) {
      return composeResponse(ctx, {
        ok: false,
        body: 'Format: /note add <title> | <content>',
        error: 'INVALID_NOTE',
      });
    }
    const doc = deps.knowledge.addDocument({title, content, source: ctx.message.channel});
    return composeResponse(ctx, {
      ok: true,
      body: `Saved knowledge note ${doc.id}: "${doc.title}".`,
      payload: doc,
    });
  }
  if (lower.startsWith('/note search ') || lower.startsWith('note search ')) {
    const q = trimmed.replace(/^\/?note search\s+/i, '').trim();
    const hits = deps.knowledge.searchDocuments(q, 5);
    const body = hits.length > 0
      ? hits.map((d) => `${d.id}: ${d.title} — ${d.content.slice(0, 120)}`).join('\n')
      : 'No matching knowledge notes.';
    return composeResponse(ctx, {ok: true, body, payload: hits});
  }
  if (lower.startsWith('/prefer ') && trimmed.includes('=')) {
    const denied = requireMutation(ctx, 'update preferences');
    if (denied) return denied;
    const raw = trimmed.slice('/prefer '.length);
    const eq = raw.indexOf('=');
    const saved = deps.learning.setPreference(raw.slice(0, eq), raw.slice(eq + 1));
    return composeResponse(ctx, {
      ok: true,
      body: `Saved preference "${saved.key}" = "${saved.value}".`,
      payload: saved,
    });
  }
  if (lower.startsWith('/feedback ')) {
    const rest = trimmed.slice('/feedback '.length).trim();
    const [word, ...notes] = rest.split(/\s+/);
    const signal = /^(bad|down|-|negative)$/i.test(word ?? '') ? 'negative' : 'positive';
    const entry = deps.learning.recordFeedback({
      signal,
      note: notes.join(' '),
      profileId: ctx.personality.id,
      topic: ctx.topic.topic,
      senderId: ctx.message.senderId,
    });
    return composeResponse(ctx, {
      ok: true,
      body: `Recorded ${entry.signal} feedback (${entry.id}).`,
      payload: entry,
    });
  }
  if (lower.startsWith('remember ') && trimmed.includes('=')) {
    const denied = requireMutation(ctx, 'modify memory');
    if (denied) return denied;
    const eqIdx = trimmed.indexOf('=');
    const cat = ctx.message.channel === 'telegram' ? 'telegram' : ctx.message.channel === 'discord' ? 'discord' : 'webchat';
    const saved = deps.memory.rememberFact(
      trimmed.slice('remember '.length, eqIdx),
      trimmed.slice(eqIdx + 1),
      {category: cat, senderId: ctx.message.senderId},
    );
    return composeResponse(ctx, {
      ok: true,
      body: `Remembered "${saved.key}" = "${saved.value}".`,
      payload: saved,
    });
  }
  if (lower.startsWith('recall')) {
    const allowOp = ctx.role.id === 'owner' || ctx.role.id === 'operator';
    const found = deps.memory.recallFacts(trimmed.slice('recall'.length).trim(), {
      senderId: allowOp ? undefined : ctx.message.senderId,
      allowOperator: allowOp,
    });
    const body = found.length > 0
      ? found.map((f) => `${f.key}: ${f.value}`).join('\n')
      : 'No matching facts in memory.';
    return composeResponse(ctx, {ok: true, body, payload: found});
  }
  if (lower.startsWith('task add ')) {
    const denied = requireMutation(ctx, 'create tasks');
    if (denied) return denied;
    const task = deps.tasks.createTask({
      title: trimmed.slice('task add '.length).trim(),
      channel: ctx.message.channel,
      createdBy: ctx.message.senderId,
    });
    return composeResponse(ctx, {
      ok: true,
      body: `Task created: ${task.id} (${task.title}).`,
      payload: task,
    });
  }
  if (lower === 'tasks' || lower === '/tasks') {
    const all = deps.tasks.listTasks();
    const body = all.length > 0
      ? all.map((t) => `${t.id} [${t.status}] ${t.title}`).join('\n')
      : 'No tasks recorded.';
    return composeResponse(ctx, {ok: true, body, payload: all});
  }
  return null;
}
