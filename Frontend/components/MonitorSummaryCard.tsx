import type {UsageWindowSummary} from '../types/monitor.ts';

interface MonitorSummaryCardProps {
  title: string;
  windowData: UsageWindowSummary;
  highlight?: boolean;
}

export function MonitorSummaryCard({
  title,
  windowData,
  highlight = false,
}: MonitorSummaryCardProps) {
  return (
    <div
      className={`rounded-2xl border bg-slate-900 p-5 space-y-3 ${
        highlight ? 'border-amber-500/80' : 'border-slate-800'
      }`}
    >
      <div className="text-xs font-medium text-slate-400">{title}</div>
      <div className="font-mono text-2xl font-bold text-slate-50 tabular-nums">
        {windowData.totalTokens.toLocaleString()}
      </div>
      <div className="grid grid-cols-2 gap-3 pt-1">
        <div>
          <div className="text-[11px] text-slate-400">Read by model</div>
          <div className="font-mono text-sm font-semibold text-slate-200 tabular-nums">
            {windowData.readTokens.toLocaleString()}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-400">Written by model</div>
          <div className="font-mono text-sm font-semibold text-amber-300 tabular-nums">
            {windowData.writtenTokens.toLocaleString()}
          </div>
        </div>
      </div>
      <div className="pt-1 font-mono text-xs text-slate-400 tabular-nums">
        {windowData.calls.toLocaleString()} model {windowData.calls === 1 ? 'call' : 'calls'}
      </div>
    </div>
  );
}
