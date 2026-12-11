import type {IntentAnalysis} from '../Conversation/types.ts';
import type {TopicMatch} from '../Topic/index.ts';
import type {PersonalityProfile, ToolFocusGroup} from './profiles.ts';

export interface TaskRoleResolution {
  profile: PersonalityProfile;
  autoSwapped: boolean;
  reason: string;
  matchedSignals: string[];
  score: number;
}

export interface ResolveTaskRoleInput {
  messageText: string;
  topic?: TopicMatch;
  intent?: IntentAnalysis;
  profiles: PersonalityProfile[];
  defaultProfileId: string;
  autoSwapEnabled: boolean;
}

const CASUAL_CHAT_REGEX =
  /^(hi|hey|hello|yo|hiya|good morning|good evening|morning|evening|sup|how are you|hru|thanks|thank you|thx|ty|bye|goodbye|see ya|good night|gn|cool|nice|ok|okay|sounds good|got it|lol|haha)[!.?\s]*$/i;

const PROJECT_READ_TOOL_NAMES = new Set(['project_blueprint_read', 'project_memory_recall', 'coding_history_read']);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesKeyword(lowerText: string, keyword: string): boolean {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return false;
  if (/^[a-z0-9_ .-]+$/i.test(kw)) {
    const pattern = new RegExp(`(?:^|\\W)${escapeRegExp(kw)}(?:$|\\W)`, 'i');
    return pattern.test(lowerText);
  }
  return lowerText.includes(kw);
}

export function resolveTaskRoleForTurn(input: ResolveTaskRoleInput): TaskRoleResolution {
  const {messageText, topic, intent, profiles, defaultProfileId, autoSwapEnabled} = input;
  const defaultProfile = profiles.find((p) => p.id === defaultProfileId) ?? profiles.find((p) => p.id === 'lily') ?? profiles[0];
  const companion = profiles.find((p) => p.id === 'lily') ?? defaultProfile;

  if (!autoSwapEnabled) {
    return {
      profile: defaultProfile,
      autoSwapped: false,
      reason: `Pinned role (${defaultProfile.name})`,
      matchedSignals: [],
      score: 0,
    };
  }

  const trimmed = messageText.trim();
  const lower = trimmed.toLowerCase();
  const isExplicitCasual = CASUAL_CHAT_REGEX.test(trimmed);

  if (isExplicitCasual || (!trimmed && defaultProfileId !== 'lily')) {
    return {
      profile: companion,
      autoSwapped: companion.id !== defaultProfileId,
      reason: companion.id !== defaultProfileId ? 'Auto-reverted to Companion for casual chat' : 'Companion default',
      matchedSignals: ['casual'],
      score: 0,
    };
  }

  let best: {profile: PersonalityProfile; score: number; signals: string[]} | null = null;
  for (const profile of profiles) {
    if (profile.id === 'lily' || profile.enabled === false) continue;
    let score = 0;
    const signals: string[] = [];

    for (const kw of profile.triggerKeywords ?? []) {
      if (matchesKeyword(lower, kw)) {
        score += 3;
        signals.push(kw);
      }
    }

    if (profile.id === 'coder' && /\b(src\/|\.tsx?|\.json|stack\s*trace|typeerror|refactor|endpoint|blueprint|architecture|schema)\b/i.test(lower)) {
      score += 2;
      signals.push('topic:engineering');
    }
    if (profile.id === 'researcher' && (topic?.topic === 'tools' || /\b(https?:\/\/|compare|citation|fact check|documentation)\b/i.test(lower))) {
      score += 2;
      signals.push('topic:research');
    }
    if (profile.id === 'operator' && (topic?.topic === 'mcp' || topic?.topic === 'tasks' || topic?.topic === 'discord' || topic?.topic === 'telegram')) {
      score += 2;
      signals.push(`topic:${topic.topic}`);
    }

    if (score > 0 && !profile.isBuiltIn) score += 0.5;
    if (!best || score > best.score) {
      best = {profile, score, signals};
    }
  }

  if (best && best.score >= 3) {
    const swapped = best.profile.id !== defaultProfileId;
    const signalPreview = best.signals.slice(0, 3).join(', ');
    return {
      profile: best.profile,
      autoSwapped: swapped,
      reason: swapped ? `Swapped to ${best.profile.name} (${signalPreview})` : `Active ${best.profile.name} (${signalPreview})`,
      matchedSignals: best.signals,
      score: best.score,
    };
  }

  if (intent?.speechAct === 'opening' || intent?.speechAct === 'closing') {
    return {
      profile: companion,
      autoSwapped: companion.id !== defaultProfileId,
      reason: companion.id !== defaultProfileId ? 'Auto-reverted to Companion for casual greeting' : 'Companion default',
      matchedSignals: [intent.speechAct],
      score: 0,
    };
  }

  return {
    profile: companion,
    autoSwapped: companion.id !== defaultProfileId,
    reason: companion.id !== defaultProfileId ? 'Auto-reverted to Companion' : 'Companion default',
    matchedSignals: [],
    score: 0,
  };
}

export function classifyToolGroup(toolName: string, source?: string): ToolFocusGroup {
  if (PROJECT_READ_TOOL_NAMES.has(toolName)) return 'project_read';
  if (/^uma_/i.test(toolName)) return 'ops';
  if (source === 'mcp' || /^(mcp_|code_|repo_|git_|file_|patch_|search_code|read_file|write_file|apply_patch)/i.test(toolName)) {
    return 'coding_mcp';
  }
  if (/^(web[._]|search|fetch|research)/i.test(toolName)) return 'web';
  if (/^(knowledge_|docs_)/i.test(toolName)) return 'knowledge';
  if (/^(memory_|learning_)/i.test(toolName)) return 'memory';
  if (/^tasks?_/i.test(toolName)) return 'tasks';
  if (/^roster_/i.test(toolName)) return 'roster';
  return 'ops';
}

export function filterAndOrderToolsByGroups<T extends {name: string; source?: string}>(
  tools: T[],
  focusGroups?: ToolFocusGroup[],
): T[] {
  if (!focusGroups || focusGroups.length === 0) return tools;
  return tools
    .map((tool, index) => {
      const idx = focusGroups.indexOf(classifyToolGroup(tool.name, tool.source));
      return {
        tool,
        index,
        priority: idx === -1 ? focusGroups.length : idx,
      };
    })
    .sort((a, b) => (a.priority !== b.priority ? a.priority - b.priority : a.index - b.index))
    .map((entry) => entry.tool);
}
