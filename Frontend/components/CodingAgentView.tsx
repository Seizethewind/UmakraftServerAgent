import {useState, type FormEvent} from 'react';
import {AlertCircle, ArrowLeft, CheckCircle2, Code2, PlugZap, RefreshCw} from 'lucide-react';
import {useCodingAgent} from '../hooks/useCodingAgent.ts';
import {CodingAgentComposer} from './CodingAgentComposer.tsx';
import {CodingAgentStepFeed} from './CodingAgentStepFeed.tsx';

interface CodingAgentViewProps {
  onBack: () => void;
  onOpenMcpConfig: () => void;
}

export function CodingAgentView({onBack, onOpenMcpConfig}: CodingAgentViewProps) {
  const agent = useCodingAgent();
  const [objective, setObjective] = useState('');
  const [autoCheckpoint, setAutoCheckpoint] = useState(true);
  const [isolateBranch, setIsolateBranch] = useState(true);

  const selected = agent.workspaces.find((w) => w.serverId === agent.selectedId) ?? agent.workspaces[0];

  function handleRun(e: FormEvent) {
    e.preventDefault();
    if (!selected || !objective.trim()) return;
    void agent.runTask({
      serverId: selected.serverId,
      objective: objective.trim(),
      autoCheckpoint,
      isolateBranch,
    });
  }

  return (
    <section className="mx-auto max-w-6xl px-6 py-8 space-y-6">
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
            <Code2 className="h-7 w-7 text-blue-400 shrink-0" aria-hidden="true" />
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-50">Coding Agent</h1>
              <p className="text-xs text-slate-400">
                Autonomous MCP workspace coding with pre-edit checkpoints and agent branch isolation.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenMcpConfig}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3.5 text-xs font-medium text-slate-200 hover:border-slate-700 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PlugZap className="h-4 w-4 text-blue-400" aria-hidden="true" />
            <span>MCP Connections</span>
          </button>
          <button
            type="button"
            onClick={() => selected ? void agent.inspectWorkspace(selected.serverId) : void agent.loadWorkspaces()}
            disabled={agent.loading || agent.inspecting}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3.5 text-xs font-medium text-slate-200 hover:border-slate-700 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${agent.loading || agent.inspecting ? 'animate-spin text-blue-400' : 'text-slate-400'}`} />
            <span>Inspect</span>
          </button>
        </div>
      </div>

      {agent.error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-900/50 bg-red-950/40 px-4 py-3 text-xs text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{agent.error}</span>
        </div>
      )}
      {agent.notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-900/50 bg-emerald-950/30 px-4 py-3 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{agent.notice}</span>
        </div>
      )}

      {!agent.loading && agent.workspaces.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center space-y-4">
          <p className="text-sm text-slate-300">
            No MCP workspaces are connected yet. Add an MCP endpoint such as LilySandbox in Config to begin.
          </p>
          <button
            type="button"
            onClick={onOpenMcpConfig}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-500 whitespace-nowrap cursor-pointer"
          >
            <PlugZap className="h-4 w-4" aria-hidden="true" />
            <span>Open MCP Connections</span>
          </button>
        </div>
      ) : (
        <>
          <CodingAgentComposer
            workspaces={agent.workspaces}
            selected={selected}
            objective={objective}
            autoCheckpoint={autoCheckpoint}
            isolateBranch={isolateBranch}
            running={agent.running}
            rollingBack={agent.rollingBack}
            activeBranch={agent.activeBranch}
            activeCheckpointId={agent.activeCheckpointId}
            runResult={agent.runResult}
            onSelectWorkspace={(id) => {
              agent.setSelectedId(id);
              void agent.inspectWorkspace(id);
            }}
            onObjectiveChange={setObjective}
            onToggleCheckpoint={setAutoCheckpoint}
            onToggleBranch={setIsolateBranch}
            onRun={handleRun}
            onStop={agent.stopRun}
            onRollback={() => selected && agent.activeCheckpointId && void agent.rollback(selected.serverId, agent.activeCheckpointId)}
          />

          <div className="grid gap-6 lg:grid-cols-2 items-start">
            <CodingAgentStepFeed steps={agent.steps} running={agent.running} />

            <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden">
              <div className="border-b border-slate-800 px-5 py-3.5 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-100">Agent Summary & Workspace Snapshot</h2>
                {agent.inspection && (
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {agent.inspection.discoveredCount} tools ready
                  </span>
                )}
              </div>
              <div className="p-5 space-y-4">
                {agent.assistantText ? (
                  <pre className="font-sans text-sm leading-relaxed text-slate-200 whitespace-pre-wrap break-words">
                    {agent.assistantText}
                  </pre>
                ) : (
                  <p className="text-xs text-slate-400">
                    The agent summary and verification details will appear here as steps complete.
                  </p>
                )}

                {agent.inspection?.filesPreview && (
                  <div className="border-t border-slate-800 pt-4 space-y-2">
                    <div className="text-xs font-medium text-slate-400">Workspace Files Snapshot</div>
                    <pre className="max-h-56 overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-[11px] text-slate-300 whitespace-pre-wrap">
                      {agent.inspection.filesPreview}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
