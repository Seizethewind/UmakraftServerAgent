import type {KnowledgeStore} from '../Knowledge/knowledgeStore.ts';
import type {LlmChatMessage} from '../ModelRouter/toolTypes.ts';
import type {GatewayRawToolCall} from './openAiTypes.ts';

const PATCH_CONFLICT_RE =
  /hunk #\d+ failed|patch does not apply|merge conflict|content mismatch|old_?string not found|line \d+ out of range|stale line/i;
const TEST_BUILD_ERROR_RE =
  /error TS\d+|SyntaxError|ReferenceError|TypeError:|AssertionError|Assertion failed|FAIL\s+|Test Files?\s+\d+\s+failed|eslint|command failed|exit code [1-9]/i;

export function tryRepairJsonArgs(raw: string): {
  ok: boolean;
  args: Record<string, unknown>;
  json: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) return {ok: true, args: {}, json: '{}'};
  const tryParse = (candidate: string) => {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const obj = parsed as Record<string, unknown>;
        return {ok: true, args: obj, json: JSON.stringify(obj)};
      }
    } catch {
      return null;
    }
    return null;
  };

  const direct = tryParse(trimmed);
  if (direct) return direct;

  let candidate = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .replace(/,\s*([}\]])/g, '$1');
  const start = candidate.indexOf('{');
  if (start > 0) candidate = candidate.slice(start);

  const repairedBasic = tryParse(candidate);
  if (repairedBasic) return repairedBasic;

  const opens = (candidate.match(/\{/g) ?? []).length;
  const closes = (candidate.match(/\}/g) ?? []).length;
  if (opens > closes) {
    const closed = `${candidate}${'}'.repeat(opens - closes)}`;
    const repairedClosed = tryParse(closed);
    if (repairedClosed) return repairedClosed;
  }

  return {ok: false, args: {}, json: trimmed};
}

export function classifyToolOutputsForSelfHeal(
  messages: LlmChatMessage[],
  knowledge: KnowledgeStore,
): {promptHint: string; detectedNote?: string} {
  const recentTools = messages.filter((m) => m.role === 'tool').slice(-4);
  if (recentTools.length === 0) return {promptHint: ''};

  const combined = recentTools.map((m) => m.content).join('\n');
  const hasPatchConflict = PATCH_CONFLICT_RE.test(combined);
  const hasTestOrBuildFail = TEST_BUILD_ERROR_RE.test(combined);
  if (!hasPatchConflict && !hasTestOrBuildFail) return {promptHint: ''};

  const sections: string[] = [];
  if (hasPatchConflict) {
    sections.push(
      '[SELF-HEAL PATCH RULE] A file patch or line-range edit failed due to stale line numbers or mismatch. ' +
        'You MUST call a file-read tool to inspect the latest file contents before retrying any edit.',
    );
  }
  if (hasTestOrBuildFail) {
    const firstErrLine =
      combined
        .split('\n')
        .find((line) => TEST_BUILD_ERROR_RE.test(line))
        ?.trim()
        .slice(0, 160) ?? 'Build/test failure';
    const cleanTokens = firstErrLine.replace(/[:(),.;]+/g, ' ');
    const kbQuery = `${cleanTokens} ${/\bTS\d+/i.test(firstErrLine) ? 'typescript ' : ''}test lint build`;
    const kbMatches = knowledge.searchDocuments(kbQuery, 3);
    const kbBlock = kbMatches.length
      ? `\nMatching verified rules:\n${kbMatches
          .map((d) => `- ${d.title}: ${d.content.slice(0, 280)}`)
          .join('\n')}`
      : '';
    sections.push(
      `[SELF-HEAL VERIFICATION LOOP] Build, lint, or test errors detected (${firstErrLine}). ` +
        'Follow strictly: 1) Inspect the exact failing lines, 2) Patch root cause cleanly, ' +
        `3) Re-run the verification test/check tool.${kbBlock}`,
    );
  }

  return {
    promptHint: sections.join('\n\n'),
    detectedNote: hasPatchConflict
      ? 'Patch conflict triggered fresh-read guard'
      : 'Test/build error triggered self-heal verification loop',
  };
}

export class GatewayTurnGuard {
  private readonly executedByCallId = new Map<string, string>();
  private readonly signatureCounts = new Map<string, number>();
  private schemaRepairCount = 0;

  getCachedToolResult(callId: string): string | undefined {
    return this.executedByCallId.get(callId);
  }

  cacheToolResult(callId: string, result: string): void {
    this.executedByCallId.set(callId, result);
  }

  isDuplicateLoop(calls: GatewayRawToolCall[]): string | null {
    for (const tc of calls) {
      const sig = `${tc.name}:${tc.argumentsJson}`;
      const next = (this.signatureCounts.get(sig) ?? 0) + 1;
      this.signatureCounts.set(sig, next);
      if (next >= 3) {
        return `Stopped duplicate tool loop on "${tc.name}" repeated ${next} times without state change.`;
      }
    }
    return null;
  }

  findInvalidToolFeedback(
    calls: GatewayRawToolCall[],
    allowedNames: Set<string>,
  ): {repairMessages: LlmChatMessage[]; fatalReason?: string} | null {
    const validList = Array.from(allowedNames).slice(0, 25).join(', ');
    const invalid = calls.filter(
      (tc) => tc.argsValid === false || (allowedNames.size > 0 && !allowedNames.has(tc.name)),
    );
    if (invalid.length === 0) return null;

    if (this.schemaRepairCount >= 1) {
      return {
        repairMessages: [],
        fatalReason: `Model emitted invalid or unknown tool call (${invalid[0].name}) after schema self-correction.`,
      };
    }
    this.schemaRepairCount += 1;

    return {
      repairMessages: invalid.map((tc) => ({
        role: 'tool',
        toolCallId: tc.id,
        name: tc.name || 'unknown_tool',
        content:
          tc.argsValid === false
            ? `ERROR: Malformed JSON arguments for tool "${tc.name}". Re-emit valid JSON strictly matching the tool schema.`
            : `ERROR: Unknown tool "${tc.name}". Use only declared tools: ${validList || 'none'}.`,
      })),
    };
  }
}
