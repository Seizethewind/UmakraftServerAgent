import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  Sparkles,
} from 'lucide-react';
import type {
  EmbeddingProbeReport,
  PersistenceCounts,
  PersistenceStatusData,
} from '../types/persistence.ts';

interface NeonDbPanelProps {
  status: PersistenceStatusData | null;
  loading: boolean;
  error: string;
  embeddingProbe: EmbeddingProbeReport | null;
  probingEmbedding: boolean;
  exporting: boolean;
  onProbeEmbedding: () => void;
  onExport: () => void;
}

const STORE_METRICS: ReadonlyArray<{
  key: keyof PersistenceCounts;
  label: string;
}> = [
  {key: 'memoryTurns', label: 'Turns'},
  {key: 'memoryFacts', label: 'Facts'},
  {key: 'dialogueStates', label: 'Dialogue'},
  {key: 'knowledgeEntries', label: 'Knowledge'},
  {key: 'learningPreferences', label: 'Preferences'},
  {key: 'feedbackEntries', label: 'Feedback'},
  {key: 'conversationEvaluations', label: 'Evals'},
  {key: 'tasks', label: 'Tasks'},
  {key: 'personalityProfiles', label: 'Profiles'},
  {key: 'mcpServers', label: 'MCP'},
  {key: 'memberRoster', label: 'Roster'},
  {key: 'unverifiedDocs', label: 'Unverified'},
  {key: 'projectBlueprints', label: 'Blueprints'},
  {key: 'projectMemoryEntries', label: 'Project Mem'},
];

export function NeonDbPanel({
  status,
  loading,
  error,
  embeddingProbe,
  probingEmbedding,
  exporting,
  onProbeEmbedding,
  onExport,
}: NeonDbPanelProps) {
  const modeLabel =
    status?.mode === 'neon'
      ? 'Neon Postgres'
      : status?.mode === 'json'
        ? 'JSON Fallback'
        : 'In-Memory';

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-800 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-slate-950">
            <Database className="h-6 w-6 text-emerald-400" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              {status?.neonConnected ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
              )}
              <h2 className="text-base font-semibold text-slate-100">
                {status?.neonConnected ? 'Connected to Neon Postgres' : modeLabel}
              </h2>
            </div>
            <p className="text-xs font-mono text-slate-400 tabular-nums">
              {status
                ? `${status.pgvectorEnabled ? 'pgvector active' : 'pgvector inactive'} · ${
                    status.cryptoConfigured ? 'Custom cipher' : 'Ephemeral cipher'
                  }`
                : 'Checking Neon status...'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onProbeEmbedding}
            disabled={probingEmbedding}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 text-sm font-medium text-slate-100 transition-colors hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="h-4 w-4 text-blue-400" aria-hidden="true" />
            <span>{probingEmbedding ? 'Testing...' : 'Test Embedding'}</span>
          </button>
          <button
            type="button"
            onClick={onExport}
            disabled={exporting || loading}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{exporting ? 'Exporting...' : 'Export Backup'}</span>
          </button>
        </div>
      </div>

      {(error || status?.lastError) && (
        <div className="flex items-center gap-2 rounded-xl border border-red-900/60 bg-red-950/40 px-3.5 py-2.5 text-xs font-medium text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error || status?.lastError}</span>
        </div>
      )}

      {embeddingProbe && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950 px-4 py-3 text-xs">
          <div className="flex items-center gap-2 font-medium">
            {embeddingProbe.ok ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
                <span className="text-slate-100">
                  Embedding ready · <span className="font-mono text-slate-300">{embeddingProbe.model}</span>
                </span>
              </>
            ) : (
              <>
                <AlertCircle className="h-4 w-4 text-red-400 shrink-0" aria-hidden="true" />
                <span className="text-red-300">
                  {embeddingProbe.error ?? `Embedding check failed (${embeddingProbe.model})`}
                </span>
              </>
            )}
          </div>
          <span className="font-mono text-slate-400 tabular-nums">
            {embeddingProbe.ok
              ? `${embeddingProbe.provider} · ${embeddingProbe.dimensions}d · ${embeddingProbe.latencyMs}ms`
              : `${embeddingProbe.provider} · ${embeddingProbe.latencyMs}ms`}
          </span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {STORE_METRICS.map((item) => (
          <div
            key={item.key}
            className="rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-3"
          >
            <div className="text-xs font-medium text-slate-400">{item.label}</div>
            <div className="mt-1 font-mono text-xl font-semibold text-slate-100 tabular-nums">
              {loading && !status ? '--' : (status?.counts[item.key] ?? 0)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
