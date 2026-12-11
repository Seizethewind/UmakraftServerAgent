import {useCallback, useEffect, useState} from 'react';
import {
  EMOTE_CATEGORIES,
  type AgentProfileData,
  type AiGeneratorStatusData,
  type EmoteCategory,
  type EmotePoolItem,
} from '../types/agentProfile.ts';
import {prepareImageUpload} from '../utils/imageUploadPrep.ts';
import {
  deleteAvatarToSvg,
  deleteEmoteItem,
  fetchAgentProfileSnapshot,
  postAvatarImage,
  postDefaultLilyAvatar,
  postEmoteItem,
  putAgentProfile,
} from './agentProfileApi.ts';
import {useAiEmoteDrafts} from './useAiEmoteDrafts.ts';

function emptyCounts(): Record<EmoteCategory, number> {
  return Object.fromEntries(EMOTE_CATEGORIES.map((e) => [e, 0])) as Record<EmoteCategory, number>;
}

export function useAgentProfile(onChanged?: () => void) {
  const [profile, setProfile] = useState<AgentProfileData | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [emotes, setEmotes] = useState<EmotePoolItem[]>([]);
  const [countsByEmotion, setCountsByEmotion] = useState<Record<EmoteCategory, number>>(emptyCounts);
  const [aiStatus, setAiStatus] = useState<AiGeneratorStatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setError('');
    try {
      const snap = await fetchAgentProfileSnapshot();
      if (snap.profileData) {
        setProfile(snap.profileData.profile);
        setAvatarUrl(snap.profileData.avatarUrl);
        setCountsByEmotion(snap.profileData.countsByEmotion);
      }
      if (snap.emoteData) {
        setEmotes(snap.emoteData.items);
        setCountsByEmotion(snap.emoteData.countsByEmotion);
      }
      if (snap.genStatus) setAiStatus(snap.genStatus);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Agent Profile.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function saveProfile(patch: Partial<AgentProfileData>): Promise<boolean> {
    setSaving(true);
    setError('');
    try {
      const data = await putAgentProfile(patch);
      setProfile(data.profile);
      setAvatarUrl(data.avatarUrl);
      setCountsByEmotion(data.countsByEmotion);
      onChanged?.();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Agent Profile.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function runAvatarMutation(action: () => Promise<void>, fallbackMsg: string): Promise<boolean> {
    setUploading(true);
    setError('');
    try {
      await action();
      onChanged?.();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : fallbackMsg);
      return false;
    } finally {
      setUploading(false);
    }
  }

  const uploadAvatar = (file: File) =>
    runAvatarMutation(async () => {
      const prep = await prepareImageUpload(file);
      const data = await postAvatarImage(prep.dataBase64, prep.mimeType);
      setProfile(data.profile);
      setAvatarUrl(data.avatarUrl);
    }, 'Failed to upload profile image.');

  const useDefaultAvatar = () =>
    runAvatarMutation(async () => {
      const data = await postDefaultLilyAvatar();
      setProfile(data.profile);
      setAvatarUrl(data.avatarUrl);
    }, 'Failed to restore default Lily artwork.');

  const clearAvatar = () =>
    runAvatarMutation(async () => {
      const data = await deleteAvatarToSvg();
      setProfile(data.profile);
      setAvatarUrl(null);
    }, 'Failed to switch to SVG portrait.');

  async function uploadEmote(emotion: EmoteCategory, file: File, label?: string): Promise<boolean> {
    setUploading(true);
    setError('');
    try {
      const prep = await prepareImageUpload(file);
      const saved = await postEmoteItem({
        emotion,
        label: label?.trim() || file.name.replace(/\.[^.]+$/, ''),
        dataBase64: prep.dataBase64,
        mimeType: prep.mimeType,
        source: 'upload',
      });
      const {countsByEmotion: nextCounts, ...item} = saved;
      setEmotes((prev) => [...prev, item]);
      setCountsByEmotion(nextCounts);
      onChanged?.();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload emote.');
      return false;
    } finally {
      setUploading(false);
    }
  }

  async function deleteEmote(id: string): Promise<boolean> {
    setError('');
    try {
      const nextCounts = await deleteEmoteItem(id);
      setEmotes((prev) => prev.filter((item) => item.id !== id));
      if (nextCounts) setCountsByEmotion(nextCounts);
      onChanged?.();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete emote.');
      return false;
    }
  }

  const aiDrafts = useAiEmoteDrafts({countsByEmotion, setEmotes, setCountsByEmotion, setError, onChanged});

  return {
    profile, avatarUrl, emotes, countsByEmotion, aiStatus,
    loading, saving, uploading, error,
    refresh, saveProfile, uploadAvatar, useDefaultAvatar, clearAvatar, uploadEmote, deleteEmote,
    ...aiDrafts,
  };
}
