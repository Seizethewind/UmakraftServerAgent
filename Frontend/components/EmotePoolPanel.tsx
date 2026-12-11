import {useRef, useState} from 'react';
import {Check, Copy, ImagePlus, Sparkles, Trash2} from 'lucide-react';
import {
  EMOTE_CAP_PER_EMOTION,
  EMOTE_CATEGORIES,
  EMOTE_LABELS,
  type AiEmoteDraftItem,
  type AiGeneratorStatusData,
  type EmoteCategory,
  type EmotePoolItem,
} from '../types/agentProfile.ts';
import {AiEmoteStudio} from './AiEmoteStudio.tsx';

interface EmotePoolPanelProps {
  emotes: EmotePoolItem[];
  countsByEmotion: Record<EmoteCategory, number>;
  aiStatus: AiGeneratorStatusData | null;
  drafts: AiEmoteDraftItem[];
  uploading: boolean;
  generating: boolean;
  onUploadEmote: (emotion: EmoteCategory, file: File, label?: string) => Promise<boolean>;
  onDeleteEmote: (id: string) => Promise<boolean>;
  onGenerateSingle: (emotion: EmoteCategory, count: number, customCue?: string, modelOverride?: string) => Promise<boolean>;
  onGenerateBatch: (emotions: EmoteCategory[], modelOverride?: string) => Promise<boolean>;
  onApproveDraft: (draftId: string, editedLabel?: string) => Promise<boolean>;
  onApproveAllFit: () => Promise<void>;
  onUpdateDraftLabel: (draftId: string, label: string) => void;
  onDiscardDraft: (draftId: string) => void;
  onRegenerateDraft: (draftId: string, modelOverride?: string) => Promise<void>;
}

const formatSize = (b: number) => b < 1024 ? `${b} B` : b < 1048576 ? `${Math.round(b / 1024)} KB` : `${(b / 1048576).toFixed(2)} MB`;

export function EmotePoolPanel(props: EmotePoolPanelProps) {
  const {emotes, countsByEmotion, aiStatus, drafts, uploading, generating} = props;
  const [selectedEmotion, setSelectedEmotion] = useState<EmoteCategory>('happy');
  const [labelInput, setLabelInput] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const visibleItems = emotes.filter((e) => e.emotion === selectedEmotion);
  const activeCount = countsByEmotion[selectedEmotion] ?? visibleItems.length;
  const isBucketFull = activeCount >= EMOTE_CAP_PER_EMOTION;
  const pickEndpoint = `${window.location.origin}/api/lilyai/agent-profile/emotes/pick?emotion=${selectedEmotion}`;

  function handleCopyEndpoint() {
    void navigator.clipboard?.writeText(pickEndpoint);
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 1800);
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Emotion Buckets (10 Max Per Emotion)</h2>
            <p className="text-xs text-slate-400">
              Lily randomly picks from the matching emotion bucket during replies and serves public read-only URLs for your website.
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-300">
            Total {emotes.length} / {EMOTE_CATEGORIES.length * EMOTE_CAP_PER_EMOTION}
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {EMOTE_CATEGORIES.map((emotion) => {
            const count = countsByEmotion[emotion] ?? 0;
            const active = selectedEmotion === emotion;
            return (
              <button
                key={emotion} type="button" aria-pressed={active} onClick={() => setSelectedEmotion(emotion)}
                className={`inline-flex min-h-[38px] items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'border-blue-500 bg-blue-600/20 text-blue-200' : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700 hover:bg-slate-800'
                }`}
              >
                <span>{EMOTE_LABELS[emotion]}</span>
                <span className="font-mono text-[11px] tabular-nums text-slate-400">{count}/{EMOTE_CAP_PER_EMOTION}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="text-xs font-medium text-slate-300">Public Website Pick Endpoint ({EMOTE_LABELS[selectedEmotion]})</div>
          <div className="truncate font-mono text-xs text-slate-400">{pickEndpoint}</div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button" aria-expanded={studioOpen} onClick={() => setStudioOpen((v) => !v)}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              studioOpen ? 'border-blue-500 bg-blue-600/20 text-blue-200' : 'border-slate-800 bg-slate-950 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-pink-300" aria-hidden="true" />
            <span>{studioOpen ? 'Hide AI Studio' : 'Generate with AI'}</span>
            {drafts.length > 0 && <span className="font-mono text-[11px] tabular-nums">({drafts.length})</span>}
          </button>
          <button
            type="button" onClick={handleCopyEndpoint}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedUrl ? <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
            <span>{copiedUrl ? 'Copied' : 'Copy URL'}</span>
          </button>
        </div>
      </div>

      {(studioOpen || drafts.length > 0) && (
        <AiEmoteStudio
          selectedEmotion={selectedEmotion} countsByEmotion={countsByEmotion} aiStatus={aiStatus}
          drafts={drafts} generating={generating}
          onGenerateSingle={props.onGenerateSingle} onGenerateBatch={props.onGenerateBatch}
          onApproveDraft={props.onApproveDraft} onApproveAllFit={props.onApproveAllFit}
          onUpdateDraftLabel={props.onUpdateDraftLabel} onDiscardDraft={props.onDiscardDraft}
          onRegenerateDraft={props.onRegenerateDraft}
        />
      )}

      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">{EMOTE_LABELS[selectedEmotion]} Pool</h3>
            <p className="font-mono text-xs tabular-nums text-slate-400">
              {activeCount} / {EMOTE_CAP_PER_EMOTION} slots used · PNG, JPEG, WebP, animated GIF (2 MB max)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text" value={labelInput} onChange={(e) => setLabelInput(e.target.value)}
              placeholder="Optional emote label" aria-label="Optional emote label"
              className="min-h-[40px] w-44 rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
            <input
              ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void props.onUploadEmote(selectedEmotion, file, labelInput).then((ok) => ok && setLabelInput(''));
                e.target.value = '';
              }}
            />
            <button
              type="button" disabled={uploading || isBucketFull} onClick={() => fileRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              <span>{uploading ? 'Uploading...' : isBucketFull ? 'Bucket Full (10/10)' : `Add ${EMOTE_LABELS[selectedEmotion]} Image`}</span>
            </button>
          </div>
        </div>

        {isBucketFull && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-200">
            This emotion already has {EMOTE_CAP_PER_EMOTION} images. Delete one below before adding another.
          </div>
        )}

        {visibleItems.length === 0 ? (
          <div className="flex min-h-[200px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-950/60 p-6 text-center">
            <ImagePlus className="h-8 w-8 text-slate-500" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-slate-200">No {EMOTE_LABELS[selectedEmotion]} images yet</p>
            <p className="mt-1 max-w-sm text-xs text-slate-400">
              Upload up to {EMOTE_CAP_PER_EMOTION} expressions or generate previews with AI anchored to Lily&apos;s portrait.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {visibleItems.map((item) => (
              <div key={item.id} className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                <div className="aspect-square w-full overflow-hidden bg-slate-900">
                  <img src={item.mediaUrl} alt={item.label} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                </div>
                <div className="flex items-center justify-between gap-2 p-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-slate-100">{item.label}</p>
                    <p className="font-mono text-[11px] tabular-nums text-slate-400">
                      {item.source === 'ai' ? 'AI' : 'Upload'} · {item.mimeType.replace('image/', '').toUpperCase()} · {formatSize(item.byteSize)}
                    </p>
                  </div>
                  <button
                    type="button" aria-label={`Delete ${item.label}`} onClick={() => void props.onDeleteEmote(item.id)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 text-slate-400 hover:border-red-500/40 hover:text-red-300 shrink-0 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
