import {useEffect, useState} from 'react';
import {Sparkles} from 'lucide-react';
import {
  EMOTE_CAP_PER_EMOTION,
  EMOTE_CATEGORIES,
  EMOTE_LABELS,
  type AiEmoteDraftItem,
  type AiGeneratorStatusData,
  type EmoteCategory,
} from '../types/agentProfile.ts';
import {AiEmoteDraftQueue} from './AiEmoteDraftQueue.tsx';

interface AiEmoteStudioProps {
  selectedEmotion: EmoteCategory;
  countsByEmotion: Record<EmoteCategory, number>;
  aiStatus: AiGeneratorStatusData | null;
  drafts: AiEmoteDraftItem[];
  generating: boolean;
  onGenerateSingle: (emotion: EmoteCategory, count: number, customCue?: string, modelOverride?: string) => Promise<boolean>;
  onGenerateBatch: (emotions: EmoteCategory[], modelOverride?: string) => Promise<boolean>;
  onApproveDraft: (draftId: string, editedLabel?: string) => Promise<boolean>;
  onApproveAllFit: () => Promise<void>;
  onUpdateDraftLabel: (draftId: string, label: string) => void;
  onDiscardDraft: (draftId: string) => void;
  onRegenerateDraft: (draftId: string, modelOverride?: string) => Promise<void>;
}

export function AiEmoteStudio(props: AiEmoteStudioProps) {
  const {selectedEmotion, countsByEmotion, aiStatus, drafts, generating} = props;
  const [mode, setMode] = useState<'single' | 'batch'>('single');
  const [count, setCount] = useState(1);
  const [customCue, setCustomCue] = useState('');
  const [modelOverride, setModelOverride] = useState('');
  const [batchEmotions, setBatchEmotions] = useState<EmoteCategory[]>(['happy', 'sad']);

  useEffect(() => {
    setCustomCue(aiStatus?.emotionCues?.[selectedEmotion] ?? '');
  }, [selectedEmotion, aiStatus]);

  const toggleBatchEmotion = (emotion: EmoteCategory) =>
    setBatchEmotions((prev) => (prev.includes(emotion) ? prev.filter((e) => e !== emotion) : [...prev, emotion]));

  const selectEmptyMoods = () => {
    const empties = EMOTE_CATEGORIES.filter((e) => (countsByEmotion[e] ?? 0) === 0);
    setBatchEmotions(empties.length > 0 ? empties : ['happy', 'sad', 'neutral']);
  };

  const configured = aiStatus?.configured ?? false;
  const anchorText =
    aiStatus?.anchorSource === 'custom'
      ? 'Custom Profile Anchor'
      : aiStatus?.anchorSource === 'default'
        ? 'Default Lily Artwork'
        : 'Visual Lock Text';

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">AI Emote Studio</h3>
          <p className="text-xs text-slate-400">
            Anchor: {anchorText} · Model: {modelOverride.trim() || aiStatus?.defaultModel || 'gpt-image-1'} via LLM_BASE_URL
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950 p-1">
          <button
            type="button" aria-pressed={mode === 'single'} onClick={() => setMode('single')}
            className={`min-h-[34px] rounded-lg px-3 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'single' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >Single Emotion</button>
          <button
            type="button" aria-pressed={mode === 'batch'} onClick={() => setMode('batch')}
            className={`min-h-[34px] rounded-lg px-3 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'batch' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >Batch Moods</button>
        </div>
      </div>

      {!configured && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-200">
          Configure LLM_BASE_URL and LLM_API_KEY (and optional LLM_IMAGE_MODEL) in environment settings to generate live previews.
        </div>
      )}

      {mode === 'single' ? (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_140px_200px]">
          <div className="space-y-1">
            <label htmlFor="ai-cue" className="block text-[11px] font-medium text-slate-300">
              Expression Cue ({EMOTE_LABELS[selectedEmotion]})
            </label>
            <input
              id="ai-cue" type="text" value={customCue} onChange={(e) => setCustomCue(e.target.value)}
              placeholder="Describe facial expression and pose..."
              className="min-h-[40px] w-full rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="ai-count" className="block text-[11px] font-medium text-slate-300">Variations</label>
            <select
              id="ai-count" value={count} onChange={(e) => setCount(Number(e.target.value))}
              className="min-h-[40px] w-full rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
            >
              <option value={1}>1 preview</option>
              <option value={2}>2 previews</option>
              <option value={3}>3 previews</option>
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="ai-model" className="block text-[11px] font-medium text-slate-300">Image Model (Optional)</label>
            <input
              id="ai-model" type="text" value={modelOverride} onChange={(e) => setModelOverride(e.target.value)}
              placeholder={aiStatus?.defaultModel || 'gpt-image-1'}
              className="min-h-[40px] w-full rounded-xl border border-slate-800 bg-slate-950 px-3 font-mono text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-300">Select moods to generate (1 preview each):</span>
            <div className="flex items-center gap-2">
              <button type="button" onClick={selectEmptyMoods}
                className="min-h-[32px] rounded-lg border border-slate-800 bg-slate-950 px-2.5 text-[11px] text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer">
                Select Empty Moods
              </button>
              <button type="button" onClick={() => setBatchEmotions([])}
                className="min-h-[32px] rounded-lg border border-slate-800 bg-slate-950 px-2.5 text-[11px] text-slate-400 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer">
                Clear
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {EMOTE_CATEGORIES.map((emotion) => {
              const checked = batchEmotions.includes(emotion);
              const used = countsByEmotion[emotion] ?? 0;
              return (
                <button
                  key={emotion} type="button" aria-pressed={checked} onClick={() => toggleBatchEmotion(emotion)}
                  className={`inline-flex min-h-[36px] items-center gap-2 rounded-xl border px-3 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                    checked ? 'border-blue-500 bg-blue-600/20 text-blue-200' : 'border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span>{EMOTE_LABELS[emotion]}</span>
                  <span className="font-mono text-[11px] tabular-nums text-slate-400">{used}/{EMOTE_CAP_PER_EMOTION}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        <button
          type="button"
          disabled={generating || !configured || (mode === 'batch' && batchEmotions.length === 0)}
          onClick={() => {
            if (mode === 'single') void props.onGenerateSingle(selectedEmotion, count, customCue, modelOverride || undefined);
            else void props.onGenerateBatch(batchEmotions, modelOverride || undefined);
          }}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>
            {generating
              ? 'Generating Previews...'
              : mode === 'single'
                ? `Generate ${count} ${EMOTE_LABELS[selectedEmotion]} Preview${count > 1 ? 's' : ''}`
                : `Generate Batch (${batchEmotions.length})`}
          </span>
        </button>
      </div>

      <AiEmoteDraftQueue
        drafts={drafts} countsByEmotion={countsByEmotion} generating={generating}
        onApproveDraft={props.onApproveDraft} onApproveAllFit={props.onApproveAllFit}
        onUpdateDraftLabel={props.onUpdateDraftLabel} onDiscardDraft={props.onDiscardDraft}
        onRegenerateDraft={(id) => props.onRegenerateDraft(id, modelOverride || undefined)}
      />
    </div>
  );
}
