import type {RosterStats, RosterSyncReport} from '../types/roster.ts';

interface RosterSummaryBarProps {
  stats: RosterStats;
  syncReport: RosterSyncReport | null;
}

export function RosterSummaryBar({stats, syncReport}: RosterSummaryBarProps) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-3">
        <div className="text-xs font-medium text-slate-400">Total Members</div>
        <div className="mt-1 font-mono text-2xl font-semibold text-slate-100 tabular-nums">
          {stats.total}
        </div>
      </div>
      <div className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-3">
        <div className="text-xs font-medium text-slate-400">Linked Trainers</div>
        <div className="mt-1 font-mono text-2xl font-semibold text-emerald-400 tabular-nums">
          {stats.linked}
        </div>
      </div>
      <div className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-3">
        <div className="text-xs font-medium text-slate-400">Unlinked</div>
        <div className="mt-1 font-mono text-2xl font-semibold text-amber-400 tabular-nums">
          {stats.unlinked}
        </div>
      </div>
      <div className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-3">
        <div className="text-xs font-medium text-slate-400">Last 24h Sync</div>
        <div className="mt-1 font-mono text-xs font-medium text-slate-200 tabular-nums">
          {syncReport?.lastRunAt
            ? new Date(syncReport.lastRunAt).toLocaleString()
            : 'Pending first run'}
        </div>
      </div>
    </div>
  );
}
