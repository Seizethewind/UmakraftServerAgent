import type {FormEvent} from 'react';
import {GitBranch, Play, RotateCcw, Square} from 'lucide-react';
import type {CodingAgentRunResult, CodingWorkspaceSummary} from '../types/codingAgent.ts';

interface CodingAgentComposerProps {
  workspaces: CodingWorkspaceSummary[];
  selected?: CodingWorkspaceSummary;
  objective: string;
  autoCheckpoint: boolean;
  isolateBranch: boolean;
  running: boolean;
  rollingBack: boolean;
  activeBranch: string | null;
  activeCheckpointId: string | null;
  runResult: CodingAgentRunResult | null;
  onSelectWorkspace: (id: string) => void;
  onObjectiveChange: (value: string) => void;
  onToggleCheckpoint: (checked: boolean) => void;
  onToggleBranch: (checked: boolean) => void;
  onRun: (e: FormEvent) => void;
  onStop: () => void;
  onRollback: () => void;
}

export function CodingAgentComposer(props: CodingAgentComposerProps) {
  const {
    workspaces, selected, objective, autoCheckpoint, isolateBranch,
    running, rollingBack, activeBranch, activeCheckpointId, runResult,
    onSelectWorkspace, onObjectiveChange, onToggleCheckpoint, onToggleBranch,
    onRun, onStop, onRollback,
  } = props;

  return (
    <form onSubmit={onRun} className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Target MCP Workspace"
            value={selected?.serverId ?? ''}
            onChange={(e) => onSelectWorkspace(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-800 bg-slate-950 px-3 text-sm font-medium text-slate-100 focus:border-blue-500 focus:outline-none"
          >
            {workspaces.map((ws) => (
              <option key={ws.serverId} value={ws.serverId}>
                {ws.serverName} ({ws.serverId})
              </option>
            ))}
          </select>
          {selected && (
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {selected.capabilityCount} capabilities
              {activeBranch ? ` · branch: ${activeBranch}` : ''}
              {activeCheckpointId ? ` · cp: ${activeCheckpointId}` : ''}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={autoCheckpoint} onChange={(e) => onToggleCheckpoint(e.target.checked)} className="rounded border-slate-700 bg-slate-950 accent-blue-600" />
            <span>Auto-checkpoint</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={isolateBranch} onChange={(e) => onToggleBranch(e.target.checked)} className="rounded border-slate-700 bg-slate-950 accent-blue-600" />
            <span className="inline-flex items-center gap-1"><GitBranch className="h-3.5 w-3.5 text-emerald-400" /><span>agent/* branch</span></span>
          </label>
        </div>
      </div>

      <textarea
        rows={3}
        required
        value={objective}
        onChange={(e) => onObjectiveChange(e.target.value)}
        placeholder="Describe the coding task (e.g., Inspect files, fix build errors, verify_workspace, and summarize changes)..."
        className="w-full rounded-xl border border-slate-800 bg-slate-950 px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {!running ? (
            <button
              type="submit"
              disabled={!selected}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>Run Coding Agent</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStop}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-medium text-white hover:bg-red-500 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Square className="h-4 w-4" aria-hidden="true" />
              <span>Stop Run</span>
            </button>
          )}

          {selected && activeCheckpointId && (
            <button
              type="button"
              disabled={running || rollingBack}
              onClick={onRollback}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-amber-700/60 bg-amber-950/30 px-4 text-xs font-medium text-amber-300 hover:bg-amber-950/60 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>{rollingBack ? 'Rolling Back...' : `Rollback (${activeCheckpointId})`}</span>
            </button>
          )}
        </div>

        {runResult && (
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {runResult.modelName} · {runResult.roundsUsed} rounds · {runResult.promptTokens + runResult.completionTokens} tokens
          </span>
        )}
      </div>
    </form>
  );
}
