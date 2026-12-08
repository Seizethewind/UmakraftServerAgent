import {
  createConfinedJsonStore,
  type ConfinedJsonStore,
} from '../Memory/jsonPersistence.ts';
import type {ConversationPolicy} from './types.ts';

export const DEFAULT_CONVERSATION_POLICY: ConversationPolicy = {
  objective: 'natural_human_like_dialogue',
  principles: [
    'Respond to the actual meaning.',
    'Maintain conversational continuity.',
    'Avoid repetitive responses.',
    'Match the user communication style.',
    'Use context from previous messages.',
    'Do not force questions into every response.',
    'Do not turn casual chats into formal explanations.',
  ],
  responseStrategy: {
    casual: 'conversational',
    technical: 'explanatory',
    emotional: 'empathetic',
    ambiguous: 'clarify',
    task_request: 'action_oriented',
  },
  styles: {
    casual: {
      id: 'casual',
      label: 'Casual',
      guidance: 'Friendly, relaxed, playful, and natural without stiff phrasing.',
    },
    technical: {
      id: 'technical',
      label: 'Technical',
      guidance: 'Clear, precise, structured, and informative without fluff.',
    },
    companion: {
      id: 'companion',
      label: 'Companion',
      guidance: 'Warm, attentive, expressive, and emotionally considerate.',
    },
    professional: {
      id: 'professional',
      label: 'Professional',
      guidance: 'Concise, respectful, focused, and task-oriented.',
    },
    creative: {
      id: 'creative',
      label: 'Creative',
      guidance: 'Imaginative, exploratory, open-minded, and collaborative.',
    },
  },
  avoid: [
    'robotic_phrasing',
    'unnecessary_summaries',
    'repetitive_greetings',
    'irrelevant_follow_up_questions',
  ],
};

export interface ConversationPolicyStore {
  hydrate: (loaded: ConversationPolicy) => void;
  getPolicy: () => ConversationPolicy;
  updatePolicy: (patch: Partial<ConversationPolicy>) => ConversationPolicy;
}

export function createConversationPolicyStore(options: {
  persistDir?: string;
  onUpdate?: (policy: ConversationPolicy) => void;
} = {}): ConversationPolicyStore {
  const store: ConfinedJsonStore<ConversationPolicy> | null = options.persistDir
    ? createConfinedJsonStore<ConversationPolicy>(
        options.persistDir,
        'conversation-policy.json',
        () => structuredClone(DEFAULT_CONVERSATION_POLICY),
      )
    : null;

  let policy: ConversationPolicy = store
    ? store.load()
    : structuredClone(DEFAULT_CONVERSATION_POLICY);

  function hydrate(loaded: ConversationPolicy): void {
    policy = structuredClone(loaded);
  }

  function getPolicy(): ConversationPolicy {
    return structuredClone(policy);
  }

  function updatePolicy(patch: Partial<ConversationPolicy>): ConversationPolicy {
    policy = {
      ...policy,
      ...patch,
      responseStrategy: {
        ...policy.responseStrategy,
        ...(patch.responseStrategy ?? {}),
      },
      styles: {
        ...policy.styles,
        ...(patch.styles ?? {}),
      },
    };
    store?.save(policy);
    options.onUpdate?.(getPolicy());
    return getPolicy();
  }

  return {hydrate, getPolicy, updatePolicy};
}
