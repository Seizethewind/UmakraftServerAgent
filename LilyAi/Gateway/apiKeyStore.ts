import crypto from 'node:crypto';
import {
  createConfinedJsonStore,
  type ConfinedJsonStore,
} from '../Memory/jsonPersistence.ts';
import type {
  ApiKeyScope,
  ApiKeyStatus,
  ApiKeyStore,
  ApiKeyStoreOptions,
  CreateApiKeyInput,
  CreateApiKeyResult,
  PlatformApiKeyRecord,
  PlatformApiKeyView,
  VerifiedApiKeyIdentity,
} from './types.ts';

function sha256Digest(raw: string): Buffer {
  return crypto.createHash('sha256').update(raw, 'utf8').digest();
}

function maskKeyPrefix(raw: string): string {
  return raw.length <= 14 ? `${raw.slice(0, 6)}...` : `${raw.slice(0, 10)}...${raw.slice(-4)}`;
}

function toView(record: PlatformApiKeyRecord): PlatformApiKeyView {
  const {keyHash: _hidden, ...rest} = record;
  return rest;
}

function normalizeScope(scope?: string): ApiKeyScope {
  return scope === 'read' ? 'read' : 'read_write';
}

function constantTimeHashMatch(hexA: string, digestB: Buffer): boolean {
  if (hexA.length !== digestB.length * 2) return false;
  try {
    const bufA = Buffer.from(hexA, 'hex');
    return bufA.length === digestB.length && crypto.timingSafeEqual(bufA, digestB);
  } catch {
    return false;
  }
}

export function createApiKeyStore(options: ApiKeyStoreOptions = {}): ApiKeyStore {
  const store: ConfinedJsonStore<PlatformApiKeyRecord[]> | null = options.persistDir
    ? createConfinedJsonStore<PlatformApiKeyRecord[]>(options.persistDir, 'api-keys.json', () => [])
    : null;

  let records: PlatformApiKeyRecord[] = store ? store.load() : [];
  const flush = () => store?.save(records);

  function hydrate(next: PlatformApiKeyRecord[]): void {
    records = next.map((item) => ({
      ...item,
      scope: normalizeScope(item.scope),
      status: (item.status === 'revoked' ? 'revoked' : 'active') as ApiKeyStatus,
      injectKnowledge: Boolean(item.injectKnowledge),
      allowTools: Boolean(item.allowTools),
      enforceLilyCharacter: Boolean(item.enforceLilyCharacter),
      requestCount: Math.max(0, Number(item.requestCount) || 0),
      promptTokens: Math.max(0, Number(item.promptTokens) || 0),
      completionTokens: Math.max(0, Number(item.completionTokens) || 0),
      lastUsedAt: item.lastUsedAt ?? null,
    }));
  }

  function createKey(input: CreateApiKeyInput): CreateApiKeyResult {
    const name = input.name.trim();
    if (!name || name.length > 64) {
      throw new Error('API key name must be between 1 and 64 characters.');
    }
    const rawKey = `lily-${crypto.randomBytes(24).toString('base64url')}`;
    const now = new Date().toISOString();
    const record: PlatformApiKeyRecord = {
      id: `key-${crypto.randomUUID()}`,
      name,
      prefix: maskKeyPrefix(rawKey),
      keyHash: sha256Digest(rawKey).toString('hex'),
      scope: normalizeScope(input.scope),
      injectKnowledge: input.injectKnowledge ?? true,
      allowTools: input.allowTools ?? true,
      enforceLilyCharacter: input.enforceLilyCharacter ?? false,
      status: 'active',
      requestCount: 0,
      promptTokens: 0,
      completionTokens: 0,
      lastUsedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    records.unshift(record);
    flush();
    options.hooks?.onUpsert?.(record);
    return {key: rawKey, record: toView(record)};
  }

  function revokeKey(id: string): PlatformApiKeyView | null {
    const idx = records.findIndex((item) => item.id === id);
    if (idx === -1) return null;
    if (records[idx].status === 'revoked') return toView(records[idx]);
    const updated: PlatformApiKeyRecord = {
      ...records[idx],
      status: 'revoked',
      updatedAt: new Date().toISOString(),
    };
    records[idx] = updated;
    flush();
    options.hooks?.onUpsert?.(updated);
    return toView(updated);
  }

  function deleteKey(id: string): boolean {
    const before = records.length;
    records = records.filter((item) => item.id !== id);
    if (records.length === before) return false;
    flush();
    options.hooks?.onDelete?.(id);
    return true;
  }

  function verifyToken(rawToken: string): VerifiedApiKeyIdentity | null {
    const candidate = rawToken.trim();
    if (!candidate) return null;
    const candidateDigest = sha256Digest(candidate);

    for (const item of records) {
      if (item.status === 'active' && constantTimeHashMatch(item.keyHash, candidateDigest)) {
        return {
          id: item.id,
          name: item.name,
          prefix: item.prefix,
          scope: item.scope,
          injectKnowledge: item.injectKnowledge,
          allowTools: item.allowTools,
          enforceLilyCharacter: Boolean(item.enforceLilyCharacter),
        };
      }
    }

    const envKey = (options.envKey ?? process.env.LILYAI_GATEWAY_KEY ?? '').trim();
    if (envKey && crypto.timingSafeEqual(sha256Digest(envKey), candidateDigest)) {
      return {
        id: 'env-gateway-key',
        name: 'Environment Key',
        prefix: 'env-key',
        scope: 'read_write',
        injectKnowledge: true,
        allowTools: true,
        enforceLilyCharacter: false,
        isEnvKey: true,
      };
    }
    return null;
  }

  function recordUsage(id: string, promptTokens: number, completionTokens: number): void {
    const idx = records.findIndex((item) => item.id === id);
    if (idx === -1) return;
    const safePrompt = Math.max(0, Math.floor(promptTokens));
    const safeCompletion = Math.max(0, Math.floor(completionTokens));
    const now = new Date().toISOString();
    const prev = records[idx];
    records[idx] = {
      ...prev,
      requestCount: prev.requestCount + 1,
      promptTokens: prev.promptTokens + safePrompt,
      completionTokens: prev.completionTokens + safeCompletion,
      lastUsedAt: now,
      updatedAt: now,
    };
    flush();
    options.hooks?.onUsage?.(id, safePrompt, safeCompletion, now);
  }

  return {
    hydrate,
    listKeys: () => [...records].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(toView),
    listRecords: () => [...records],
    getKey: (id) => {
      const found = records.find((item) => item.id === id);
      return found ? toView(found) : undefined;
    },
    createKey,
    revokeKey,
    deleteKey,
    verifyToken,
    recordUsage,
  };
}
