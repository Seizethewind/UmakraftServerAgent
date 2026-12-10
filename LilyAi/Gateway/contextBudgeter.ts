import type {LlmChatMessage} from '../ModelRouter/toolTypes.ts';
import type {OpenAiChatRequest} from './openAiTypes.ts';
import type {CodingTaskSessionStore} from './resilienceTypes.ts';

const DEFAULT_MAX_CONTEXT_CHARS = 80_000;
const KEEP_RECENT_MESSAGES = 6;
const MAX_PRUNED_SNIPPET = 280;
const FILE_PATH_RE = /(?:^|[\s`"'])([A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)+\.[A-Za-z0-9]{1,8})/g;

function extractMentionedPaths(messages: LlmChatMessage[]): string[] {
  const found = new Set<string>();
  for (const m of messages.slice(-6)) {
    const matches = m.content.matchAll(FILE_PATH_RE);
    for (const match of matches) {
      if (match[1]) found.add(match[1]);
      if (found.size >= 12) return Array.from(found);
    }
  }
  return Array.from(found);
}

function extractRepoMapHint(systemPrompt: string, messages: LlmChatMessage[]): string | undefined {
  for (const text of [systemPrompt, ...messages.slice(0, 3).map((m) => m.content)]) {
    const marker = text.match(/\[REPO_MAP\]([\s\S]{10,4000}?)\[\/REPO_MAP\]/i);
    if (marker?.[1]) return marker[1].trim();
  }
  return undefined;
}

export function resolveTaskSessionId(
  headerTaskId: string | undefined,
  request: OpenAiChatRequest,
): string | undefined {
  const fromHeader = headerTaskId?.trim();
  if (fromHeader) return fromHeader.slice(0, 128);
  const fromUser = typeof request.user === 'string' ? request.user.trim() : '';
  return fromUser ? fromUser.slice(0, 128) : undefined;
}

export function syncTaskSessionAndContext(params: {
  taskSessions?: CodingTaskSessionStore;
  keyId: string;
  taskId?: string;
  systemPrompt: string;
  messages: LlmChatMessage[];
  detectedNote?: string;
}): string {
  const {taskSessions, keyId, taskId, systemPrompt, messages, detectedNote} = params;
  if (!taskSessions || !taskId) return systemPrompt;

  const repoMapHint = extractRepoMapHint(systemPrompt, messages);
  const touchedFiles = extractMentionedPaths(messages);
  const session = taskSessions.upsert({
    keyId,
    taskId,
    repoMap: repoMapHint,
    addFiles: touchedFiles,
    addNote: detectedNote,
  });

  const parts: string[] = [];
  if (session.repoMap && !systemPrompt.includes('[REPO_MAP]')) {
    parts.push(`Repo map:\n${session.repoMap}`);
  }
  if (session.modifiedFiles.length > 0) {
    parts.push(`Tracked files: ${session.modifiedFiles.join(', ')}`);
  }
  if (session.notes.length > 0) {
    parts.push(`Recent task notes: ${session.notes.slice(-3).join(' | ')}`);
  }
  if (parts.length === 0) return systemPrompt;
  const block = `[CODING_TASK_SESSION: ${session.taskId}]\n${parts.join('\n')}`;
  return systemPrompt ? `${systemPrompt}\n\n${block}` : block;
}

export function applyContextBudget(
  systemPrompt: string,
  messages: LlmChatMessage[],
  maxContextChars = DEFAULT_MAX_CONTEXT_CHARS,
): {messages: LlmChatMessage[]; prunedCount: number} {
  const totalChars =
    systemPrompt.length + messages.reduce((sum, m) => sum + (m.content?.length ?? 0), 0);
  if (totalChars <= maxContextChars || messages.length <= KEEP_RECENT_MESSAGES) {
    return {messages, prunedCount: 0};
  }

  let runningChars = totalChars;
  let prunedCount = 0;
  const cutoff = Math.max(1, messages.length - KEEP_RECENT_MESSAGES);
  const next = messages.map((msg, idx) => {
    if (idx >= cutoff || runningChars <= maxContextChars) return msg;
    if (msg.role === 'tool' && msg.content.length > MAX_PRUNED_SNIPPET + 120) {
      const compact =
        `[Pruned older tool output (${msg.content.length} chars) from "${msg.name}" to fit context budget]\n` +
        `${msg.content.slice(0, MAX_PRUNED_SNIPPET).trim()}...`;
      runningChars -= msg.content.length - compact.length;
      prunedCount += 1;
      return {...msg, content: compact};
    }
    if (msg.role === 'user' && idx > 0 && msg.content.length > 4_000) {
      const compact = `${msg.content.slice(0, 2_000).trim()}\n...[truncated earlier file dump (${msg.content.length} chars) to preserve recent workspace state]`;
      runningChars -= msg.content.length - compact.length;
      prunedCount += 1;
      return {...msg, content: compact};
    }
    return msg;
  });

  return {messages: next, prunedCount};
}
