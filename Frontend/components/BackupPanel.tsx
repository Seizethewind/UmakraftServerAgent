import {AlertCircle, Archive, Download} from 'lucide-react';
import type {PersistenceStatusData} from '../types/persistence.ts';

interface BackupPanelProps {
  status: PersistenceStatusData | null;
  exporting: boolean;
  lastExportAt: string | null;
  error: string;
  onExport: () => void;
}

function formatUtc(value: string | null | undefined, emptyLabel: string): string {
  if (!value) return emptyLabel;
  return `${value.slice(0, 19).replace('T', ' ')} UTC`;
}

export function BackupPanel({
  status,
  exporting,
  lastExportAt,
  error,
  onExport,
}: BackupPanelProps) {
  const driverLabel =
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
            <Archive className="h-6 w-6 text-blue-400" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-100">Snapshot Backup</h2>
            <p className="text-xs font-mono text-slate-400">
              Driver: {driverLabel}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onExport}
          disabled={exporting}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>{exporting ? 'Exporting...' : 'Export Snapshot'}</span>
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-900/60 bg-red-950/40 px-3.5 py-2.5 text-xs font-medium text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-3">
          <div className="text-xs font-medium text-slate-400">Active Driver</div>
          <div className="mt-1 font-mono text-sm font-semibold text-slate-100">
            {driverLabel}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-3">
          <div className="text-xs font-medium text-slate-400">Last Neon Sync</div>
          <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
            {formatUtc(status?.lastSyncAt, 'Not synced yet')}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-3">
          <div className="text-xs font-medium text-slate-400">Last Export</div>
          <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
            {formatUtc(lastExportAt, 'No export this session')}
          </div>
        </div>
      </div>
    </div>
  );
}
