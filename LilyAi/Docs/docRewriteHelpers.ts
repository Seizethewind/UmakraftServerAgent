import type {TurnContext} from '../Context/index.ts';

export const REWRITE_SYSTEM_PROMPT = [
  'You are a technical knowledge editor formatting documents for both human readers and AI retrieval.',
  'Rewrite raw extracted text into clean, structured Markdown (headings, bullet lists, numbered steps, tables, and clear prose).',
  'Preserve 100% of facts, rules, numbers, names, dates, constraints, and edge cases. Never summarize away details or invent information.',
  'Fix broken PDF line wraps and messy whitespace. Output only the clean Markdown with zero conversational preamble.',
].join(' ');

const STRUCTURED_LINE_RE = /^\s*(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|>\s|\||```)/;

export function formatDeterministicSection(
  title: string,
  chunk: string,
  index: number,
): string {
  const blocks = chunk.split(/\n{2,}/).map((block) => {
    const lines = block
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l) => l.trim());
    if (lines.length === 0) return '';
    if (lines.some((l) => STRUCTURED_LINE_RE.test(l))) {
      return lines.map((l) => l.trim()).join('\n');
    }
    return lines.map((l) => l.trim()).join(' ').replace(/[ \t]{2,}/g, ' ');
  });
  const cleaned = blocks.filter(Boolean).join('\n\n');
  if (index === 0 && !cleaned.startsWith('#')) {
    return `# ${title}\n\n${cleaned}`;
  }
  return cleaned;
}

export function buildRewriteContext(title: string): TurnContext {
  const now = new Date().toISOString();
  return {
    message: {
      id: `doc-rewrite-${Date.now()}`,
      channel: 'http',
      senderId: 'docs-rewriter',
      conversationId: `doc:${title}`,
      text: `Rewrite document "${title}" cleanly.`,
      timestamp: now,
    },
    role: {
      id: 'operator',
      description: 'Knowledge document editor',
      allowedCapabilities: [],
      canMutateState: false,
    },
    topic: {topic: 'general', confidence: 1, matchedKeywords: []},
    personality: {
      id: 'researcher',
      name: 'Document Editor',
      roleTitle: 'Technical Knowledge Structuring Editor',
      tone: 'technical',
      greeting: '',
      signOff: '',
      traits: ['accurate', 'structured', 'faithful'],
      behaviorRules: [REWRITE_SYSTEM_PROMPT],
    },
    recentTurns: [],
    relevantFacts: [],
    relevantKnowledge: [],
    preferences: {},
    activeTasks: [],
    builtAt: now,
  };
}
