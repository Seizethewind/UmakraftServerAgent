import fs from 'node:fs';
import path from 'node:path';
import type {DiscordApi} from '../Discord/index.ts';
import type {McpSecretSyncer} from '../Mcp/index.ts';
import type {TelegramApi} from '../Telegram/index.ts';
import {getSystemSecretsStatus} from './envSecrets.ts';
import type {ModelRouter} from './ModelRouter/index.ts';
import type {TurnContext} from './Context/index.ts';

export type ProbeStatus = 'ok' | 'error' | 'unconfigured';

export interface ServiceProbeResult {
  service: string;
  envVars: string[];
  status: ProbeStatus;
  latencyMs?: number;
  details?: Record<string, unknown>;
  error?: string;
}

export interface SecretProbeReport {
  timestamp: string;
  allConfiguredWorking: boolean;
  results: ServiceProbeResult[];
}

export interface SecretProbeDeps {
  discordApi: DiscordApi;
  telegramApi: TelegramApi;
  mcpSync: McpSecretSyncer;
  modelRouter: ModelRouter;
}

function buildProbeContext(): TurnContext {
  const now = new Date().toISOString();
  return {
    message: {
      id: 'probe-msg',
      channel: 'http',
      senderId: 'system-probe',
      conversationId: 'system-probe',
      text: 'Reply with exactly: OK',
      timestamp: now,
    },
    role: {
      id: 'owner',
      description: 'Probe role',
      allowedCapabilities: [],
      canMutateState: false,
    },
    topic: {topic: 'general', confidence: 1, matchedKeywords: []},
    personality: {
      id: 'lily',
      name: 'LilyAi',
      roleTitle: 'Personal AI Assistant',
      tone: 'concise',
      greeting: 'Hello',
      signOff: '',
      traits: [],
      behaviorRules: [],
    },
    relevantFacts: [],
    recentTurns: [],
    activeTasks: [],
    relevantKnowledge: [],
    preferences: {},
    builtAt: now,
  };
}

async function probeModelProvider(
  service: string,
  envVars: string[],
  providerId: string,
  modelRouter: ModelRouter,
): Promise<ServiceProbeResult> {
  const snapshot = getSystemSecretsStatus();
  const configured = envVars.every((key) => snapshot[key]?.configured);
  if (!configured) {
    return {service, envVars, status: 'unconfigured'};
  }

  const start = Date.now();
  const previousActive = modelRouter.getActiveProviderId();
  try {
    const providerSummary = modelRouter
      .listProviders()
      .find((p) => p.id === providerId);
    if (!providerSummary?.available) {
      return {
        service,
        envVars,
        status: 'error',
        error: `Provider "${providerId}" is not available with current env config.`,
      };
    }

    modelRouter.setActiveProvider(providerId);
    const out = await modelRouter.generate({
      context: buildProbeContext(),
      fallbackText: '__PROBE_FALLBACK__',
      skipTelemetry: true,
      bypassCharacterLock: true,
    });

    if (out.providerId !== providerId) {
      return {
        service,
        envVars,
        status: 'error',
        latencyMs: Date.now() - start,
        error: `Provider "${providerId}" failed and fell back to "${out.providerId}".`,
      };
    }

    return {
      service,
      envVars,
      status: 'ok',
      latencyMs: Date.now() - start,
      details: {modelName: out.modelName},
    };
  } catch (err) {
    return {
      service,
      envVars,
      status: 'error',
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : 'Model probe failed.',
    };
  } finally {
    modelRouter.setActiveProvider(previousActive);
  }
}

