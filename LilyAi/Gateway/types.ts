export type ApiKeyScope = 'read' | 'read_write';
export type ApiKeyStatus = 'active' | 'revoked';

export interface PlatformApiKeyRecord {
  id: string;
  name: string;
  prefix: string;
  keyHash: string;
  scope: ApiKeyScope;
  injectKnowledge: boolean;
  allowTools: boolean;
  enforceLilyCharacter: boolean;
  status: ApiKeyStatus;
  requestCount: number;
  promptTokens: number;
  completionTokens: number;
  lastUsedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type PlatformApiKeyView = Omit<PlatformApiKeyRecord, 'keyHash'>;

export interface CreateApiKeyInput {
  name: string;
  scope?: ApiKeyScope;
  injectKnowledge?: boolean;
  allowTools?: boolean;
  enforceLilyCharacter?: boolean;
}

export interface CreateApiKeyResult {
  key: string;
  record: PlatformApiKeyView;
}

export interface VerifiedApiKeyIdentity {
  id: string;
  name: string;
  prefix: string;
  scope: ApiKeyScope;
  injectKnowledge: boolean;
  allowTools: boolean;
  enforceLilyCharacter?: boolean;
  isEnvKey?: boolean;
}

export interface ApiKeyStoreHooks {
  onUpsert?: (record: PlatformApiKeyRecord) => void;
  onUsage?: (
    id: string,
    promptTokens: number,
    completionTokens: number,
    lastUsedAt: string,
  ) => void;
  onDelete?: (id: string) => void;
}

export interface ApiKeyStoreOptions {
  persistDir?: string;
  envKey?: string;
  hooks?: ApiKeyStoreHooks;
}

export interface ApiKeyStore {
  hydrate: (records: PlatformApiKeyRecord[]) => void;
  listKeys: () => PlatformApiKeyView[];
  listRecords: () => PlatformApiKeyRecord[];
  getKey: (id: string) => PlatformApiKeyView | undefined;
  createKey: (input: CreateApiKeyInput) => CreateApiKeyResult;
  revokeKey: (id: string) => PlatformApiKeyView | null;
  deleteKey: (id: string) => boolean;
  verifyToken: (rawToken: string) => VerifiedApiKeyIdentity | null;
  recordUsage: (
    id: string,
    promptTokens: number,
    completionTokens: number,
  ) => void;
}
