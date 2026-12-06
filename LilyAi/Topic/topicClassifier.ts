import type {NormalizedMessage} from '../types.ts';

export type TopicId =
  | 'discord'
  | 'telegram'
  | 'tools'
  | 'mcp'
  | 'tasks'
  | 'memory'
  | 'system'
  | 'general';

export interface TopicRule {
  id: TopicId;
  description: string;
  keywords: ReadonlyArray<string>;
}

export interface TopicMatch {
  topic: TopicId;
  confidence: number;
  matchedKeywords: string[];
}

export interface TopicClassifier {
  classify: (message: NormalizedMessage) => TopicMatch;
  listTopics: () => ReadonlyArray<TopicRule>;
}

const TOPIC_RULES: ReadonlyArray<TopicRule> = [
  {
    id: 'tasks',
    description: 'Creating, listing, completing, or cancelling LilyAi tasks.',
    keywords: ['task', 'todo', 'remind', 'queue', 'schedule', 'done', 'cancel'],
  },
  {
    id: 'memory',
    description: 'Remembering, recalling, or clearing facts and conversation memory.',
    keywords: ['remember', 'recall', 'memory', 'forget', 'fact', 'history'],
  },
  {
    id: 'discord',
    description: 'Discord channels, messages, threads, guilds, or moderation.',
    keywords: ['discord', 'guild', 'webhook', 'thread', 'ban', 'slash'],
  },
  {
    id: 'telegram',
    description: 'Telegram chats, mobile menus, polling, or webhook control.',
    keywords: ['telegram', '/menu', '/start', 'polling', 'callback', 'chat'],
  },
  {
    id: 'tools',
    description: 'Inspecting or running local and synced tools including web search and research.',
    keywords: ['tool', '/tools', 'run tool', 'execute', 'search', '/search', 'research', '/research', 'websearch', '/uma', '/ask', 'uma_'],
  },
  {
    id: 'mcp',
    description: 'Inspecting, syncing, or invoking Model Context Protocol servers.',
    keywords: ['mcp', '/mcp', 'mcp-sync', 'protocol', 'server'],
  },
  {
    id: 'system',
    description: 'Health, status, routes, personality, and help diagnostics.',
    keywords: ['status', '/status', '/routes', 'health', 'help', 'who are you', 'role', 'personality'],
  },
];

export function createTopicClassifier(): TopicClassifier {
  function classify(message: NormalizedMessage): TopicMatch {
    const lower = message.text.toLowerCase();
    let best: TopicMatch = {topic: 'general', confidence: 0.2, matchedKeywords: []};

    for (const rule of TOPIC_RULES) {
      const hits = rule.keywords.filter((kw) => lower.includes(kw));
      if (hits.length > 0) {
        const confidence = Math.min(0.95, 0.5 + hits.length * 0.15);
        if (confidence > best.confidence) {
          best = {
            topic: rule.id,
            confidence,
            matchedKeywords: hits,
          };
        }
      }
    }

    return best;
  }

  function listTopics(): ReadonlyArray<TopicRule> {
    return TOPIC_RULES;
  }

  return {
    classify,
    listTopics,
  };
}
