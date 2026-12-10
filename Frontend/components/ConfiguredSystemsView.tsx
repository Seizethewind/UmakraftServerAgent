import {useEffect, useState} from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Cpu,
  Database,
  MinusCircle,
  PlugZap,
  RefreshCw,
} from 'lucide-react';
import type {
  ConversationTraceSnapshot,
  ModelProviderItem,
} from '../types/conversation.ts';
import type {
  ConfiguredSystemId,
  ConfiguredSystemTile,
  ProbeStatus,
} from '../types/system.ts';
import {CrossedWrenchesIcon, DiscordMarkIcon, TelegramMarkIcon} from './AppIcons.tsx';
import {ConfiguredSystemDetail} from './ConfiguredSystemDetail.tsx';

interface ConfiguredSystemsViewProps {
  systems: ConfiguredSystemTile[];
  probing: boolean;
  pollingRunning: boolean;
  gatewayRunning: boolean;
  gatewayConnected: boolean;
  probeError: string;
  conversationTrace?: ConversationTraceSnapshot;
  activeProviderId: string;
  providers: ModelProviderItem[];
  feedbackStats: {positiveCount: number; negativeCount: number; totalEvaluations: number};
  initialSystemId?: ConfiguredSystemId;
  onBack: () => void;
  onRefresh: () => void;
  onTogglePolling: () => Promise<void>;
  onToggleGateway: () => Promise<void>;
  onSyncMcp: () => Promise<void>;
}

function SystemGlyph({id}: {id: ConfiguredSystemId}) {
  if (id === 'discord') return <DiscordMarkIcon className="h-10 w-10 text-indigo-400" />;
  if (id === 'telegram') return <TelegramMarkIcon className="h-10 w-10 text-sky-400" />;
  if (id === 'mcp') return <PlugZap className="h-10 w-10 text-blue-400 stroke-[1.75]" aria-hidden="true" />;
  if (id === 'neon') return <Database className="h-10 w-10 text-emerald-400 stroke-[1.75]" aria-hidden="true" />;
  if (id === 'model') return <Cpu className="h-10 w-10 text-violet-400 stroke-[1.75]" aria-hidden="true" />;
  return <Activity className="h-10 w-10 text-slate-200 stroke-[1.75]" aria-hidden="true" />;
}

function StatusRow({status, label}: {status: ProbeStatus; label: string}) {
  if (status === 'ok') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-400">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400">
      <MinusCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function ConfiguredSystemsView({
  systems,
  probing,
  pollingRunning,
  gatewayRunning,
  gatewayConnected,
  probeError,
  conversationTrace,
  activeProviderId,
  providers,
  feedbackStats,
  initialSystemId,
  onBack,
  onRefresh,
  onTogglePolling,
  onToggleGateway,
  onSyncMcp,
}: ConfiguredSystemsViewProps) {
  const [selectedId, setSelectedId] = useState<ConfiguredSystemId>(initialSystemId ?? 'discord');
  useEffect(() => {
    if (initialSystemId) setSelectedId(initialSystemId);
  }, [initialSystemId]);
  const selected = systems.find((s) => s.id === selectedId) ?? systems[0];

  return (
    <section className="mx-auto max-w-5xl px-6 py-8 space-y-8">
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
          <div className="flex items-center gap-3">
            <CrossedWrenchesIcon className="h-7 w-7 text-blue-400 shrink-0" />
            <h1 className="text-2xl font-bold tracking-tight text-slate-50">
              Configured Systems
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={probing}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${probing ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{probing ? 'Probing...' : 'Re-Probe'}</span>
        </button>
      </div>

      {probeError && (
        <div className="flex items-center gap-2 rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{probeError}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {systems.map((sys) => {
          const active = sys.id === selected.id;
          return (
            <button
              key={sys.id}
              type="button"
              onClick={() => setSelectedId(sys.id)}
              className={`group flex flex-col items-center gap-2.5 rounded-2xl border p-4 text-center transition-all duration-150 active:scale-[0.97] cursor-pointer ${
                active
                  ? 'border-blue-500 bg-slate-800/90 shadow-lg shadow-blue-950/20'
                  : 'border-slate-800 bg-slate-900 hover:border-slate-700 hover:bg-slate-800/60'
              }`}
            >
              <span className="flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-800 bg-slate-950/80">
                <SystemGlyph id={sys.id} />
              </span>
              <span className="text-sm font-semibold text-slate-100">{sys.name}</span>
              <StatusRow status={sys.status} label={sys.statusLabel} />
            </button>
          );
        })}
      </div>

      <ConfiguredSystemDetail
        system={selected}
        pollingRunning={pollingRunning}
        gatewayRunning={gatewayRunning}
        gatewayConnected={gatewayConnected}
        conversationTrace={conversationTrace}
        activeProviderId={activeProviderId}
        providers={providers}
        feedbackStats={feedbackStats}
        glyph={<SystemGlyph id={selected.id} />}
        statusIndicator={<StatusRow status={selected.status} label={selected.statusLabel} />}
        onTogglePolling={onTogglePolling}
        onToggleGateway={onToggleGateway}
        onSyncMcp={onSyncMcp}
        onMcpRefresh={onRefresh}
      />
    </section>
  );
}
