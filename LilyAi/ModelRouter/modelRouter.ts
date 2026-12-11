import type {AgentProfileData} from '../AgentProfile/index.ts';
import type {TurnContext} from '../Context/index.ts';
import {lockRouterPayload, type ConversationPlan} from '../Conversation/index.ts';
import type {LlmChatMessage, LlmToolCall, LlmToolDefinition} from './toolTypes.ts';

export type {LlmChatMessage, LlmToolCall, LlmToolDefinition};
export type ModelProviderKind = 'deterministic' | 'external';

export interface ModelProviderInput {
  context: TurnContext;
  fallbackText: string;
  conversationPlan?: ConversationPlan;
  tools?: LlmToolDefinition[];
  messagesOverride?: LlmChatMessage[];
  systemPromptOverride?: string;
  bypassCharacterLock?: boolean;
  temperature?: number;
  timeoutMs?: number;
  skipTelemetry?: boolean;
  modelOverride?: string;
  onDelta?: (delta: string) => void;
}

export interface ModelUsageTokens {
  promptTokens: number;
  completionTokens: number;
}

export interface ModelProviderOutput {
  text: string;
  providerId: string;
  modelName: string;
  toolCalls?: LlmToolCall[];
  usage?: ModelUsageTokens;
}

export interface ModelUsageEvent {
  id: string;
  channel: string;
  providerId: string;
  modelName: string;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
  timestamp: string;
}

export interface ModelLiveState {
  working: boolean;
  activeCount: number;
  startedAt: string | null;
  providerId: string;
  modelName: string;
  lastEvent: ModelUsageEvent | null;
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

export interface ModelRouterOptions {
  onUsage?: (event: ModelUsageEvent) => void;
  getAgentProfile?: () => AgentProfileData;
}

export interface ModelRouter {
  registerProvider: (provider: ModelProvider) => void;
  setActiveProvider: (id: string) => boolean;
  getActiveProviderId: () => string;
  getProvider: (id: string) => ModelProvider | undefined;
  listProviders: () => ModelProviderSummary[];
  getLiveState: () => ModelLiveState;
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
          usage: {promptTokens: 0, completionTokens: 0},
        };
      }
      const kNote = context.relevantKnowledge?.length
        ? `\nRelated knowledge: ${context.relevantKnowledge.map((k) => `${k.title} (${k.id})`).join(', ')}.`
        : '';
      return {
        text: `${fallbackText}${kNote}`,
        providerId: 'deterministic',
        modelName: 'lilyai-deterministic-router-v1',
        usage: {promptTokens: 0, completionTokens: 0},
      };
    },
  };
}

export function createModelRouter(options: ModelRouterOptions = {}): ModelRouter {
  const providers = new Map<string, ModelProvider>();
  let activeId = 'deterministic';
  let activeCount = 0;
  let startedAt: string | null = null;
  let lastEvent: ModelUsageEvent | null = null;

  providers.set('deterministic', createDeterministicProvider());

  function registerProvider(provider: ModelProvider): void {
    providers.set(provider.id, provider);
  }

  function setActiveProvider(id: string): boolean {
    const found = providers.get(id);
    if (!found || !found.isAvailable()) return false;
    activeId = id;
    return true;
  }

  function listProviders(): ModelProviderSummary[] {
    return Array.from(providers.values(), (p) => ({
      id: p.id, kind: p.kind, modelName: p.modelName, available: p.isAvailable(), active: p.id === activeId,
    }));
  }

  function getLiveState(): ModelLiveState {
    const active = providers.get(activeId);
    return {working: activeCount > 0, activeCount, startedAt, providerId: active?.id ?? activeId, modelName: active?.modelName ?? 'unknown', lastEvent};
  }

  async function generate(rawInput: ModelProviderInput): Promise<ModelProviderOutput> {
    const input = lockRouterPayload(rawInput, options.getAgentProfile?.());
    const active = providers.get(activeId);
    const startMs = Date.now();
    if (!input.skipTelemetry) {
      activeCount += 1;
      if (!startedAt) startedAt = new Date().toISOString();
    }

    let output: ModelProviderOutput | null = null;
    try {
      if (active && active.isAvailable()) {
        try {
          output = await active.generate(input);
        } catch {
          // Fall through cleanly to deterministic primary provider
        }
      }
      if (!output) {
        const deterministic = providers.get('deterministic')!;
        output = await deterministic.generate(input);
      }
      return output;
    } finally {
      if (!input.skipTelemetry) {
        activeCount = Math.max(0, activeCount - 1);
        if (activeCount === 0) startedAt = null;
        if (output) {
          const event: ModelUsageEvent = {
            id: `usage-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            channel: input.context.message.channel,
            providerId: output.providerId,
            modelName: output.modelName,
            promptTokens: Math.max(0, Math.floor(output.usage?.promptTokens ?? 0)),
            completionTokens: Math.max(0, Math.floor(output.usage?.completionTokens ?? 0)),
            latencyMs: Math.max(1, Date.now() - startMs),
            timestamp: new Date().toISOString(),
          };
          lastEvent = event;
          options.onUsage?.(event);
        }
      }
    }
  }

  return {registerProvider, setActiveProvider, getActiveProviderId: () => activeId, getProvider: (id: string) => providers.get(id), listProviders, getLiveState, generate};
}
