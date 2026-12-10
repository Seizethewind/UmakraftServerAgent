import {CheckCircle2, RefreshCw, Save, Trash2} from 'lucide-react';

interface DocsEditorActionsProps {
  saving: boolean;
  isRewriting: boolean;
  hasUnsaved: boolean;
  confirmDiscard: boolean;
  onSetConfirmDiscard: (next: boolean) => void;
  onReRewrite: () => void;
  onSave: () => void;
  onVerify: () => void;
  onDiscard: () => void;
}

export function DocsEditorActions({
  saving,
  isRewriting,
  hasUnsaved,
  confirmDiscard,
  onSetConfirmDiscard,
  onReRewrite,
  onSave,
  onVerify,
  onDiscard,
}: DocsEditorActionsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 shrink-0">
      <button
        type="button"
        disabled={saving || isRewriting}
        onClick={onReRewrite}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${isRewriting ? 'animate-spin' : ''}`} aria-hidden="true" />
        <span>Re-run AI Rewrite</span>
      </button>
      <button
        type="button"
        disabled={saving || isRewriting || !hasUnsaved}
        onClick={onSave}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Save className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
        <span>Save Draft</span>
      </button>
      <button
        type="button"
        disabled={saving || isRewriting}
        onClick={onVerify}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
        <span>Verify &amp; Publish</span>
      </button>
      {confirmDiscard ? (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={saving}
            onClick={onDiscard}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Confirm Discard
          </button>
          <button
            type="button"
            onClick={() => onSetConfirmDiscard(false)}
            className="inline-flex min-h-[40px] items-center rounded-xl border border-slate-700 bg-slate-800 px-2.5 text-xs text-slate-200 hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Cancel
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={saving}
          onClick={() => onSetConfirmDiscard(true)}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-900/60 bg-red-950/30 px-3 text-xs font-medium text-red-300 hover:bg-red-950/60 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Discard</span>
        </button>
      )}
    </div>
  );
}
