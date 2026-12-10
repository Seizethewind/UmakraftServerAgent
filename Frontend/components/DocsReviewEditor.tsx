import {useEffect, useRef, useState} from 'react';
import type {UnverifiedDoc} from '../types/docs.ts';
import {DocsEditorActions} from './DocsEditorActions.tsx';
import {DocsReviewBanners} from './DocsReviewBanners.tsx';

interface DocsReviewEditorProps {
  doc: UnverifiedDoc;
  saving: boolean;
  onSave: (
    id: string,
    patch: {title?: string; rewrittenText?: string; tags?: string[]},
  ) => Promise<boolean>;
  onReRewrite: (id: string) => Promise<boolean>;
  onVerify: (
    id: string,
    override?: {title?: string; rewrittenText?: string; tags?: string[]},
  ) => Promise<boolean>;
  onDiscard: (id: string) => Promise<boolean>;
}

type ViewMode = 'rewritten' | 'split' | 'raw';

export function DocsReviewEditor({
  doc,
  saving,
  onSave,
  onReRewrite,
  onVerify,
  onDiscard,
}: DocsReviewEditorProps) {
  const [title, setTitle] = useState(doc.title);
  const [tagsText, setTagsText] = useState(doc.tags.join(', '));
  const [rewrittenText, setRewrittenText] = useState(doc.rewrittenText);
  const [viewMode, setViewMode] = useState<ViewMode>('rewritten');
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const loadedRef = useRef({
    id: doc.id,
    updatedAt: doc.updatedAt,
    title: doc.title,
    tags: doc.tags.join(','),
    rewrittenText: doc.rewrittenText,
  });

  const parsedTags = tagsText.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean);
  const hasUnsaved =
    title !== loadedRef.current.title ||
    rewrittenText !== loadedRef.current.rewrittenText ||
    parsedTags.join(',') !== loadedRef.current.tags;

  useEffect(() => {
    const switchedDoc = doc.id !== loadedRef.current.id;
    const serverUpdated = doc.updatedAt !== loadedRef.current.updatedAt;
    if (switchedDoc || (!hasUnsaved && serverUpdated)) {
      setTitle(doc.title);
      setTagsText(doc.tags.join(', '));
      setRewrittenText(doc.rewrittenText);
      if (switchedDoc) setConfirmDiscard(false);
      loadedRef.current = {
        id: doc.id,
        updatedAt: doc.updatedAt,
        title: doc.title,
        tags: doc.tags.join(','),
        rewrittenText: doc.rewrittenText,
      };
    }
  }, [doc.id, doc.updatedAt, doc.title, doc.tags, doc.rewrittenText, hasUnsaved]);

  const isRewriting = doc.status === 'rewriting';

  async function handleSave() {
    const ok = await onSave(doc.id, {title, rewrittenText, tags: parsedTags});
    if (ok) {
      loadedRef.current = {
        id: doc.id,
        updatedAt: doc.updatedAt,
        title,
        tags: parsedTags.join(','),
        rewrittenText,
      };
    }
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex-1 min-w-[240px] space-y-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Document title"
            className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2 text-base font-semibold text-slate-100 focus:border-blue-500 focus:outline-none"
          />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono text-slate-400 tabular-nums">
            <span>{doc.sourceType.toUpperCase()}</span>
            {doc.pageCount !== null && <span>· {doc.pageCount} pages</span>}
            <span>· {doc.originalFilename}</span>
            <span>· {doc.rawText.length.toLocaleString()} raw chars</span>
          </div>
        </div>

        <DocsEditorActions
          saving={saving}
          isRewriting={isRewriting}
          hasUnsaved={hasUnsaved}
          confirmDiscard={confirmDiscard}
          onSetConfirmDiscard={setConfirmDiscard}
          onReRewrite={() => void onReRewrite(doc.id)}
          onSave={() => void handleSave()}
          onVerify={() => void onVerify(doc.id, {title, rewrittenText, tags: parsedTags})}
          onDiscard={() => void onDiscard(doc.id)}
        />
      </div>

      <DocsReviewBanners doc={doc} rewrittenText={rewrittenText} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="text"
          value={tagsText}
          onChange={(e) => setTagsText(e.target.value)}
          placeholder="Tags (comma-separated)"
          aria-label="Document tags"
          className="flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
        />
        <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950 p-1 shrink-0">
          {(['rewritten', 'split', 'raw'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === mode ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {mode === 'split' ? 'Split Compare' : mode === 'raw' ? 'Raw Text' : 'Rewritten'}
            </button>
          ))}
        </div>
      </div>

      <div className={`grid gap-4 ${viewMode === 'split' ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
        {(viewMode === 'raw' || viewMode === 'split') && (
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-slate-400">Raw Extracted Text</div>
            <pre className="h-[420px] overflow-auto whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-slate-300">
              {doc.rawText}
            </pre>
          </div>
        )}
        {(viewMode === 'rewritten' || viewMode === 'split') && (
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-slate-400">
              AI-Rewritten Markdown (Editable before publishing)
            </div>
            <textarea
              value={rewrittenText}
              onChange={(e) => setRewrittenText(e.target.value)}
              disabled={isRewriting}
              placeholder={isRewriting ? 'Rewriting sections...' : 'Rewritten readable Markdown will appear here...'}
              className="h-[420px] w-full resize-y rounded-xl border border-slate-800 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none disabled:opacity-60"
            />
          </div>
        )}
      </div>
    </div>
  );
}
