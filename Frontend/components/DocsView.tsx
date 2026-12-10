import {useState} from 'react';
import {AlertCircle, ArrowLeft, FileText, RefreshCw} from 'lucide-react';
import {useUnverifiedDocs} from '../hooks/useUnverifiedDocs.ts';
import {DocsPublishedList} from './DocsPublishedList.tsx';
import {DocsReviewEditor} from './DocsReviewEditor.tsx';
import {DocsUploadCard} from './DocsUploadCard.tsx';

interface DocsViewProps {
  onBack: () => void;
}

type DocsTab = 'unverified' | 'published';

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pending',
  rewriting: 'Rewriting',
  ready: 'Ready to verify',
  failed: 'Needs attention',
};

export function DocsView({onBack}: DocsViewProps) {
  const docsState = useUnverifiedDocs();
  const [tab, setTab] = useState<DocsTab>('unverified');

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
            <FileText className="h-7 w-7 text-amber-400 shrink-0" aria-hidden="true" />
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-50">
                Docs &amp; Knowledge Staging
              </h1>
              <p className="text-xs text-slate-400">
                Extract PDF/text to Neon staging · Auto-rewrite section by section · Verify to publish
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setTab('unverified')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                tab === 'unverified' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              Unverified Queue ({docsState.stats.total})
            </button>
            <button
              type="button"
              onClick={() => setTab('published')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                tab === 'published' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              Published Knowledge ({docsState.knowledgeDocs.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => void docsState.refresh(false)}
            disabled={docsState.loading}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${docsState.loading ? 'animate-spin text-blue-400' : 'text-slate-400'}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {label: 'Unverified Drafts', value: docsState.stats.total},
          {label: 'Rewriting Now', value: docsState.stats.rewriting},
          {label: 'Ready to Verify', value: docsState.stats.ready},
          {label: 'Published Docs', value: docsState.knowledgeDocs.length},
        ].map((metric) => (
          <div key={metric.label} className="rounded-2xl border border-slate-800 bg-slate-900 px-4 py-3.5">
            <div className="text-xs font-medium text-slate-400">{metric.label}</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-slate-100 tabular-nums">
              {metric.value}
            </div>
          </div>
        ))}
      </div>

      {docsState.error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-3 text-xs font-medium text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{docsState.error}</span>
        </div>
      )}

      {tab === 'unverified' ? (
        <div className="space-y-6">
          <DocsUploadCard uploading={docsState.uploading} onUpload={docsState.uploadFile} />

          {docsState.loading ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-12 rounded-xl bg-slate-800/60 animate-pulse" />
              ))}
            </div>
          ) : docsState.docs.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-slate-900 px-6 py-12 text-center">
              <FileText className="h-9 w-9 text-slate-500" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-200">No unverified documents in staging</p>
              <p className="text-xs text-slate-400">
                Upload a .pdf, .txt, or .md file above to extract its text and auto-rewrite it for review.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 lg:grid-cols-[310px_1fr]">
              <div className="rounded-2xl border border-slate-800 bg-slate-900 p-3 space-y-2 self-start">
                <div className="px-2 py-1 text-xs font-medium text-slate-400">Staged Drafts</div>
                {docsState.docs.map((item) => {
                  const active = item.id === docsState.selectedDoc?.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => docsState.setSelectedId(item.id)}
                      className={`w-full rounded-xl border px-3.5 py-3 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-blue-500/60 bg-blue-600/15'
                          : 'border-slate-800 bg-slate-950 hover:border-slate-700'
                      }`}
                    >
                      <div className="truncate text-sm font-semibold text-slate-100">{item.title}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] font-mono text-slate-400 tabular-nums">
                        <span>{item.sourceType}</span>
                        {item.pageCount !== null && <span>· {item.pageCount}p</span>}
                        <span>· {STATUS_LABEL[item.status] ?? item.status}</span>
                        {item.progress && (
                          <span>
                            · {item.progress.completed}/{item.progress.total}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {docsState.selectedDoc && (
                <DocsReviewEditor
                  doc={docsState.selectedDoc}
                  saving={docsState.saving}
                  onSave={docsState.updateDraft}
                  onReRewrite={docsState.reRewriteDraft}
                  onVerify={docsState.verifyDraft}
                  onDiscard={docsState.discardDraft}
                />
              )}
            </div>
          )}
        </div>
      ) : (
        <DocsPublishedList
          entries={docsState.knowledgeDocs}
          saving={docsState.saving}
          onUpdate={docsState.updatePublishedDoc}
          onDelete={docsState.deletePublishedDoc}
        />
      )}
    </section>
  );
}
