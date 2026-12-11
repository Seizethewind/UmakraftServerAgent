import {useState, type Dispatch, type SetStateAction} from 'react';
import {
  EMOTE_CAP_PER_EMOTION,
  type AiEmoteDraftItem,
  type EmoteCategory,
  type EmotePoolItem,
} from '../types/agentProfile.ts';
import {postEmoteItem, postGenerateEmotePreviews} from './agentProfileApi.ts';

interface UseAiEmoteDraftsDeps {
  countsByEmotion: Record<EmoteCategory, number>;
  setEmotes: Dispatch<SetStateAction<EmotePoolItem[]>>;
  setCountsByEmotion: Dispatch<SetStateAction<Record<EmoteCategory, number>>>;
  setError: (msg: string) => void;
  onChanged?: () => void;
}

export function useAiEmoteDrafts({
  countsByEmotion,
  setEmotes,
  setCountsByEmotion,
  setError,
  onChanged,
}: UseAiEmoteDraftsDeps) {
  const [drafts, setDrafts] = useState<AiEmoteDraftItem[]>([]);
  const [generating, setGenerating] = useState(false);

  async function runGenerate(body: {
    emotion?: EmoteCategory;
    emotions?: EmoteCategory[];
    count?: number;
    customCue?: string;
    modelOverride?: string;
  }): Promise<boolean> {
    setGenerating(true);
    setError('');
    try {
      const res = await postGenerateEmotePreviews(body);
      setDrafts((prev) => [...res.drafts, ...prev]);
      if (res.failures.length > 0) {
        setError(`Partial generation failure: ${res.failures.map((f) => `${f.emotion}: ${f.error}`).join(' · ')}`);
      }
      return res.drafts.length > 0;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI emote generation failed.');
      return false;
    } finally {
      setGenerating(false);
    }
  }

  async function approveDraft(draftId: string, editedLabel?: string): Promise<boolean> {
    const target = drafts.find((d) => d.draftId === draftId);
    if (!target || target.saving) return false;
    setDrafts((prev) => prev.map((d) => (d.draftId === draftId ? {...d, saving: true, error: undefined} : d)));
    try {
      const saved = await postEmoteItem({
        emotion: target.emotion,
        label: editedLabel?.trim() || target.label,
        dataBase64: target.dataBase64,
        mimeType: target.mimeType,
        source: 'ai',
      });
      const {countsByEmotion: nextCounts, ...item} = saved;
      setEmotes((prev) => [...prev, item]);
      setCountsByEmotion(nextCounts);
      setDrafts((prev) => prev.filter((d) => d.draftId !== draftId));
      onChanged?.();
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save draft.';
      setDrafts((prev) => prev.map((d) => (d.draftId === draftId ? {...d, saving: false, error: msg} : d)));
      return false;
    }
  }

  async function approveAllFitDrafts(): Promise<void> {
    const snapshot = {...countsByEmotion};
    for (const draft of [...drafts]) {
      if ((snapshot[draft.emotion] ?? 0) >= EMOTE_CAP_PER_EMOTION) continue;
      if (await approveDraft(draft.draftId)) {
        snapshot[draft.emotion] = (snapshot[draft.emotion] ?? 0) + 1;
      }
    }
  }

  async function regenerateDraft(draftId: string, modelOverride?: string): Promise<void> {
    const target = drafts.find((d) => d.draftId === draftId);
    if (!target) return;
    setGenerating(true);
    try {
      const res = await postGenerateEmotePreviews({emotion: target.emotion, count: 1, modelOverride});
      if (res.drafts[0]) {
        setDrafts((prev) => prev.map((d) => (d.draftId === draftId ? res.drafts[0] : d)));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to regenerate preview.');
    } finally {
      setGenerating(false);
    }
  }

  return {
    drafts,
    generating,
    generateSingle: (emotion: EmoteCategory, count: number, customCue?: string, modelOverride?: string) =>
      runGenerate({emotion, count, customCue, modelOverride}),
    generateBatch: (emotions: EmoteCategory[], modelOverride?: string) =>
      runGenerate({emotions, modelOverride}),
    approveDraft,
    approveAllFitDrafts,
    updateDraftLabel: (draftId: string, label: string) =>
      setDrafts((prev) => prev.map((d) => (d.draftId === draftId ? {...d, label} : d))),
    discardDraft: (draftId: string) => setDrafts((prev) => prev.filter((d) => d.draftId !== draftId)),
    regenerateDraft,
  };
}
