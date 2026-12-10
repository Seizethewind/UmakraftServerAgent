import {RefreshCw, SlidersHorizontal, Sparkles, X} from 'lucide-react';
import type {
  CompanionDrawerTab,
  MemoryFactItem,
  PersonalitySnapshot,
  RollingSummarySnapshot,
} from '../hooks/useCompanionDrawer.ts';
import {CompanionFactsTab} from './CompanionFactsTab.tsx';
import {CompanionTraitsTab} from './CompanionTraitsTab.tsx';

interface CompanionDrawerProps {
  open: boolean;
  activeTab: CompanionDrawerTab;
  loading: boolean;
  saving: boolean;
  error: string;
  summary: RollingSummarySnapshot | null;
  totalTurns: number;
  facts: MemoryFactItem[];
  personality: PersonalitySnapshot | null;
  onClose: () => void;
  onTabChange: (tab: CompanionDrawerTab) => void;
  onSummarizeNow: () => Promise<void>;
  onClearSummary: () => Promise<void>;
  onSaveFact: (key: string, value: string) => Promise<void>;
  onDeleteFact: (key: string) => Promise<void>;
  onUpdateTraits: (patch: Partial<PersonalitySnapshot>) => Promise<void>;
}

const TABS: ReadonlyArray<{id: CompanionDrawerTab; label: string}> = [
  {id: 'summary', label: 'Summary'},
  {id: 'facts', label: 'Facts'},
  {id: 'traits', label: 'Traits'},
];

export function CompanionDrawer(props: CompanionDrawerProps) {
  const {
    open, activeTab, loading, saving, error, summary, totalTurns, facts, personality,
    onClose, onTabChange, onSummarizeNow, onClearSummary, onSaveFact, onDeleteFact, onUpdateTraits,
  } = props;

  if (!open) return null;

  return (
    <aside
      aria-label="Companion memory and traits"
      className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900 p-4 space-y-4"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <SlidersHorizontal className="h-4 w-4 text-blue-400 shrink-0" aria-hidden="true" />
          <span>Memory &amp; Traits</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close memory and traits drawer"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800 cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div role="tablist" className="flex items-center gap-1.5">
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onTabChange(tab.id)}
              className={`min-h-[38px] flex-1 rounded-xl border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'border-blue-500 bg-blue-600/20 text-blue-200'
                  : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700 hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl border border-red-900/60 bg-red-950/50 px-3 py-2 text-xs text-red-300">
          {error}
        </div>
      )}

      {activeTab === 'summary' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400 tabular-nums">
            <span>Session turns: {totalTurns}</span>
            <span>Condensed: {summary?.summarizedTurnCount ?? 0}</span>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs leading-relaxed text-slate-200">
            {loading
              ? 'Loading memory summary...'
              : summary?.summaryText || 'No rolling summary yet. Overflow turns condense automatically after longer chats, or summarize manually below.'}
          </div>
          {summary?.updatedAt && (
            <p className="text-[11px] text-slate-500 tabular-nums">
              Updated {new Date(summary.updatedAt).toLocaleString()}
            </p>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void onSummarizeNow()}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{saving ? 'Working...' : 'Summarize Now'}</span>
            </button>
            <button
              type="button"
              disabled={saving || !summary}
              onClick={() => void onClearSummary()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs font-medium text-slate-300 hover:border-slate-700 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
          </div>
        </div>
      )}

      {activeTab === 'facts' && (
        <CompanionFactsTab
          facts={facts}
          saving={saving}
          onSaveFact={onSaveFact}
          onDeleteFact={onDeleteFact}
        />
      )}

      {activeTab === 'traits' && (
        <CompanionTraitsTab personality={personality} saving={saving} onSave={onUpdateTraits} />
      )}
    </aside>
  );
}