export async function probeAllSystemSecrets(
  deps: SecretProbeDeps,
): Promise<SecretProbeReport> {
  const snapshot = getSystemSecretsStatus();
  const results: ServiceProbeResult[] = [];

  results.push(
    await probeModelProvider(
      'openai-compatible',
      ['LLM_BASE_URL', 'LLM_API_KEY'],
      'openai-compatible',
      deps.modelRouter,
    ),
  );

  results.push(
    await probeModelProvider(
      'gemini',
      ['GEMINI_API_KEY'],
      'gemini',
      deps.modelRouter,
    ),
  );

  // Telegram probe
  if (!snapshot.TELEGRAM_BOT_TOKEN?.configured) {
    results.push({
      service: 'telegram',
      envVars: [
        'TELEGRAM_BOT_TOKEN',
        'TELEGRAM_ALLOWED_USER_IDS',
        'TELEGRAM_WEBHOOK_SECRET',
      ],
      status: 'unconfigured',
    });
  } else {
    const start = Date.now();
    try {
      const me = (await deps.telegramApi.updates.getMe()) as {
        id?: number;
        username?: string;
      };
      const cfg = deps.telegramApi.rest.getConfigStatus();
      results.push({
        service: 'telegram',
        envVars: [
          'TELEGRAM_BOT_TOKEN',
          'TELEGRAM_ALLOWED_USER_IDS',
          'TELEGRAM_WEBHOOK_SECRET',
        ],
        status: 'ok',
        latencyMs: Date.now() - start,
        details: {
          botId: me?.id,
          username: me?.username,
          allowedUserCount: cfg.allowedUserCount,
          hasWebhookSecret: cfg.hasWebhookSecret,
        },
      });
    } catch (err) {
      results.push({
        service: 'telegram',
        envVars: [
          'TELEGRAM_BOT_TOKEN',
          'TELEGRAM_ALLOWED_USER_IDS',
          'TELEGRAM_WEBHOOK_SECRET',
        ],
        status: 'error',
        latencyMs: Date.now() - start,
        error: err instanceof Error ? err.message : 'Telegram probe failed.',
      });
    }
  }

  // Discord probe
  if (!snapshot.DISCORD_BOT_TOKEN?.configured) {
    results.push({
      service: 'discord',
      envVars: ['DISCORD_BOT_TOKEN', 'DISCORD_APPLICATION_ID'],
      status: 'unconfigured',
    });
  } else {
    const start = Date.now();
    try {
      const me = await deps.discordApi.rest.request<{
        id: string;
        username: string;
      }>('/users/@me');
      const cfg = deps.discordApi.rest.getConfigStatus();
      results.push({
        service: 'discord',
        envVars: ['DISCORD_BOT_TOKEN', 'DISCORD_APPLICATION_ID'],
        status: 'ok',
        latencyMs: Date.now() - start,
        details: {
          botId: me.id,
          username: me.username,
          hasApplicationId: cfg.hasApplicationId,
        },
      });
    } catch (err) {
      results.push({
        service: 'discord',
        envVars: ['DISCORD_BOT_TOKEN', 'DISCORD_APPLICATION_ID'],
        status: 'error',
        latencyMs: Date.now() - start,
        error: err instanceof Error ? err.message : 'Discord probe failed.',
      });
    }
  }

  // MCP probe
  if (
    !snapshot.UMAKRAFT_MCP_URL?.configured ||
    !snapshot.UMAKRAFT_MCP_API_KEY?.configured
  ) {
    results.push({
      service: 'mcp',
      envVars: ['UMAKRAFT_MCP_URL', 'UMAKRAFT_MCP_API_KEY'],
      status: 'unconfigured',
    });
  } else {
    const start = Date.now();
    try {
      const syncResult = await deps.mcpSync.sync();
      results.push({
        service: 'mcp',
        envVars: ['UMAKRAFT_MCP_URL', 'UMAKRAFT_MCP_API_KEY'],
        status: syncResult.error ? 'error' : 'ok',
        latencyMs: Date.now() - start,
        details: {
          serverId: syncResult.serverId,
          syncedCount: syncResult.syncedCount,
        },
        error: syncResult.error,
      });
    } catch (err) {
      results.push({
        service: 'mcp',
        envVars: ['UMAKRAFT_MCP_URL', 'UMAKRAFT_MCP_API_KEY'],
        status: 'error',
        latencyMs: Date.now() - start,
        error: err instanceof Error ? err.message : 'MCP probe failed.',
      });
    }
  }

  // Persistence dir probe
  if (!snapshot.LILYAI_DATA_DIR?.configured) {
    results.push({
      service: 'persistence',
      envVars: ['LILYAI_DATA_DIR'],
      status: 'unconfigured',
    });
  } else {
    const dir = path.resolve(process.env.LILYAI_DATA_DIR!.trim());
    try {
      fs.mkdirSync(dir, {recursive: true});
      fs.accessSync(dir, fs.constants.R_OK | fs.constants.W_OK);
      results.push({
        service: 'persistence',
        envVars: ['LILYAI_DATA_DIR'],
        status: 'ok',
      });
    } catch (err) {
      results.push({
        service: 'persistence',
        envVars: ['LILYAI_DATA_DIR'],
        status: 'error',
        error: err instanceof Error ? err.message : 'Data dir is not writable.',
      });
    }
  }

  const configured = results.filter((r) => r.status !== 'unconfigured');
  return {
    timestamp: new Date().toISOString(),
    allConfiguredWorking: configured.every((r) => r.status === 'ok'),
    results,
  };
}
