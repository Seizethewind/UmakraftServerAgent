import type {PersistenceStatusData} from '../types/persistence.ts';
import type {
  ConfiguredSystemTile,
  EnvProbePayload,
  ProbeServiceEntry,
} from '../types/system.ts';

export interface SystemLiveFlags {
  pollingRunning: boolean;
  pollingError?: string;
  gatewayRunning: boolean;
  gatewayConnected: boolean;
  gatewayError?: string;
  mcpServerCount?: number;
  mcpToolCount?: number;
}

function pickModelProbe(results: ProbeServiceEntry[]): ProbeServiceEntry | undefined {
  const openai = results.find((r) => r.service === 'openai-compatible');
  const gemini = results.find((r) => r.service === 'gemini');
  if (openai && openai.status !== 'unconfigured') return openai;
  if (gemini && gemini.status !== 'unconfigured') return gemini;
  return openai ?? gemini;
}

export function buildSystemTiles(
  probe: EnvProbePayload | null,
  persistence: PersistenceStatusData | null,
  flags: SystemLiveFlags,
): ConfiguredSystemTile[] {
  const results = probe?.results ?? [];
  const discord = results.find((r) => r.service === 'discord');
  const telegram = results.find((r) => r.service === 'telegram');
  const mcp = results.find((r) => r.service === 'mcp');
  const model = pickModelProbe(results);

  const discordName =
    typeof discord?.details?.username === 'string'
      ? discord.details.username
      : 'Bot API';
  const gatewayText = flags.gatewayConnected
    ? 'Gateway Live'
    : flags.gatewayRunning
      ? 'Connecting'
      : 'Gateway Off';
  const telegramName =
    typeof telegram?.details?.username === 'string'
      ? `@${telegram.details.username}`
      : 'Bot API';
  const mcpCount =
    typeof mcp?.details?.syncedCount === 'number'
      ? `${mcp.details.syncedCount} tools`
      : 'Bridge';

  return [
    {
      id: 'discord',
      name: 'Discord',
      status: discord?.status ?? 'unconfigured',
      statusLabel:
        discord?.status === 'ok'
          ? 'Connected'
          : discord?.status === 'error'
            ? 'Auth Error'
            : 'Not Configured',
      metaText: `${discordName} · ${gatewayText}`,
      latencyMs: discord?.latencyMs,
      details: {
        ...discord?.details,
        gatewayRunning: flags.gatewayRunning,
        gatewayConnected: flags.gatewayConnected,
      },
      error: discord?.error ?? flags.gatewayError,
    },
    {
      id: 'telegram',
      name: 'Telegram',
      status: telegram?.status ?? 'unconfigured',
      statusLabel:
        telegram?.status === 'ok'
          ? 'Connected'
          : telegram?.status === 'error'
            ? 'Error'
            : 'Not Configured',
      metaText: `${telegramName} · ${flags.pollingRunning ? 'Polling On' : 'Polling Off'}`,
      latencyMs: telegram?.latencyMs,
      details: {...telegram?.details, pollingRunning: flags.pollingRunning},
      error: telegram?.error ?? flags.pollingError,
    },
    {
      id: 'mcp',
      name: 'Umakraft MCP',
      status: (flags.mcpServerCount ?? 0) > 0 && mcp?.status === 'unconfigured' ? 'ok' : (mcp?.status ?? 'unconfigured'),
      statusLabel:
        mcp?.status === 'ok' || ((flags.mcpServerCount ?? 0) > 0 && mcp?.status !== 'error')
          ? 'Connected'
          : mcp?.status === 'error'
            ? 'Sync Error'
            : 'Not Configured',
      metaText: (flags.mcpServerCount ?? 0) > 0
        ? `${flags.mcpServerCount} servers · ${flags.mcpToolCount ?? 0} tools`
        : mcpCount,
      latencyMs: mcp?.latencyMs,
      details: mcp?.details,
      error: mcp?.error,
    },
    {
      id: 'neon',
      name: 'Neon DB',
      status: persistence?.neonConnected
        ? 'ok'
        : persistence?.lastError
          ? 'error'
          : 'unconfigured',
      statusLabel: persistence?.neonConnected
        ? 'Connected'
        : persistence?.mode === 'json'
          ? 'JSON Fallback'
          : 'In-Memory',
      metaText: persistence?.pgvectorEnabled
        ? 'pgvector ready'
        : 'Relational store',
      details: persistence
        ? {
            mode: persistence.mode,
            pgvectorEnabled: persistence.pgvectorEnabled,
            embeddingsEnabled: persistence.embeddingsEnabled,
            memoryTurns: persistence.counts.memoryTurns,
          }
        : undefined,
      error: persistence?.lastError ?? undefined,
    },
    {
      id: 'model',
      name: 'Model AI',
      status: model?.status ?? 'unconfigured',
      statusLabel:
        model?.status === 'ok'
          ? 'Connected'
          : model?.status === 'error'
            ? 'Provider Error'
            : 'Deterministic',
      metaText:
        typeof model?.details?.modelName === 'string'
          ? model.details.modelName
          : model?.service ?? 'Fallback',
      latencyMs: model?.latencyMs,
      details: model?.details,
      error: model?.error,
    },
    {
      id: 'inspector',
      name: 'Inspector',
      status: 'ok',
      statusLabel: 'Connected',
      metaText: 'Dialogue & 6-point eval',
    },
  ];
}
