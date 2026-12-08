import {useState} from 'react';
import type {UsageChartBucket, UsageChartPeriod} from '../types/monitor.ts';

interface MonitorUsageChartProps {
  series: Record<UsageChartPeriod, UsageChartBucket[]>;
}

const PERIOD_TABS: ReadonlyArray<{id: UsageChartPeriod; label: string; title: string}> = [
  {id: 'day', label: 'Day', title: 'By day · last 14 days'},
  {id: 'week', label: 'Week', title: 'By week · last 8 weeks'},
  {id: 'month', label: 'Month', title: 'By month · last 12 months'},
  {id: 'year', label: 'Year', title: 'By year · last 5 years'},
];

function formatAxisTick(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1000) return `${Math.round(value / 1000)}k`;
  return String(value);
}

export function MonitorUsageChart({series}: MonitorUsageChartProps) {
  const [period, setPeriod] = useState<UsageChartPeriod>('day');
  const [hovered, setHovered] = useState<UsageChartBucket | null>(null);
  const buckets = series[period] ?? [];
  const activeTab = PERIOD_TABS.find((t) => t.id === period) ?? PERIOD_TABS[0];

  const maxTotal = Math.max(
    10,
    ...buckets.map((b) => b.readTokens + b.writtenTokens),
  );
  const hasAnyCalls = buckets.some((b) => b.calls > 0);
  const ticks = [maxTotal, Math.round(maxTotal * 0.66), Math.round(maxTotal * 0.33), 0];

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1.5">
          <div className="text-sm font-semibold text-slate-100">{activeTab.title}</div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm bg-slate-300" aria-hidden="true" />
              <span>Read by model</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" aria-hidden="true" />
              <span>Written in replies</span>
            </span>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950 p-1">
          {PERIOD_TABS.map((tab) => {
            const active = tab.id === period;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setPeriod(tab.id);
                  setHovered(null);
                }}
                className={`min-h-[36px] rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border border-amber-500/70 bg-slate-800 text-amber-300'
                    : 'border border-transparent text-slate-400 hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {hovered && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-300 tabular-nums">
          <span>{hovered.key}</span>
          <span>
            {hovered.readTokens.toLocaleString()} read · {hovered.writtenTokens.toLocaleString()} written · {hovered.calls} calls
          </span>
        </div>
      )}

      {!hasAnyCalls ? (
        <div className="flex h-44 items-center justify-center rounded-xl border border-slate-800/80 bg-slate-950/60 px-4 text-center text-sm text-slate-400">
          No model calls recorded in this timeframe yet. Send a message in WebChat, Discord, or Telegram to see live bars.
        </div>
      ) : (
        <div className="flex gap-3 pt-2">
          <div className="flex h-44 flex-col justify-between pb-6 text-right font-mono text-[11px] text-slate-500 tabular-nums">
            {ticks.map((val, idx) => (
              <span key={`${val}-${idx}`}>{formatAxisTick(val)}</span>
            ))}
          </div>

          <div className="relative flex-1">
            <div className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between">
              {ticks.map((_, idx) => (
                <div key={idx} className="border-t border-slate-800/80 w-full" />
              ))}
            </div>

            <div className="relative flex h-44 items-end gap-1.5 sm:gap-2.5 pb-6">
              {buckets.map((bucket) => {
                const total = bucket.readTokens + bucket.writtenTokens;
                const readPct = total > 0 ? (bucket.readTokens / maxTotal) * 100 : 0;
                const writePct = total > 0 ? (bucket.writtenTokens / maxTotal) * 100 : 0;
                return (
                  <button
                    key={bucket.key}
                    type="button"
                    onMouseEnter={() => setHovered(bucket)}
                    onFocus={() => setHovered(bucket)}
                    onMouseLeave={() => setHovered(null)}
                    aria-label={`${bucket.key}: ${bucket.readTokens} read, ${bucket.writtenTokens} written`}
                    className="group relative flex h-full flex-1 flex-col items-center justify-end focus:outline-none cursor-pointer"
                  >
                    <div className="flex w-full max-w-[30px] flex-col justify-end h-full">
                      {writePct > 0 && (
                        <div
                          style={{height: `${Math.max(3, writePct)}%`}}
                          className="w-full rounded-t bg-amber-400 transition-opacity group-hover:opacity-90"
                        />
                      )}
                      {readPct > 0 && (
                        <div
                          style={{height: `${Math.max(3, readPct)}%`}}
                          className={`w-full bg-slate-300 transition-opacity group-hover:opacity-90 ${
                            writePct === 0 ? 'rounded-t' : ''
                          }`}
                        />
                      )}
                    </div>
                    <span className="absolute -bottom-6 font-mono text-[10px] text-slate-500 tabular-nums truncate max-w-full">
                      {bucket.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
