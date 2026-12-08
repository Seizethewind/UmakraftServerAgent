import {Activity, AlertCircle, ArrowLeft, CheckCircle2} from 'lucide-react';
import {useLiveMonitor} from '../hooks/useLiveMonitor.ts';
import {MonitorSummaryCard} from './MonitorSummaryCard.tsx';
import {MonitorUsageChart} from './MonitorUsageChart.tsx';

interface LiveMonitorViewProps {
  onBack: () => void;
}

function formatNum(value: number): string {
  return value.toLocaleString();
}

function formatHistoryDate(iso: string | null | undefined): string {
  if (!iso) return 'No calls yet';
  return `History since ${iso.slice(0, 10)}`;
}

export function LiveMonitorView({onBack}: LiveMonitorViewProps) {
  const {data, loading, error} = useLiveMonitor(2000);
  const live = data?.live;
  const last = live?.lastEvent ?? null;
  const summary = data?.summary;

  const totalLastTokens = last ? last.promptTokens + last.completionTokens : 0;
  const tokensPerSec =
    last && last.latencyMs > 0
      ? ((totalLastTokens / last.latencyMs) * 1000).toFixed(1)
      : '0.0';

  const statusText = live?.working ? 'Working' : 'Ready';
  const progressPct = live?.working ? 65 : last ? 100 : 0;

  return (
    <section className="mx-auto max-w-5xl px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to launcher"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-200 hover:border-slate-700 hover:bg-slate-800 cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              {live?.working ? (
                <Activity className="h-5 w-5 text-amber-400 shrink-0" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" aria-hidden="true" />
              )}
              <h1 className="text-xl font-bold tracking-tight text-slate-50">
                LilyAi · Live monitor
              </h1>
            </div>
            <p className="text-xs font-mono text-slate-400">
              {live ? `${live.providerId} · ${live.modelName}` : 'Connecting to monitor...'}
            </p>
          </div>
        </div>

        <span
          className={`text-sm font-medium ${
            live?.working ? 'text-amber-400' : 'text-emerald-400'
          }`}
        >
          {statusText}
        </span>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-3 text-xs font-medium text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
          <div>
            <div className="text-xs font-medium text-slate-400">Conversation Read</div>
            <div className="mt-1 font-mono text-3xl font-bold text-slate-50 tabular-nums">
              {loading && !data ? '--' : formatNum(last?.promptTokens ?? 0)}
            </div>
            <div className="mt-1 text-xs text-slate-400">
              {live?.working ? 'Generating reply' : last ? `Channel: ${last.channel}` : 'Idle'}
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-400">Throughput Speed</div>
            <div className="mt-1 font-mono text-3xl font-bold text-slate-50 tabular-nums">
              {loading && !data ? '--' : tokensPerSec}{' '}
              <span className="text-sm font-normal text-slate-400">tok/s</span>
            </div>
            <div className="mt-1 text-xs font-mono text-slate-400 tabular-nums">
              {last ? `${last.latencyMs}ms last call` : 'Waiting for call'}
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-400">Reply Written</div>
            <div className="mt-1 font-mono text-3xl font-bold text-slate-50 tabular-nums">
              {loading && !data ? '--' : formatNum(last?.completionTokens ?? 0)}
            </div>
            <div className="mt-1 text-xs text-slate-400">
              {data ? `Store: ${data.driver}` : 'Checking store'}
            </div>
          </div>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded bg-slate-800">
          <div
            style={{width: `${progressPct}%`}}
            className={`h-full transition-all duration-300 ${
              live?.working ? 'bg-amber-400' : 'bg-amber-400/90'
            }`}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-400 tabular-nums">
          <span>
            {last
              ? `Last turn: ${last.promptTokens} read · ${last.completionTokens} written`
              : 'No completed calls recorded yet'}
          </span>
          <span>
            {data ? `Updated ${data.updatedAt.slice(11, 19)} UTC` : 'Syncing...'}
          </span>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">Usage over time</h2>
            <p className="text-xs text-slate-400">
              Read = prompt tokens sent to LilyAi · Written = reply tokens returned.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {formatHistoryDate(summary?.historySince)}
          </span>
        </div>

        {summary && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <MonitorSummaryCard title="Lifetime" windowData={summary.windows.lifetime} />
            <MonitorSummaryCard title="Today" windowData={summary.windows.today} highlight />
            <MonitorSummaryCard title="This week" windowData={summary.windows.thisWeek} />
            <MonitorSummaryCard title="This month" windowData={summary.windows.thisMonth} />
            <MonitorSummaryCard title="This year" windowData={summary.windows.thisYear} />
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-3 text-xs text-slate-300">
        {live?.working
          ? `Working now (${live.activeCount} active request) on ${live.providerId} · ${live.modelName}.`
          : last
            ? `Last call completed in ${last.latencyMs}ms via ${last.channel}: ${formatNum(last.promptTokens)} read and ${formatNum(last.completionTokens)} written tokens.`
            : 'Ready and listening across WebChat, Discord, and Telegram. Exact router usage counts appear here after each turn.'}
      </div>

      {summary && <MonitorUsageChart series={summary.series} />}
    </section>
  );
}
