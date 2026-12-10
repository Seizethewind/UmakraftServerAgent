import {useState} from 'react';
import {Check, Pencil, Trash2, X} from 'lucide-react';
import type {KnowledgeDocItem} from '../types/docs.ts';

interface DocsPublishedItemProps {
  entry: KnowledgeDocItem;
  saving: boolean;
  onUpdate: (
    id: string,
    patch: {title?: string; content?: string; tags?: string[]},
  ) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}

export function DocsPublishedItem({
  entry,
  saving,
  onUpdate,
  onDelete,
}: DocsPublishedItemProps) {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [title, setTitle] = useState(entry.title);
  const [tagsText, setTagsText] = useState(entry.tags.join(', '));
  const [content, setContent] = useState(entry.content);
  const [formError, setFormError] = useState('');

  function startEdit() {
    setTitle(entry.title);
    setTagsText(entry.tags.join(', '));
    setContent(entry.content);
    setFormError('');
    setConfirmDelete(false);
    setEditing(true);
  }

  async function handleSave() {
    if (!title.trim() || !content.trim()) {
      setFormError('Title and content cannot be empty.');
      return;
    }
    const tags = tagsText.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean);
    const ok = await onUpdate(entry.id, {title: title.trim(), content: content.trim(), tags});
    if (ok) {
      setFormError('');
      setEditing(false);
    }
  }

  if (editing) {
    return (
      <div className="p-5 space-y-3 bg-slate-950/40">
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Published document title"
            className="rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2 text-sm font-semibold text-slate-100 focus:border-blue-500 focus:outline-none"
          />
          <input
            type="text"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="Tags (comma-separated)"
            aria-label="Published document tags"
            className="rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </div>
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={10}
          aria-label="Published document content"
          className="w-full resize-y rounded-xl border border-slate-800 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-slate-100 focus:border-blue-500 focus:outline-none"
        />
        {formError && <p className="text-xs text-red-400">{formError}</p>}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => setEditing(false)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cancel</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Save &amp; Re-embed</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-5 space-y-2.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-[200px] flex-1">
          <h2 className="text-sm font-semibold text-slate-100">{entry.title}</h2>
          <div className="flex flex-wrap items-center gap-x-2 text-xs font-mono text-slate-400 tabular-nums">
            <span>{entry.source}</span>
            {entry.tags.length > 0 && <span>· {entry.tags.join(', ')}</span>}
            <span>· {entry.content.length.toLocaleString()} chars</span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={startEdit}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
            <span>Edit</span>
          </button>
          {confirmDelete ? (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={() => void onDelete(entry.id)}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Confirm Delete</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmDelete(false)}
                className="inline-flex min-h-[40px] items-center rounded-xl border border-slate-700 bg-slate-800 px-2.5 text-xs text-slate-200 hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => setConfirmDelete(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-900/60 bg-red-950/30 px-3 text-xs font-medium text-red-300 hover:bg-red-950/60 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Delete</span>
            </button>
          )}
        </div>
      </div>
      <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-300 line-clamp-5">
        {entry.content}
      </p>
    </div>
  );
}
