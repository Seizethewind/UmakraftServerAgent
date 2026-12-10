import {createConfinedJsonStore} from '../Memory/jsonPersistence.ts';
import type {
  ModelHealthStatus,
  RouterResilienceConfig,
  RouterResilienceStore,
} from './resilienceTypes.ts';

interface MutableHealth {
  modelId: string;
  cooldownUntilMs: number;
  consecutiveFailures: number;
  totalFailovers: number;
  recoveredStreams: number;
  lastError: string | null;
  lastUsedAt: string | null;
}

function parseCsvModels(raw?: string): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(',')) {
    const id = part.trim();
    if (!id || seen.has(id) || id === 'lilyai-router' || id === 'auto') continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export function normalizeResilienceConfig(
  input?: Partial<RouterResilienceConfig> | null,
  envFallbacks = parseCsvModels(process.env.LLM_FALLBACK_MODELS),
): RouterResilienceConfig {
  const rawList = Array.isArray(input?.fallbackModels) ? input.fallbackModels : envFallbacks;
  const seen = new Set<string>();
  const fallbackModels: string[] = [];
  for (const item of rawList) {
    const id = typeof item === 'string' ? item.trim() : '';
    if (!id || seen.has(id) || id === 'lilyai-router' || id === 'auto' || id.length > 128) continue;
    seen.add(id);
    fallbackModels.push(id);
    if (fallbackModels.length >= 12) break;
  }

  return {
    fallbackModels,
    stallTimeoutMs: clampInt(input?.stallTimeoutMs, 25_000, 100, 120_000),
    requestTimeoutMs: clampInt(input?.requestTimeoutMs, 120_000, 500, 300_000),
    maxContinuations: clampInt(input?.maxContinuations, 2, 0, 5),
    maxToolRounds: clampInt(input?.maxToolRounds, 8, 2, 16),
    cooldownMs: clampInt(input?.cooldownMs, 30_000, 500, 300_000),
  };
}

export function createRouterResilienceStore(options: {
  persistDir?: string;
  onConfigUpdate?: (config: RouterResilienceConfig) => void;
} = {}): RouterResilienceStore {
  const fileStore = options.persistDir
    ? createConfinedJsonStore<RouterResilienceConfig | null>(
        options.persistDir,
        'gateway-resilience.json',
        () => null,
      )
    : null;

  const saved = fileStore?.load();
  let config: RouterResilienceConfig = normalizeResilienceConfig(saved);
  const healthMap = new Map<string, MutableHealth>();

  function ensureEntry(modelId: string): MutableHealth {
    const existing = healthMap.get(modelId);
    if (existing) return existing;
    const created: MutableHealth = {
      modelId,
      cooldownUntilMs: 0,
      consecutiveFailures: 0,
      totalFailovers: 0,
      recoveredStreams: 0,
      lastError: null,
      lastUsedAt: null,
    };
    healthMap.set(modelId, created);
    return created;
  }

  return {
    hydrate(incoming) {
      if (!incoming) return;
      config = normalizeResilienceConfig(incoming, config.fallbackModels);
      fileStore?.save(config);
    },
    getConfig: () => ({...config, fallbackModels: [...config.fallbackModels]}),
    updateConfig(patch) {
      config = normalizeResilienceConfig({...config, ...patch}, config.fallbackModels);
      fileStore?.save(config);
      options.onConfigUpdate?.(config);
      return {...config, fallbackModels: [...config.fallbackModels]};
    },
    isCoolingDown(modelId, now = Date.now()) {
      const entry = healthMap.get(modelId);
      return Boolean(entry && entry.cooldownUntilMs > now);
    },
    recordSuccess(modelId) {
      const entry = ensureEntry(modelId);
      entry.consecutiveFailures = 0;
      entry.cooldownUntilMs = 0;
      entry.lastUsedAt = new Date().toISOString();
    },
    recordFailure(modelId, errorMessage, cooldownOverrideMs) {
      const entry = ensureEntry(modelId);
      const waitMs = Math.max(0, cooldownOverrideMs ?? config.cooldownMs);
      entry.consecutiveFailures += 1;
      entry.cooldownUntilMs = Date.now() + waitMs;
      entry.lastError = errorMessage.slice(0, 180);
      entry.lastUsedAt = new Date().toISOString();
    },
    recordFailoverOut(fromModelId) {
      ensureEntry(fromModelId).totalFailovers += 1;
    },
    recordRecoveredStream(toModelId) {
      ensureEntry(toModelId).recoveredStreams += 1;
    },
    listHealth(includeModels = []) {
      const now = Date.now();
      const ids = new Set<string>([...includeModels, ...config.fallbackModels, ...healthMap.keys()]);
      const rows: ModelHealthStatus[] = [];
      for (const id of ids) {
        if (!id.trim()) continue;
        const e = healthMap.get(id);
        if (!e) {
          rows.push({
            modelId: id,
            status: 'healthy',
            cooldownUntil: null,
            consecutiveFailures: 0,
            totalFailovers: 0,
            recoveredStreams: 0,
            lastError: null,
            lastUsedAt: null,
          });
          continue;
        }
        const inCooldown = e.cooldownUntilMs > now;
        rows.push({
          modelId: e.modelId,
          status: inCooldown ? 'cooldown' : e.consecutiveFailures > 0 ? 'degraded' : 'healthy',
          cooldownUntil: inCooldown ? new Date(e.cooldownUntilMs).toISOString() : null,
          consecutiveFailures: e.consecutiveFailures,
          totalFailovers: e.totalFailovers,
          recoveredStreams: e.recoveredStreams,
          lastError: e.lastError,
          lastUsedAt: e.lastUsedAt,
        });
      }
      return rows;
    },
    resetHealth() {
      healthMap.clear();
    },
  };
}
