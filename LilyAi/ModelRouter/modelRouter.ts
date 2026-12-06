import type {TurnContext} from '../Context/index.ts';
import type {ConversationPlan} from '../Conversation/index.ts';

export type ModelProviderKind = 'deterministic' | 'external';

export interface ModelProviderInput {
  context: TurnContext;
  fallbackText: string;
  conversationPlan?: ConversationPlan;
}

export interface ModelProviderOutput {
  text: string;
  providerId: string;
  modelName: string;
}

export interface ModelProvider {
  id: string;
  kind: ModelProviderKind;
  modelName: string;
  isAvailable: () => boolean;
  generate: (input: ModelProviderInput) => Promise<ModelProviderOutput>;
}

export interface ModelProviderSummary {
  id: string;
  kind: ModelProviderKind;
  modelName: string;
  available: boolean;
  active: boolean;
}

export interface ModelRouter {
  registerProvider: (provider: ModelProvider) => void;
  setActiveProvider: (id: string) => boolean;
  getActiveProviderId: () => string;
  listProviders: () => ModelProviderSummary[];
  generate: (input: ModelProviderInput) => Promise<ModelProviderOutput>;
}

function createDeterministicProvider(): ModelProvider {
  return {
    id: 'deterministic',
    kind: 'deterministic',
    modelName: 'lilyai-deterministic-router-v1',
    isAvailable: () => true,
    generate: async ({context, fallbackText, conversationPlan}) => {
      if (conversationPlan?.fallbackReply) {
        return {
          text: conversationPlan.fallbackReply,
          providerId: 'deterministic',
          modelName: 'lilyai-deterministic-router-v1',
        };
      }
      const knowledgeLine =
        context.relevantKnowledge && context.relevantKnowledge.length > 0
          ? `\nRelated knowledge: ${context.relevantKnowledge.map((k) => `${k.title} (${k.id})`).join(', ')}.`
          : '';
      return {
        text: `${fallbackText}${knowledgeLine}`,
        providerId: 'deterministic',
        modelName: 'lilyai-deterministic-router-v1',
      };
    },
  };
}

export function createModelRouter(): ModelRouter {
  const providers = new Map<string, ModelProvider>();
  let activeId = 'deterministic';

  providers.set('deterministic', createDeterministicProvider());

  function registerProvider(provider: ModelProvider): void {
    providers.set(provider.id, provider);
  }

  function setActiveProvider(id: string): boolean {
    const found = providers.get(id);
    if (!found || !found.isAvailable()) {
      return false;
    }
    activeId = id;
    return true;
  }

  function listProviders(): ModelProviderSummary[] {
    return Array.from(providers.values(), (p) => ({
      id: p.id,
      kind: p.kind,
      modelName: p.modelName,
      available: p.isAvailable(),
      active: p.id === activeId,
    }));
  }

  async function generate(input: ModelProviderInput): Promise<ModelProviderOutput> {
    const active = providers.get(activeId);
    if (active && active.isAvailable()) {
      try {
        return await active.generate(input);
      } catch {
        // Fall through cleanly to deterministic primary provider
      }
    }
    const deterministic = providers.get('deterministic')!;
    return deterministic.generate(input);
  }

  return {
    registerProvider,
    setActiveProvider,
    getActiveProviderId: () => activeId,
    listProviders,
    generate,
  };
}
