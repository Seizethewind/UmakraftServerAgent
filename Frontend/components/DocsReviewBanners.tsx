import {AlertCircle, AlertTriangle, Loader2} from 'lucide-react';
import type {UnverifiedDoc} from '../types/docs.ts';

interface DocsReviewBannersProps {
  doc: UnverifiedDoc;
  rewrittenText: string;
}

export function DocsReviewBanners({doc, rewrittenText}: DocsReviewBannersProps) {
  const isRewriting = doc.status === 'rewriting';
  return (
    <>
      {isRewriting && (
        <div className="rounded-xl border border-amber-900/50 bg-amber-950/30 p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-amber-200">
            <span className="inline-flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-amber-400" aria-hidden="true" />
              <span>
                Rewriting section{' '}
                {doc.progress ? `${doc.progress.completed} of ${doc.progress.total}` : '...'}
              </span>
            </span>
            {doc.progress && (
              <span className="font-mono tabular-nums">
                {Math.round((doc.progress.completed / Math.max(1, doc.progress.total)) * 100)}%
              </span>
            )}
          </div>
          <progress
            value={doc.progress?.completed ?? 0}
            max={Math.max(1, doc.progress?.total ?? 1)}
            className="h-2 w-full overflow-hidden rounded-lg [&::-webkit-progress-bar]:bg-slate-950 [&::-webkit-progress-value]:bg-amber-400 [&::-moz-progress-bar]:bg-amber-400"
          />
        </div>
      )}

      {doc.status === 'failed' && doc.errorMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-red-900/60 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{doc.errorMessage}</span>
        </div>
      )}

      {doc.status === 'ready' && doc.errorMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-900/60 bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          <span>{doc.errorMessage}</span>
        </div>
      )}

      {!isRewriting && !rewrittenText.trim() && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-900/60 bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          <span>
            Rewritten Markdown is empty — Verify &amp; Publish will store Raw Extracted Text as fallback.
          </span>
        </div>
      )}
    </>
  );
}
