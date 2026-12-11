import {Trash2} from 'lucide-react';
import type {
  MemoryCategory,
  ProjectMemoryEntry,
  UnifiedFactItem,
  UnifiedSummaryItem,
  WorkspaceOption,
} from '../types/memory.ts';
import {UnifiedMemoryComposer} from './UnifiedMemoryComposer.tsx';

interface UnifiedMemoryListPanelProps {
  workspaceId: string;
  workspaces: WorkspaceOption[];
  projectEntries: ProjectMemoryEntry[];
  facts: UnifiedFactItem[];
  summaries: UnifiedSummaryItem[];
  loading: boolean;
  saving: boolean;
  onAddEntry: (input: {
    projectId: string; category: MemoryCategory; title: string; summary: string; verifiedOutcome?: string;
  }) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onSaveFact: (key: string, value: string, category: MemoryCategory, projectId: string) => Promise<void>;
  onDeleteFact: (key: string) => Promise<void>;
}

const CATEGORY_LABELS: Record<MemoryCategory, string> = {
  telegram: 'Telegram',
  discord: 'Discord',
  coding_agent: 'Coding Agent',
  webchat: 'WebChat',
  project: 'Project',
};

export function UnifiedMemoryListPanel(props: UnifiedMemoryListPanelProps) {
  const {workspaceId, workspaces, projectEntries, facts, summaries, loading, saving, onAddEntry, onDeleteEntry, onSaveFact, onDeleteFact} = props;

  return (
    <div className="space-y-6">
      <UnifiedMemoryComposer
        workspaceId={workspaceId}
        workspaces={workspaces}
        projectEntryCount={projectEntries.length}
        factCount={facts.length}
        summaryCount={summaries.length}
        saving={saving}
        onAddEntry={onAddEntry}
        onSaveFact={onSaveFact}
      />
      <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden">
        <div className="border-b border-slate-800 px-5 py-3 text-sm font-semibold text-slate-100">
          Project &amp; Coding Agent Memory
        </div>
        {loading && projectEntries.length === 0 ? (
          <div className="p-5 space-y-2">
            <div className="h-10 rounded-lg bg-slate-950/70 animate-pulse" />
            <div className="h-10 rounded-lg bg-slate-950/70 animate-pulse" />
          </div>
        ) : projectEntries.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            No project or coding agent entries match this filter yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-800">
            {projectEntries.map((entry) => (
              <div key={entry.id} className="flex items-start justify-between gap-4 px-5 py-3.5 hover:bg-slate-800/30">
                <div className="space-y-1 min-w-0">
                  <div className="text-sm font-medium text-slate-100">{entry.title}</div>
                  <p className="text-xs text-slate-300 leading-relaxed break-words">{entry.summary}</p>
                  {entry.verifiedOutcome && (
                    <p className="text-xs text-emerald-400">{entry.verifiedOutcome}</p>
                  )}
                  <div className="text-xs text-slate-500">
                    <span>{CATEGORY_LABELS[entry.category]}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="font-mono">{entry.projectId}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{entry.updatedAt.slice(0, 10)}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void onDeleteEntry(entry.id)}
                  aria-label={`Delete project entry ${entry.title}`}
                  className="p-1.5 text-slate-500 hover:text-red-400 shrink-0 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2 items-start">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden">
          <div className="border-b border-slate-800 px-5 py-3 text-sm font-semibold text-slate-100">Categorized Facts</div>
          {facts.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">No matching facts for this category.</div>
          ) : (
            <div className="divide-y divide-slate-800 max-h-96 overflow-y-auto">
              {facts.map((fact) => (
                <div key={fact.key} className="flex items-start justify-between gap-3 px-5 py-3 text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-mono font-semibold text-slate-200">{fact.key}</div>
                    <div className="text-slate-300 break-words">{fact.value}</div>
                    <div className="text-slate-500">
                      <span>{CATEGORY_LABELS[fact.category ?? 'project']}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-mono">{fact.projectId ?? 'default'}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{fact.updatedAt.slice(0, 10)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onDeleteFact(fact.key)}
                    aria-label={`Delete fact ${fact.key}`}
                    className="p-1 text-slate-500 hover:text-red-400 shrink-0 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden">
          <div className="border-b border-slate-800 px-5 py-3 text-sm font-semibold text-slate-100">Channel Rolling Summaries</div>
          {summaries.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">No rolling channel summaries recorded yet.</div>
          ) : (
            <div className="divide-y divide-slate-800 max-h-96 overflow-y-auto">
              {summaries.map((sum) => (
                <div key={sum.summaryKey} className="px-5 py-3 space-y-1 text-xs">
                  <p className="text-slate-200 leading-relaxed break-words">{sum.summaryText}</p>
                  <div className="text-slate-500">
                    <span>{CATEGORY_LABELS[sum.category ?? 'webchat']}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="font-mono">{sum.conversationId}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{sum.summarizedTurnCount} turns</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
