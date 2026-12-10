import {searchKnowledgeHybrid, type PersistenceTracker} from '../Database/index.ts';
import type {KnowledgeEntry, KnowledgeStore} from '../Knowledge/knowledgeStore.ts';
import type {OpenAiContentPart, OpenAiIncomingMessage} from './openAiTypes.ts';

const MAX_EXCERPT_CHARS = 1200;
const MAX_KNOWLEDGE_DOCS = 3;

export function flattenOpenAiContent(
  content: string | OpenAiContentPart[] | null | undefined,
): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((part) => (part && typeof part.text === 'string' ? part.text : ''))
    .filter(Boolean)
    .join('\n');
}

export function extractLatestUserQuery(messages: OpenAiIncomingMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].role === 'user') {
      const text = flattenOpenAiContent(messages[i].content).trim();
      if (text) return text.slice(0, 500);
    }
  }
  return '';
}

function formatKnowledgeSection(docs: KnowledgeEntry[]): string {
  if (docs.length === 0) return '';
  const blocks = docs.slice(0, MAX_KNOWLEDGE_DOCS).map((doc) => {
    const excerpt = doc.content.trim().slice(0, MAX_EXCERPT_CHARS);
    const suffix = doc.content.trim().length > MAX_EXCERPT_CHARS ? '...' : '';
    const tags = doc.tags.length > 0 ? ` [${doc.tags.join(', ')}]` : '';
    return `### ${doc.title}${tags}\n${excerpt}${suffix}`;
  });
  return [
    '## Verified Knowledge Base Context',
    'Use the verified server documentation below when relevant to the coding task:',
    ...blocks,
  ].join('\n\n');
}

export async function buildCodingKnowledgeContext(params: {
  query: string;
  knowledge: KnowledgeStore;
  persistence?: PersistenceTracker;
}): Promise<{block: string; matchedIds: string[]}> {
  const {query, knowledge, persistence} = params;
  if (!query.trim()) return {block: '', matchedIds: []};

  let docs: KnowledgeEntry[] = [];
  if (persistence?.bundle) {
    try {
      const res = await searchKnowledgeHybrid(
        persistence.bundle.db,
        query,
        MAX_KNOWLEDGE_DOCS,
        persistence.bundle.pgvectorEnabled,
      );
      docs = res.entries;
    } catch {
      docs = [];
    }
  }

  if (docs.length === 0) {
    docs = knowledge.searchDocuments(query, MAX_KNOWLEDGE_DOCS);
  }

  if (docs.length === 0) return {block: '', matchedIds: []};
  return {
    block: formatKnowledgeSection(docs),
    matchedIds: docs.slice(0, MAX_KNOWLEDGE_DOCS).map((d) => d.id),
  };
}
