import {Check, RefreshCw, Trash2} from 'lucide-react';
import {
  EMOTE_CAP_PER_EMOTION,
  EMOTE_LABELS,
  type AiEmoteDraftItem,
  type EmoteCategory,
} from '../types/agentProfile.ts';

interface AiEmoteDraftQueueProps {
  drafts: AiEmoteDraftItem[];
  countsByEmotion: Record<EmoteCategory, number>;
  generating: boolean;
  onApproveDraft: (draftId: string, editedLabel?: string) => Promise<boolean>;
  onApproveAllFit: () => Promise<void>;
  onUpdateDraftLabel: (draftId: string, label: string) => void;
  onDiscardDraft: (draftId: string) => void;
  onRegenerateDraft: (draftId: string) => Promise<void>;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AiEmoteDraftQueue({
  drafts,
  countsByEmotion,
  generating,
  onApproveDraft,
  onApproveAllFit,
  onUpdateDraftLabel,
  onDiscardDraft,
  onRegenerateDraft,
}: AiEmoteDraftQueueProps) {
  if (drafts.length === 0 && !generating) return null;

  const fitCount = drafts.filter((d) => (countsByEmotion[d.emotion] ?? 0) < EMOTE_CAP_PER_EMOTION).length;

  return (
    <div className="space-y-3 border-t border-slate-800 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold text-slate-100">Pending Approval Queue</h4>
          <p className="text-[11px] text-slate-400">
            Review generated previews before saving into your capped 10-slot emotion buckets.
          </p>
        </div>
        {drafts.length > 1 && fitCount > 0 && (
          <button
            type="button"
            disabled={generating}
            onClick={() => void onApproveAllFit()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Approve All Fit ({fitCount})</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {generating && (
          <div className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-950 animate-pulse">
            <div className="aspect-square w-full bg-slate-900" />
            <div className="space-y-2 p-3">
              <div className="h-3.5 w-2/3 rounded bg-slate-800" />
              <div className="h-3 w-1/2 rounded bg-slate-800" />
            </div>
          </div>
        )}

        {drafts.map((draft) => {
          const used = countsByEmotion[draft.emotion] ?? 0;
          const bucketFull = used >= EMOTE_CAP_PER_EMOTION;
          return (
            <div key={draft.draftId} className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
              <div className="aspect-square w-full overflow-hidden bg-slate-900">
                <img
                  src={draft.dataUrl}
                  alt={`${draft.emotion} preview`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="space-y-2.5 p-3">
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span className="font-medium text-slate-200">{EMOTE_LABELS[draft.emotion]}</span>
                  <span className="font-mono tabular-nums">
                    {used}/{EMOTE_CAP_PER_EMOTION} · {formatSize(draft.byteSize)}
                  </span>
                </div>

                <input
                  type="text"
                  value={draft.label}
                  onChange={(e) => onUpdateDraftLabel(draft.draftId, e.target.value)}
                  aria-label="Draft emote label"
                  className="min-h-[36px] w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
                />

                {draft.error && <p className="text-[11px] text-red-300">{draft.error}</p>}
                {bucketFull && !draft.error && (
                  <p className="text-[11px] text-amber-300">Bucket full (10/10) · Delete an existing emote to save.</p>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={draft.saving || bucketFull}
                    onClick={() => void onApproveDraft(draft.draftId, draft.label)}
                    className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-2.5 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{draft.saving ? 'Saving...' : 'Approve & Save'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={generating || draft.saving}
                    aria-label="Regenerate preview"
                    onClick={() => void onRegenerateDraft(draft.draftId)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 text-slate-300 hover:bg-slate-800 disabled:opacity-50 shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={draft.saving}
                    aria-label="Discard preview"
                    onClick={() => onDiscardDraft(draft.draftId)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 text-slate-400 hover:border-red-500/40 hover:text-red-300 disabled:opacity-50 shrink-0 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
