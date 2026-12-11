import {useEffect, useState} from 'react';
import type {AvatarFrame} from '../types/agentProfile.ts';
import type {AgentProcessPayload, ChatTurnItem, ModelProviderItem, ProfileId, RolePermissionMode, TaskRoleItem, TaskRoleStateResponse} from '../types/conversation.ts';
import {putAgentProfile} from './agentProfileApi.ts';

const WEBCHAT_CHANNEL = 'http' as const;
const WEBCHAT_CONVERSATION_ID = `workspace-${WEBCHAT_CHANNEL}`;
interface PersistedTurnRow { userText: string; replyText: string; timestamp: string; }

export function useConversationSession() {
  const [profileId, setProfileId] = useState<ProfileId>('lily');
  const [autoSwapEnabled, setAutoSwapEnabled] = useState(true);
  const [permissionMode, setPermissionMode] = useState<RolePermissionMode>('auto');
  const [taskRoles, setTaskRoles] = useState<TaskRoleItem[]>([]);
  const [turns, setTurns] = useState<ChatTurnItem[]>([]);
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const [activeProviderId, setActiveProviderId] = useState('deterministic');
  const [providers, setProviders] = useState<ModelProviderItem[]>([]);
  const [feedbackStats, setFeedbackStats] = useState({positiveCount: 0, negativeCount: 0, totalEvaluations: 0});
  const [baseAvatarUrl, setBaseAvatarUrl] = useState<string | null>(null);
  const [avatarFrame, setAvatarFrame] = useState<AvatarFrame>('circle');

  async function refreshAssistantMeta() {
    try {
      const [statusRes, modelsRes, rolesRes, profileRes] = await Promise.all([
        fetch('/api/lilyai/status'),
        fetch('/api/lilyai/models'),
        fetch('/api/lilyai/roles/task'),
        fetch('/api/lilyai/agent-profile'),
      ]);
      if (statusRes.ok) {
        const s = (await statusRes.json()) as {
          data?: {activeProfileId?: ProfileId; autoSwapEnabled?: boolean; permissionMode?: RolePermissionMode; modelProvider?: string; learning?: {positiveCount: number; negativeCount: number; totalEvaluations: number}};
        };
        if (s.data?.activeProfileId) setProfileId(s.data.activeProfileId);
        if (typeof s.data?.autoSwapEnabled === 'boolean') setAutoSwapEnabled(s.data.autoSwapEnabled);
        if (s.data?.permissionMode) setPermissionMode(s.data.permissionMode);
        if (s.data?.modelProvider) setActiveProviderId(s.data.modelProvider);
        if (s.data?.learning) setFeedbackStats(s.data.learning);
      }
      if (modelsRes.ok) {
        const m = (await modelsRes.json()) as {data?: {providers: ModelProviderItem[]}};
        if (m.data?.providers) setProviders(m.data.providers);
      }
      if (rolesRes.ok) {
        const r = (await rolesRes.json()) as {data?: TaskRoleStateResponse};
        if (r.data) {
          setAutoSwapEnabled(r.data.autoSwapEnabled);
          if (r.data.permissionMode) setPermissionMode(r.data.permissionMode);
          setProfileId(r.data.activeProfileId);
          setTaskRoles(r.data.profiles);
        }
      }
      if (profileRes.ok) {
        const p = (await profileRes.json()) as {data?: {avatarUrl?: string | null; profile?: {avatarFrame?: AvatarFrame}}};
        if (p.data) {
          setBaseAvatarUrl(p.data.avatarUrl ?? null);
          if (p.data.profile?.avatarFrame) setAvatarFrame(p.data.profile.avatarFrame);
        }
      }
    } catch { /* Keep UI resilient while server boots */ }
  }

  async function hydrateRecentTurns() {
    try {
      const res = await fetch(`/api/lilyai/persistence/turns?conversationId=${encodeURIComponent(WEBCHAT_CONVERSATION_ID)}&limit=50`);
      if (!res.ok) return;
      const json = (await res.json()) as {data?: {turns?: PersistedTurnRow[]}};
      const rows = json.data?.turns;
      if (!Array.isArray(rows) || rows.length === 0) return;
      const ordered = [...rows].reverse();
      setTurns((prev) =>
        prev.length > 0 ? prev : ordered.map((row, index) => ({
          id: `hydrated-${row.timestamp}-${index}`,
          userText: row.userText, replyText: row.replyText,
          channel: WEBCHAT_CHANNEL, profileId: 'lily', modelProvider: 'persisted', timestamp: row.timestamp,
        })),
      );
    } catch { /* Ignore unavailable persistence endpoint */ }
  }

  useEffect(() => {
    void refreshAssistantMeta();
    void hydrateRecentTurns();
  }, []);

  async function toggleAutoSwap(enabled: boolean) {
    setChatError('');
    try {
      const res = await fetch('/api/lilyai/roles/task/auto', {
        method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({enabled}),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {data?: {autoSwapEnabled: boolean; activeProfileId: string}};
      setAutoSwapEnabled(json.data?.autoSwapEnabled ?? enabled);
      if (json.data?.activeProfileId) setProfileId(json.data.activeProfileId);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to update auto-swap.');
    }
  }

  async function togglePermissionMode(mode: RolePermissionMode) {
    setChatError('');
    try {
      const res = await fetch('/api/lilyai/roles/permission', {
        method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({mode}),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {data?: {permissionMode: RolePermissionMode}};
      setPermissionMode(json.data?.permissionMode ?? mode);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to update permission mode.');
    }
  }

  async function changeProfile(nextProfile: ProfileId) {
    setChatError('');
    try {
      const res = await fetch('/api/lilyai/personality/profile', {
        method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({profileId: nextProfile, pin: true}),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setProfileId(nextProfile);
      setAutoSwapEnabled(false);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to switch role.');
    }
  }

  async function sendMessage(text: string) {
    setSending(true);
    setChatError('');
    try {
      const res = await fetch('/api/lilyai/process', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({text, channel: WEBCHAT_CHANNEL, senderId: 'workspace-user', conversationId: WEBCHAT_CONVERSATION_ID}),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const {data: result} = (await res.json()) as {ok: boolean; data: AgentProcessPayload};
      setTurns((prev) => [
        ...prev,
        {
          id: `turn-${Date.now()}`, userText: text, replyText: result.response.replyText,
          channel: WEBCHAT_CHANNEL, profileId: result.trace.profileId, profileName: result.trace.profileName,
          autoSwapped: result.trace.autoSwapped, swapReason: result.trace.swapReason,
          modelProvider: result.trace.modelProvider, timestamp: new Date().toISOString(),
          conversation: result.trace.conversation, emoteUrl: result.trace.emoteUrl ?? null, emoteEmotion: result.trace.emoteEmotion,
          attachments: result.response.attachments, embed: result.response.embed,
        },
      ]);
      if (result.trace.avatarUrl !== undefined) setBaseAvatarUrl(result.trace.avatarUrl);
      void refreshAssistantMeta();
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to process message.');
    } finally {
      setSending(false);
    }
  }

  async function resetSession() {
    setChatError('');
    try { await fetch(`/api/lilyai/conversation/state/${WEBCHAT_CONVERSATION_ID}`, {method: 'DELETE'}); }
    finally { setTurns([]); }
  }

  async function toggleAvatarFrame() {
    const next: AvatarFrame = avatarFrame === 'circle' ? 'square' : 'circle';
    setAvatarFrame(next);
    try { await putAgentProfile({avatarFrame: next}); } catch { /* Keep UI responsive */ }
  }

  const lastTurn = turns[turns.length - 1];
  const latestEmotion = [...turns].reverse().find((t) => t.conversation?.emotion)?.conversation?.emotion ?? 'neutral';
  const latestPortraitUrl = lastTurn?.emoteUrl ?? baseAvatarUrl;

  return {
    profileId, autoSwapEnabled, permissionMode, taskRoles, turns, sending, chatError,
    activeProviderId, providers, feedbackStats, latestEmotion, latestPortraitUrl, avatarFrame,
    toggleAutoSwap, togglePermissionMode, changeProfile, sendMessage, resetSession, refreshAssistantMeta, toggleAvatarFrame,
  };
}
