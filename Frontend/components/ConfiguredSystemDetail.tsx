import {useState, type ReactNode} from 'react';
import type {
  ConversationTraceSnapshot,
  ModelProviderItem,
} from '../types/conversation.ts';
import type {ConfiguredSystemTile} from '../types/system.ts';
import {DialogueInspector} from './DialogueInspector.tsx';

interface ConfiguredSystemDetailProps {
  system: ConfiguredSystemTile;
  pollingRunning: boolean;
  gatewayRunning: boolean;
  gatewayConnected: boolean;
  conversationTrace?: ConversationTraceSnapshot;
  activeProviderId: string;
  providers: ModelProviderItem[];
  feedbackStats: {positiveCount: number; negativeCount: number; totalEvaluations: number};
  glyph: ReactNode;
  statusIndicator: ReactNode;
  onTogglePolling: () => Promise<void>;
  onToggleGateway: () => Promise<void>;
  onSyncMcp: () => Promise<void>;
}

export function ConfiguredSystemDetail({
  system,
  pollingRunning,
  gatewayRunning,
  gatewayConnected,
  conversationTrace,
  activeProviderId,
  providers,
  feedbackStats,
  glyph,
  statusIndicator,
  onTogglePolling,
  onToggleGateway,
  onSyncMcp,
}: ConfiguredSystemDetailProps) {
  const [busyAction, setBusyAction] = useState(false);
  const [actionError, setActionError] = useState('');

  if (system.id === 'inspector') {
    return (
      <DialogueInspector
        conversationTrace={conversationTrace}
        activeProviderId={activeProviderId}
        providers={providers}
        feedbackStats={feedbackStats}
      />
    );
  }

  async function runAction(fn: () => Promise<void>) {
    setBusyAction(true);
    setActionError('');
    try {
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyAction(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          {glyph}
          <div>
            <h2 className="text-lg font-semibold text-slate-100">{system.name}</h2>
            <p className="text-xs font-mono text-slate-400">{system.metaText}</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          {typeof system.latencyMs === 'number' && (
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {system.latencyMs} ms
            </span>
          )}
          {statusIndicator}
        </div>
      </div>

      {(system.error || actionError) && (
        <p className="rounded-xl border border-red-900/50 bg-red-950/40 px-4 py-2.5 text-xs text-red-300">
          {actionError || system.error}
        </p>
      )}

      {system.id === 'discord' && (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <span className="text-sm text-slate-300">
            Discord Gateway: {gatewayConnected ? 'Live' : gatewayRunning ? 'Connecting' : 'Stopped'}
          </span>
          <button
            type="button"
            disabled={busyAction}
            onClick={() => void runAction(onToggleGateway)}
            className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-700 bg-slate-800 px-4 text-sm font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
          >
            {busyAction ? 'Updating...' : gatewayRunning ? 'Stop Gateway' : 'Start Gateway'}
          </button>
        </div>
      )}

      {system.id === 'telegram' && (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <span className="text-sm text-slate-300">
            Telegram Long-Polling: {pollingRunning ? 'Active' : 'Stopped'}
          </span>
          <button
            type="button"
            disabled={busyAction}
            onClick={() => void runAction(onTogglePolling)}
            className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-700 bg-slate-800 px-4 text-sm font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
          >
            {busyAction ? 'Updating...' : pollingRunning ? 'Stop Polling' : 'Start Polling'}
          </button>
        </div>
      )}

      {system.id === 'mcp' && (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <span className="text-sm text-slate-300">
            Umakraft MCP Discovery Bridge
          </span>
          <button
            type="button"
            disabled={busyAction}
            onClick={() => void runAction(onSyncMcp)}
            className="inline-flex min-h-[44px] items-center rounded-xl bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
          >
            {busyAction ? 'Syncing...' : 'Sync MCP Tools'}
          </button>
        </div>
      )}

      {system.details && (
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4 text-xs">
          {Object.entries(system.details).map(([key, value]) => (
            <div key={key} className="space-y-1">
              <dt className="font-mono text-slate-400">{key}</dt>
              <dd className="font-mono text-slate-100 truncate">{String(value)}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
