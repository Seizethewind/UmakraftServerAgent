import {useState} from 'react';
import {AlertCircle, ArrowDown, ArrowUp, Check, Plus, RotateCcw, ShieldAlert, Trash2} from 'lucide-react';
import type {ModelHealthStatus, RouterResilienceConfig} from '../types/gateway.ts';
import {RouterHealthStrip} from './RouterHealthStrip.tsx';

interface RouterFailoverPanelProps {
  draft: RouterResilienceConfig | null;
  health: ModelHealthStatus[];
  primaryModel: string;
  loading: boolean;
  saving: boolean;
  dirty: boolean;
  notice: string;
  error: string;
  onAddModel: (modelId: string) => void;
  onRemoveModel: (modelId: string) => void;
  onMoveModel: (index: number, delta: -1 | 1) => void;
  onSetField: <K extends Exclude<keyof RouterResilienceConfig, 'fallbackModels'>>(key: K, value: number) => void;
  onSave: () => void;
  onResetHealth: () => void;
}

export function RouterFailoverPanel(props: RouterFailoverPanelProps) {
  const [newModel, setNewModel] = useState('');
  const {draft} = props;

  function submitNewModel(e: React.FormEvent) {
    e.preventDefault();
    if (!newModel.trim()) return;
    props.onAddModel(newModel);
    setNewModel('');
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <ShieldAlert className="h-5 w-5 text-blue-400 shrink-0" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-slate-100">Router Failover Chain</h2>
            <p className="text-xs text-slate-400">
              Primary: <span className="font-mono text-slate-200">{props.primaryModel || 'auto'}</span> ·
              Fails over strictly across configured OpenAI router backup models with partial-stream handoff.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={props.onResetHealth}
            disabled={props.saving || props.loading}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear Cooldowns</span>
          </button>
          <button
            type="button"
            onClick={props.onSave}
            disabled={!props.dirty || props.saving || props.loading}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{props.saving ? 'Saving...' : 'Save Failover'}</span>
          </button>
        </div>
      </div>

      {props.error && (
        <div className="flex items-center gap-2 border-b border-slate-800 bg-red-950/30 px-5 py-2.5 text-xs text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{props.error}</span>
        </div>
      )}
      {props.notice && (
        <div className="border-b border-slate-800 bg-emerald-950/20 px-5 py-2 text-xs text-emerald-300">{props.notice}</div>
      )}

      {props.loading && !draft ? (
        <div className="px-5 py-6 text-xs text-slate-400">Loading router failover rules...</div>
      ) : draft ? (
        <div className="divide-y divide-slate-800">
          <div className="px-5 py-4 space-y-3">
            <form onSubmit={submitNewModel} className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="text"
                value={newModel}
                onChange={(e) => setNewModel(e.target.value)}
                placeholder="Add OpenAI router backup model ID (e.g. qwen3-coder-plus)"
                className="flex-1 min-h-[40px] rounded-xl border border-slate-800 bg-slate-950 px-3 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-4 text-xs font-medium text-slate-100 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add Fallback</span>
              </button>
            </form>

            {draft.fallbackModels.length === 0 ? (
              <p className="text-xs text-slate-400">
                No router fallback models added yet. Add ordered model IDs above to survive timeouts or rate limits.
              </p>
            ) : (
              <div className="divide-y divide-slate-800/80 border-t border-slate-800">
                {draft.fallbackModels.map((modelId, idx) => (
                  <div key={modelId} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0 font-mono text-xs text-slate-100 truncate">
                      <span className="text-slate-500 mr-2 tabular-nums">#{idx + 1}</span>
                      {modelId}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => props.onMoveModel(idx, -1)}
                        disabled={idx === 0}
                        aria-label={`Move ${modelId} up`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => props.onMoveModel(idx, 1)}
                        disabled={idx === draft.fallbackModels.length - 1}
                        aria-label={`Move ${modelId} down`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => props.onRemoveModel(modelId)}
                        aria-label={`Remove ${modelId}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-red-400 hover:bg-red-950/50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 px-5 py-4 sm:grid-cols-4">
            <label className="space-y-1 text-xs text-slate-400">
              <span>Stall Watchdog (s)</span>
              <input
                type="number" min={5} max={120}
                value={Math.round(draft.stallTimeoutMs / 1000)}
                onChange={(e) => props.onSetField('stallTimeoutMs', Number(e.target.value) * 1000)}
                className="w-full min-h-[38px] rounded-xl border border-slate-800 bg-slate-950 px-3 font-mono text-xs tabular-nums text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </label>
            <label className="space-y-1 text-xs text-slate-400">
              <span>Request Timeout (s)</span>
              <input
                type="number" min={15} max={300}
                value={Math.round(draft.requestTimeoutMs / 1000)}
                onChange={(e) => props.onSetField('requestTimeoutMs', Number(e.target.value) * 1000)}
                className="w-full min-h-[38px] rounded-xl border border-slate-800 bg-slate-950 px-3 font-mono text-xs tabular-nums text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </label>
            <label className="space-y-1 text-xs text-slate-400">
              <span>Auto-Continuations</span>
              <input
                type="number" min={0} max={5}
                value={draft.maxContinuations}
                onChange={(e) => props.onSetField('maxContinuations', Number(e.target.value))}
                className="w-full min-h-[38px] rounded-xl border border-slate-800 bg-slate-950 px-3 font-mono text-xs tabular-nums text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </label>
            <label className="space-y-1 text-xs text-slate-400">
              <span>Tool Loop Cap</span>
              <input
                type="number" min={2} max={16}
                value={draft.maxToolRounds}
                onChange={(e) => props.onSetField('maxToolRounds', Number(e.target.value))}
                className="w-full min-h-[38px] rounded-xl border border-slate-800 bg-slate-950 px-3 font-mono text-xs tabular-nums text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </label>
          </div>

          <RouterHealthStrip health={props.health} />
        </div>
      ) : null}
    </div>
  );
}
