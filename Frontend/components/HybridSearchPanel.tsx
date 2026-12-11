import type {FormEvent} from 'react';
import {AlertCircle, CheckCircle2, Search, Sparkles, X} from 'lucide-react';
import type {
  EmbeddingProbeReport,
  HybridSearchHit,
  PersistenceDriverMode,
} from '../types/persistence.ts';

interface HybridSearchPanelProps {
  query: string;
  searching: boolean;
  searchMode: PersistenceDriverMode | null;
  hits: HybridSearchHit[];
  searchError: string;
  hasSearched: boolean;
  embeddingProbe: EmbeddingProbeReport | null;
  probingEmbedding: boolean;
  onQueryChange: (value: string) => void;
  onSearch: (query: string) => void;
  onProbeEmbedding: () => void;
}

export function HybridSearchPanel({
  query,
  searching,
  searchMode,
  hits,
  searchError,
  hasSearched,
  embeddingProbe,
  probingEmbedding,
  onQueryChange,
  onSearch,
  onProbeEmbedding,
}: HybridSearchPanelProps) {
  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    onSearch(query);
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-5">
      <div className="flex flex-col gap-3 border-b border-slate-800 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-slate-950">
            <Search className="h-6 w-6 text-violet-400" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-100">
              Hybrid Search &amp; Embeddings
            </h2>
            {embeddingProbe ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {embeddingProbe.ok ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5 text-red-400 shrink-0" aria-hidden="true" />
                )}
                <span className={embeddingProbe.ok ? 'text-emerald-400 font-medium' : 'text-red-400 font-medium'}>
                  {embeddingProbe.ok ? 'Embedding Ready' : embeddingProbe.error ?? 'Embedding Error'}
                </span>
                <span className="font-mono text-slate-400 tabular-nums">
                  {embeddingProbe.provider} · {embeddingProbe.model} · {embeddingProbe.dimensions}d · {embeddingProbe.latencyMs}ms
                </span>
              </div>
            ) : (
              <p className="text-xs font-mono text-slate-400">Checking router embedding model...</p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onProbeEmbedding}
          disabled={probingEmbedding}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>{probingEmbedding ? 'Testing...' : 'Test Embedding'}</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search saved facts, notes, or documentation..."
            aria-label="Search memory and knowledge"
            className="min-h-[44px] w-full rounded-xl border border-slate-800 bg-slate-950 py-2 pl-9 pr-9 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                onQueryChange('');
                onSearch('');
              }}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={searching || !query.trim()}
          className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-100 transition-colors hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {searching ? 'Searching...' : 'Search Recall'}
        </button>
      </form>

      {searchMode && hasSearched && (
        <div className="text-xs font-mono text-slate-400 tabular-nums">
          Mode: {searchMode} · {hits.length} matches
        </div>
      )}

      {searchError && <p className="text-xs font-medium text-red-400">{searchError}</p>}

      {!searching && hasSearched && hits.length === 0 && !searchError && (
        <p className="text-sm text-slate-400">
          No matching memory facts or knowledge documents found for "{query}".
        </p>
      )}

      {hits.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-800">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-950 text-xs font-medium text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Source &amp; Entry</th>
                <th className="px-4 py-2.5 text-right">Semantic</th>
                <th className="px-4 py-2.5 text-right">Keyword</th>
                <th className="px-4 py-2.5 text-right">Combined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {hits.map((hit) => (
                <tr key={`${hit.source}:${hit.id}`} className="hover:bg-slate-800/40">
                  <td className="px-4 py-2.5">
                    <div className="font-medium text-slate-100">{hit.title}</div>
                    <div className="text-xs text-slate-400 line-clamp-2">{hit.snippet}</div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {hit.source === 'project_memory' ? 'Project Memory' : hit.source === 'knowledge' ? 'Knowledge' : 'Memory Fact'}
                      {hit.category ? ` · ${hit.category}` : ''}
                      {hit.projectId ? ` · ${hit.projectId}` : ''} ·{' '}
                      <span className="font-mono tabular-nums">{hit.updatedAt.slice(0, 10)}</span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-300 tabular-nums">
                    {hit.semanticScore.toFixed(2)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-300 tabular-nums">
                    {hit.keywordScore.toFixed(2)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold text-slate-100 tabular-nums">
                    {hit.combinedScore.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
