import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';

export interface EnvSecretStatus {
  configured: boolean;
  activeVar?: string;
}

export type SystemSecretsSnapshot = Record<string, EnvSecretStatus>;

const SECRET_DEFINITIONS: ReadonlyArray<{
  key: string;
  aliases?: ReadonlyArray<string>;
}> = [
  {key: 'DATABASE_URL'},
  {key: 'DATABASE_URL_UNPOOLED'},
  {key: 'GEMINI_API_KEY'},
  {key: 'GEMINI_MODEL'},
  {key: 'LLM_BASE_URL'},
  {key: 'LLM_API_KEY'},
  {key: 'LLM_MODEL'},
  {key: 'LLM_IMAGE_MODEL'},
  {key: 'LLM_EMBEDDING_MODEL'},
  {key: 'LLM_FALLBACK_MODELS'},
  {key: 'DISCORD_BOT_TOKEN'},
  {key: 'DISCORD_APPLICATION_ID'},
  {key: 'TELEGRAM_BOT_TOKEN'},
  {key: 'TELEGRAM_WEBHOOK_SECRET'},
  {key: 'TELEGRAM_ALLOWED_USER_IDS'},
  {key: 'TELEGRAM_MODE'},
  {key: 'TELEGRAM_WEBHOOK_URL'},
  {key: 'PUBLIC_BASE_URL', aliases: ['RENDER_EXTERNAL_URL']},
  {key: 'CORS_ALLOWED_ORIGINS'},
  {key: 'UMAKRAFT_MCP_URL', aliases: ['MCP_SERVER_URL', 'MCP_URL']},
  {key: 'UMAKRAFT_MCP_API_KEY', aliases: ['MCP_API_KEY', 'MCP_TOKEN']},
  {key: 'LILYAI_CRYPTO_KEY'},
  {key: 'LILYAI_GATEWAY_KEY'},
  {key: 'LILYAI_DATA_DIR'},
  {key: 'LILYAI_OPERATOR_IDS'},
];

export function syncDotenvWithSystemSecrets(cwd = process.cwd()): void {
  const envPath = path.resolve(cwd, '.env');
  if (!fs.existsSync(envPath)) {
    return;
  }

  const parsed = dotenv.parse(fs.readFileSync(envPath, 'utf8'));
  for (const [key, value] of Object.entries(parsed)) {
    const existing = process.env[key]?.trim();
    if (!existing && value.trim()) {
      process.env[key] = value;
    }
  }
}

export function getSystemSecretsStatus(): SystemSecretsSnapshot {
  const snapshot: SystemSecretsSnapshot = {};

  for (const def of SECRET_DEFINITIONS) {
    const candidates = [def.key, ...(def.aliases ?? [])];
    const matched = candidates.find((name) => Boolean(process.env[name]?.trim()));
    snapshot[def.key] = matched
      ? {configured: true, activeVar: matched}
      : {configured: false};
  }

  return snapshot;
}
