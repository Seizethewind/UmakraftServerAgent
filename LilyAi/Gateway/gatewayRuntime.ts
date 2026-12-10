import {createApiKeyStore} from './apiKeyStore.ts';
import {createRouterResilienceStore} from './resilienceStore.ts';
import type {
  CodingTaskSessionStore,
  RouterResilienceConfig,
  RouterResilienceStore,
} from './resilienceTypes.ts';
import {createCodingTaskSessionStore} from './taskSessionStore.ts';
import type {ApiKeyStore, ApiKeyStoreHooks} from './types.ts';

export interface GatewayRuntime {
  apiKeys: ApiKeyStore;
  resilience: RouterResilienceStore;
  taskSessions: CodingTaskSessionStore;
}

export function createGatewayRuntime(options: {
  persistDir?: string;
  keyHooks?: ApiKeyStoreHooks;
  onResilienceUpdate?: (config: RouterResilienceConfig) => void;
} = {}): GatewayRuntime {
  return {
    apiKeys: createApiKeyStore({
      persistDir: options.persistDir,
      hooks: options.keyHooks,
    }),
    resilience: createRouterResilienceStore({
      persistDir: options.persistDir,
      onConfigUpdate: options.onResilienceUpdate,
    }),
    taskSessions: createCodingTaskSessionStore(options.persistDir),
  };
}
