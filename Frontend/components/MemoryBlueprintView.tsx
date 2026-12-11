import {useState} from 'react';
import {AlertCircle, ArrowLeft, CheckCircle2, Layers, RefreshCw, Search} from 'lucide-react';
import {useUnifiedMemory} from '../hooks/useUnifiedMemory.ts';
import type {MemoryCategoryFilter} from '../types/memory.ts';
import {BlueprintEditorPanel} from './BlueprintEditorPanel.tsx';
import {UnifiedMemoryListPanel} from './UnifiedMemoryListPanel.tsx';

interface MemoryBlueprintViewProps {
  onBack: () => void;
}

const CATEGORY_TABS: ReadonlyArray<{id: MemoryCategoryFilter; label: string}> = [
  {id: 'all', label: 'All'},
  {id: 'telegram', label: 'Telegram'},
  {id: 'discord', label: 'Discord'},
  {id: 'coding_agent', label: 'Coding Agent'},
  {id: 'project', label: 'Project'},
];

export function MemoryBlueprintView({onBack}: MemoryBlueprintViewProps) {
  const mem = useUnifiedMemory();
  const [tab, setTab] = useState<'memory' | 'blueprint'>('memory');

  const workspaces = mem.data?.workspaces ?? [{projectId: 'default', label: 'Global Workspace (default)', source: 'default' as const}];
  const targetProjectId = mem.workspaceId === 'all' ? (workspaces[0]?.projectId ?? 'default') : mem.workspaceId;
  const activeBlueprint = mem.data?.blueprints.find((b) => b.projectId === targetProjectId);
  const stats = mem.data?.stats;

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
            <Layers className="h-7 w-7 text-blue-400 shrink-0" aria-hidden="true" />
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-50">Memory &amp; Blueprint</h1>
              <p className="text-xs text-slate-400">
                Unified categorized memory across Telegram, Discord, and Coding Agent with per-workspace Project Blueprints.
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void mem.refresh()}
          disabled={mem.loading}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3.5 text-xs font-medium text-slate-200 hover:border-slate-700 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${mem.loading ? 'animate-spin text-blue-400' : 'text-slate-400'}`} aria-hidden="true" />
          <span>{mem.loading ? 'Loading...' : 'Refresh'}</span>
        </button>
      </div>

      {mem.error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-900/50 bg-red-950/40 px-4 py-3 text-xs text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{mem.error}</span>
        </div>
      )}
      {mem.notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-900/50 bg-emerald-950/30 px-4 py-3 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{mem.notice}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-3">
          <div className="text-xs text-slate-400">Blueprints</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-100 tabular-nums">{stats?.totalBlueprints ?? 0}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-3">
          <div className="text-xs text-slate-400">Project Entries</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-100 tabular-nums">{stats?.totalProjectEntries ?? 0}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-3">
          <div className="text-xs text-slate-400">Categorized Facts</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-100 tabular-nums">{stats?.totalFacts ?? 0}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-3">
          <div className="text-xs text-slate-400">Pending Proposals</div>
          <div className="mt-1 font-mono text-xl font-semibold text-amber-300 tabular-nums">{stats?.pendingProposals ?? 0}</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-3">
        <div className="flex items-center gap-1 rounded-xl bg-slate-950 p-1">
          <button
            type="button"
            onClick={() => setTab('memory')}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'memory' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Unified Memory
          </button>
          <button
            type="button"
            onClick={() => setTab('blueprint')}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'blueprint' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Project Blueprint
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter workspace"
            value={mem.workspaceId}
            onChange={(e) => mem.setWorkspaceId(e.target.value)}
            className="min-h-[38px] rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
          >
            <option value="all">All Workspaces</option>
            {workspaces.map((w) => (
              <option key={w.projectId} value={w.projectId}>{w.label}</option>
            ))}
          </select>

          {tab === 'memory' && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" aria-hidden="true" />
              <input
                type="search"
                value={mem.query}
                onChange={(e) => mem.setQuery(e.target.value)}
                placeholder="Filter memories..."
                aria-label="Filter unified memories"
                className="min-h-[38px] rounded-xl border border-slate-800 bg-slate-950 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          )}
        </div>
      </div>

      {tab === 'memory' && (
        <>
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-slate-900 p-1 w-fit">
            {CATEGORY_TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => mem.setCategory(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mem.category === item.id ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <UnifiedMemoryListPanel
            workspaceId={mem.workspaceId}
            workspaces={workspaces}
            projectEntries={mem.data?.projectEntries ?? []}
            facts={mem.data?.facts ?? []}
            summaries={mem.data?.summaries ?? []}
            loading={mem.loading}
            saving={mem.saving}
            onAddEntry={mem.addProjectEntry}
            onDeleteEntry={mem.deleteProjectEntry}
            onSaveFact={mem.saveFact}
            onDeleteFact={mem.deleteFact}
          />
        </>
      )}

      {tab === 'blueprint' && (
        <BlueprintEditorPanel
          projectId={targetProjectId}
          workspaces={workspaces}
          blueprint={activeBlueprint}
          saving={mem.saving}
          onSelectProject={(pid) => mem.setWorkspaceId(pid)}
          onSave={mem.saveBlueprint}
          onResolveProposal={mem.resolveProposal}
        />
      )}
    </section>
  );
}
