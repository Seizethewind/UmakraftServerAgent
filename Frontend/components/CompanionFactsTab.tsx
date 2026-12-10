import {useState, type FormEvent} from 'react';
import {Bookmark, Trash2} from 'lucide-react';
import type {MemoryFactItem} from '../hooks/useCompanionDrawer.ts';

interface CompanionFactsTabProps {
  facts: MemoryFactItem[];
  saving: boolean;
  onSaveFact: (key: string, value: string) => Promise<void>;
  onDeleteFact: (key: string) => Promise<void>;
}

export function CompanionFactsTab({
  facts,
  saving,
  onSaveFact,
  onDeleteFact,
}: CompanionFactsTabProps) {
  const [factFilter, setFactFilter] = useState('');
  const [factKey, setFactKey] = useState('');
  const [factValue, setFactValue] = useState('');

  const filteredFacts = facts.filter((item) => {
    const q = factFilter.trim().toLowerCase();
    return !q || item.key.toLowerCase().includes(q) || item.value.toLowerCase().includes(q);
  });

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!factKey.trim() || !factValue.trim()) return;
    await onSaveFact(factKey, factValue);
    setFactKey('');
    setFactValue('');
  }

  return (
    <div className="space-y-3">
      <form onSubmit={handleSubmit} className="space-y-2 rounded-xl border border-slate-800 bg-slate-950 p-3">
        <input
          type="text"
          value={factKey}
          onChange={(e) => setFactKey(e.target.value)}
          placeholder="Fact key (e.g. favorite_uma)"
          aria-label="Fact key"
          className="min-h-[38px] w-full rounded-lg border border-slate-800 bg-slate-900 px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
        />
        <div className="flex gap-2">
          <input
            type="text"
            value={factValue}
            onChange={(e) => setFactValue(e.target.value)}
            placeholder="Fact value"
            aria-label="Fact value"
            className="min-h-[38px] flex-1 rounded-lg border border-slate-800 bg-slate-900 px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={saving || !factKey.trim() || !factValue.trim()}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Save</span>
          </button>
        </div>
      </form>

      <input
        type="search"
        value={factFilter}
        onChange={(e) => setFactFilter(e.target.value)}
        placeholder="Filter remembered facts..."
        aria-label="Filter facts"
        className="min-h-[38px] w-full rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
      />

      <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
        {filteredFacts.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-500">No matching memory facts.</p>
        ) : (
          filteredFacts.map((fact) => (
            <div
              key={fact.key}
              className="flex items-start justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs"
            >
              <button
                type="button"
                onClick={() => {
                  setFactKey(fact.key);
                  setFactValue(fact.value);
                }}
                className="flex-1 text-left cursor-pointer"
              >
                <div className="font-semibold text-slate-200">{fact.key}</div>
                <div className="mt-0.5 text-slate-400 break-words">{fact.value}</div>
              </button>
              <button
                type="button"
                aria-label={`Delete fact ${fact.key}`}
                onClick={() => void onDeleteFact(fact.key)}
                className="p-1 text-slate-500 hover:text-red-300 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
