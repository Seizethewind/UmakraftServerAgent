import {useState} from 'react';
import {BookOpen, Search} from 'lucide-react';
import type {KnowledgeDocItem} from '../types/docs.ts';
import {DocsPublishedItem} from './DocsPublishedItem.tsx';

interface DocsPublishedListProps {
  entries: KnowledgeDocItem[];
  saving: boolean;
  onUpdate: (
    id: string,
    patch: {title?: string; content?: string; tags?: string[]},
  ) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}

export function DocsPublishedList({
  entries,
  saving,
  onUpdate,
  onDelete,
}: DocsPublishedListProps) {
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const filtered = needle
    ? entries.filter(
        (e) =>
          e.title.toLowerCase().includes(needle) ||
          e.source.toLowerCase().includes(needle) ||
          e.content.toLowerCase().includes(needle) ||
          e.tags.some((t) => t.toLowerCase().includes(needle)),
      )
    : entries;

  return (
    <div className="space-y-4">
      {entries.length > 0 && (
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter published Knowledge by title, tag, source, or text..."
            aria-label="Filter published knowledge documents"
            className="w-full rounded-xl border border-slate-800 bg-slate-900 py-2.5 pl-10 pr-4 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </div>
      )}

      <div className="rounded-2xl border border-slate-800 bg-slate-900 divide-y divide-slate-800">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
            <BookOpen className="h-9 w-9 text-slate-500" aria-hidden="true" />
            <p className="text-sm text-slate-300">
              {entries.length === 0
                ? 'No published Knowledge Base documents yet.'
                : 'No published documents match your filter.'}
            </p>
          </div>
        ) : (
          filtered.map((entry) => (
            <DocsPublishedItem
              key={entry.id}
              entry={entry}
              saving={saving}
              onUpdate={onUpdate}
              onDelete={onDelete}
            />
          ))
        )}
      </div>
    </div>
  );
}
