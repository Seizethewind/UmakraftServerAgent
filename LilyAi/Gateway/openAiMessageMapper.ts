import type {LlmChatMessage, LlmToolCall} from '../ModelRouter/toolTypes.ts';
import {flattenOpenAiContent} from './knowledgeContext.ts';
import type {OpenAiIncomingMessage} from './openAiTypes.ts';

function parseToolArgsJson(raw?: string): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function normalizeIncomingConversation(incoming: OpenAiIncomingMessage[]): {
  callerSystemPrompt: string;
  history: LlmChatMessage[];
} {
  const systemParts: string[] = [];
  const history: LlmChatMessage[] = [];
  const toolNameByCallId = new Map<string, string>();

  for (const msg of incoming) {
    if (!msg || typeof msg.role !== 'string') continue;
    if (msg.role === 'system' || msg.role === 'developer') {
      const text = flattenOpenAiContent(msg.content).trim();
      if (text) systemParts.push(text);
      continue;
    }
    if (msg.role === 'assistant') {
      const toolCalls: LlmToolCall[] = (msg.tool_calls ?? [])
        .filter((tc) => Boolean(tc?.function?.name?.trim()))
        .map((tc, i) => {
          const id = tc.id?.trim() || `call_${i + 1}`;
          const name = tc.function!.name!.trim();
          toolNameByCallId.set(id, name);
          return {id, name, arguments: parseToolArgsJson(tc.function?.arguments)};
        });
      history.push({
        role: 'assistant',
        content: flattenOpenAiContent(msg.content),
        ...(toolCalls.length > 0 ? {toolCalls} : {}),
      });
      continue;
    }
    if (msg.role === 'tool') {
      const toolCallId = msg.tool_call_id?.trim() || `call_${history.length + 1}`;
      const name = msg.name?.trim() || toolNameByCallId.get(toolCallId) || 'tool';
      history.push({role: 'tool', toolCallId, name, content: flattenOpenAiContent(msg.content)});
      continue;
    }
    history.push({role: 'user', content: flattenOpenAiContent(msg.content)});
  }

  return {callerSystemPrompt: systemParts.join('\n\n'), history};
}
