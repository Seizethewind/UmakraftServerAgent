import {Activity, AlertCircle, CheckCircle2, RefreshCw} from 'lucide-react';
import type {HealthSnapshot} from '../types/system.ts';

interface HealthTilePanelProps {
  health: HealthSnapshot | null;
  probing: boolean;
  probeError: string;
  onRefresh: () => void;
}

export function HealthTilePanel({
  health,
  probing,
  probeError,
  onRefresh,
}: HealthTilePanelProps) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-800 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-slate-950">
            <Activity className="h-6 w-6 text-emerald-400" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              {health ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
              )}
              <h2 className="text-base font-semibold text-slate-100">Web Server Health</h2>
            </div>
            <p className="text-xs font-mono text-slate-400">GET /api/health</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={probing}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${probing ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{probing ? 'Checking...' : 'Check Server'}</span>
        </button>
      </div>

      {probeError && (
        <div className="flex items-center gap-2 rounded-xl border border-red-900/60 bg-red-950/40 px-3.5 py-2.5 text-xs font-medium text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{probeError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-3">
          <div className="text-xs font-medium text-slate-400">Service</div>
          <div className="mt-1 font-mono text-sm font-semibold text-slate-100">
            {health?.service ?? 'lilyai-router'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-3">
          <div className="text-xs font-medium text-slate-400">Runtime Mode</div>
          <div className="mt-1 font-mono text-sm font-semibold text-slate-100">
            {health ? `Healthy · ${health.mode}` : 'Pending probe'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-3">
          <div className="text-xs font-medium text-slate-400">Last Checked</div>
          <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
            {health ? `${health.timestamp.slice(0, 19).replace('T', ' ')} UTC` : '--'}
          </div>
        </div>
      </div>
    </div>
  );
}
