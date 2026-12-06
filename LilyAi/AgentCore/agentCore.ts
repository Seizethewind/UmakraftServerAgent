import {buildTurnContext} from '../Context/index.ts';
import type {MemoryStore} from '../Memory/index.ts';
import type {PersonalityManager} from '../Personality/index.ts';
import {
  buildFallbackPrompt,
  buildGreetingPrompt,
  buildHelpPrompt,
  buildSystemPromptSnapshot,
} from '../Prompts/index.ts';
import {composeResponse} from '../Response/index.ts';
import type {RoleId, RoleManager} from '../Role/index.ts';
import type {ExtendedLilyAiRouter} from '../Router/index.ts';
import type {TaskManager} from '../Task/index.ts';
import type {TopicClassifier, TopicId} from '../Topic/index.ts';
import type {NormalizedMessage, RouteResponse} from '../types.ts';

export interface AgentCoreDeps {
  router: ExtendedLilyAiRouter;
  roles: RoleManager;
  topics: TopicClassifier;
  memory: MemoryStore;
  personality: PersonalityManager;
  tasks: TaskManager;
}

export interface AgentTrace {
  role: RoleId;
  topic: TopicId;
  confidence: number;
  routeMatched?: string;
  promptSnapshot: string;
  memoryRecorded: boolean;
}

export interface AgentProcessResult {
  response: RouteResponse;
  trace: AgentTrace;
}

export interface AgentCore {
  processMessage: (message: NormalizedMessage) => Promise<AgentProcessResult>;
}

export function createAgentCore(deps: AgentCoreDeps): AgentCore {
  const {router, roles, topics, memory, personality, tasks} = deps;

  async function processMessage(
    message: NormalizedMessage,
  ): Promise<AgentProcessResult> {
    const role = roles.resolveRole(message);
    const topicMatch = topics.classify(message);
    const ctx = buildTurnContext({
      message,
      role,
      topic: topicMatch,
      personality: personality.getProfile(),
      recentTurns: memory.getRecentTurns(message.conversationId, 6),
      relevantFacts: memory.recallFacts(message.text),
      activeTasks: tasks.listTasks('in_progress').concat(tasks.listTasks('queued')),
    });

    const trimmed = message.text.trim();
    const lower = trimmed.toLowerCase();
    let routeMatched: string | undefined;
    let response: RouteResponse;

    const matchedRule = router.matchRule(message);
    if (matchedRule) {
      routeMatched = matchedRule.id;
      if (!roles.canInvoke(role, matchedRule.targetKind)) {
        response = composeResponse(ctx, {
          ok: false,
          body: `Role "${role.id}" is not permitted to invoke "${matchedRule.targetKind}".`,
          error: 'ROLE_FORBIDDEN',
        });
      } else {
        const routed = await router.dispatch(message);
        response = composeResponse(ctx, {
          ok: routed.ok,
          body: routed.replyText,
          payload: routed.payload,
          error: routed.error,
        });
      }
    } else if (/^(hi|hello|hey)\b/.test(lower)) {
      response = composeResponse(ctx, {ok: true, body: buildGreetingPrompt(ctx)});
    } else if (lower === 'help' || lower === '/help') {
      response = composeResponse(ctx, {ok: true, body: buildHelpPrompt(ctx)});
    } else if (lower.startsWith('remember ') && trimmed.includes('=')) {
      if (!role.canMutateState) {
        response = composeResponse(ctx, {
          ok: false,
          body: `Role "${role.id}" cannot modify memory.`,
          error: 'ROLE_FORBIDDEN',
        });
      } else {
        const eqIdx = trimmed.indexOf('=');
        const key = trimmed.slice('remember '.length, eqIdx).trim();
        const val = trimmed.slice(eqIdx + 1).trim();
        const saved = memory.rememberFact(key, val);
        response = composeResponse(ctx, {
          ok: true,
          body: `Remembered "${saved.key}" = "${saved.value}".`,
          payload: saved,
        });
      }
    } else if (lower.startsWith('recall')) {
      const query = trimmed.slice('recall'.length).trim();
      const found = memory.recallFacts(query);
      const body =
        found.length > 0
          ? found.map((f) => `${f.key}: ${f.value}`).join('\n')
          : 'No matching facts in memory.';
      response = composeResponse(ctx, {ok: true, body, payload: found});
    } else if (lower.startsWith('task add ')) {
      if (!role.canMutateState) {
        response = composeResponse(ctx, {
          ok: false,
          body: `Role "${role.id}" cannot create tasks.`,
          error: 'ROLE_FORBIDDEN',
        });
      } else {
        const title = trimmed.slice('task add '.length).trim();
        const task = tasks.createTask({
          title,
          channel: message.channel,
          createdBy: message.senderId,
        });
        response = composeResponse(ctx, {
          ok: true,
          body: `Task created: ${task.id} (${task.title}).`,
          payload: task,
        });
      }
    } else if (lower === 'tasks' || lower === '/tasks') {
      const all = tasks.listTasks();
      const body =
        all.length > 0
          ? all.map((t) => `${t.id} [${t.status}] ${t.title}`).join('\n')
          : 'No tasks recorded.';
      response = composeResponse(ctx, {ok: true, body, payload: all});
    } else {
      response = composeResponse(ctx, {
        ok: true,
        body: buildFallbackPrompt(ctx),
      });
    }

    memory.recordTurn({
      channel: message.channel,
      conversationId: message.conversationId,
      senderId: message.senderId,
      userText: message.text,
      replyText: response.replyText,
      topic: topicMatch.topic,
      timestamp: message.timestamp,
    });

    return {
      response,
      trace: {
        role: role.id,
        topic: topicMatch.topic,
        confidence: topicMatch.confidence,
        routeMatched,
        promptSnapshot: buildSystemPromptSnapshot(ctx),
        memoryRecorded: true,
      },
    };
  }

  return {processMessage};
}
