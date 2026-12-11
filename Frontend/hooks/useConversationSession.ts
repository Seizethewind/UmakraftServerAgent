import {useEffect, useState} from 'react';
import type {
  AgentProcessPayload,
  ChatTurnItem,
  ModelProviderItem,
  ProfileId,
  TaskRoleItem,
  TaskRoleStateResponse,
} from '../types/conversation.ts';

const WEBCHAT_CHANNEL = 'http' as const;
const WEBCHAT_CONVERSATION_ID = `workspace-${WEBCHAT_CHANNEL}`;

interface PersistedTurnRow {
  userText: string;
  replyText: string;
  timestamp: string;
}

export function useConversationSession() {
  const [profileId, setProfileId] = useState<ProfileId>('lily');
  const [autoSwapEnabled, setAutoSwapEnabled] = useState(true);
  const [taskRoles, setTaskRoles] = useState<TaskRoleItem[]>([]);
  const [turns, setTurns] = useState<ChatTurnItem[]>([]);
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const [activeProviderId, setActiveProviderId] = useState('deterministic');
  const [providers, setProviders] = useState<ModelProviderItem[]>([]);
  const [feedbackStats, setFeedbackStats] = useState({positiveCount: 0, negativeCount: 0, totalEvaluations: 0});

  async function refreshAssistantMeta() {
    try {
      const [statusRes, modelsRes, rolesRes] = await Promise.all([
        fetch('/api/lilyai/status'),
        fetch('/api/lilyai/models'),
        fetch('/api/lilyai/roles/task'),
      ]);
      if (statusRes.ok) {
        const sJson = (await statusRes.json()) as {
          data?: {
            activeProfileId?: ProfileId;
            autoSwapEnabled?: boolean;
            modelProvider?: string;
            learning?: {positiveCount: number; negativeCount: number; totalEvaluations: number};
          };
        };
        if (sJson.data?.activeProfileId) setProfileId(sJson.data.activeProfileId);
        if (typeof sJson.data?.autoSwapEnabled === 'boolean') setAutoSwapEnabled(sJson.data.autoSwapEnabled);
        if (sJson.data?.modelProvider) setActiveProviderId(sJson.data.modelProvider);
        if (sJson.data?.learning) setFeedbackStats(sJson.data.learning);
      }
      if (modelsRes.ok) {
        const mJson = (await modelsRes.json()) as {data?: {providers: ModelProviderItem[]}};
        if (mJson.data?.providers) setProviders(mJson.data.providers);
      }
      if (rolesRes.ok) {
        const rJson = (await rolesRes.json()) as {data?: TaskRoleStateResponse};
        if (rJson.data) {
          setAutoSwapEnabled(rJson.data.autoSwapEnabled);
          setProfileId(rJson.data.activeProfileId);
          setTaskRoles(rJson.data.profiles);
        }
      }
    } catch {
      // Keep UI resilient while server boots
    }
  }

  async function hydrateRecentTurns() {
    try {
      const url = `/api/lilyai/persistence/turns?conversationId=${encodeURIComponent(WEBCHAT_CONVERSATION_ID)}&limit=50`;
      const res = await fetch(url);
      if (!res.ok) return;
      const json = (await res.json()) as {data?: {turns?: PersistedTurnRow[]}};
      const rows = json.data?.turns;
      if (!Array.isArray(rows) || rows.length === 0) return;

      const ordered = [...rows].reverse();
      setTurns((prev) =>
        prev.length > 0
          ? prev
          : ordered.map((row, index) => ({
              id: `hydrated-${row.timestamp}-${index}`,
              userText: row.userText,
              replyText: row.replyText,
              channel: WEBCHAT_CHANNEL,
              profileId: 'lily',
              modelProvider: 'persisted',
              timestamp: row.timestamp,
            })),
      );
    } catch {
      // Ignore unavailable persistence endpoint
    }
  }

  useEffect(() => {
    void refreshAssistantMeta();
    void hydrateRecentTurns();
  }, []);

  async function toggleAutoSwap(enabled: boolean) {
    setChatError('');
    try {
      const res = await fetch('/api/lilyai/roles/task/auto', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({enabled}),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {data?: {autoSwapEnabled: boolean; activeProfileId: string}};
      setAutoSwapEnabled(json.data?.autoSwapEnabled ?? enabled);
      if (json.data?.activeProfileId) setProfileId(json.data.activeProfileId);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to update auto-swap.');
    }
  }

  async function changeProfile(nextProfile: ProfileId) {
    setChatError('');
    try {
      const res = await fetch('/api/lilyai/personality/profile', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({profileId: nextProfile, pin: true}),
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
        body: JSON.stringify({
          text,
          channel: WEBCHAT_CHANNEL,
          senderId: 'workspace-user',
          conversationId: WEBCHAT_CONVERSATION_ID,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {ok: boolean; data: AgentProcessPayload};
      const result = json.data;
      setTurns((prev) => [
        ...prev,
        {
          id: `turn-${Date.now()}`,
          userText: text,
          replyText: result.response.replyText,
          channel: WEBCHAT_CHANNEL,
          profileId: result.trace.profileId,
          profileName: result.trace.profileName,
          autoSwapped: result.trace.autoSwapped,
          swapReason: result.trace.swapReason,
          modelProvider: result.trace.modelProvider,
          timestamp: new Date().toISOString(),
          conversation: result.trace.conversation,
        },
      ]);
      void refreshAssistantMeta();
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to process message.');
    } finally {
      setSending(false);
    }
  }

  async function resetSession() {
    setChatError('');
    try {
      await fetch(`/api/lilyai/conversation/state/${WEBCHAT_CONVERSATION_ID}`, {method: 'DELETE'});
    } finally {
      setTurns([]);
    }
  }

  const latestEmotion = [...turns].reverse().find((t) => t.conversation?.emotion)?.conversation?.emotion ?? 'neutral';

  return {
    profileId, autoSwapEnabled, taskRoles, turns, sending, chatError,
    activeProviderId, providers, feedbackStats, latestEmotion,
    toggleAutoSwap, changeProfile, sendMessage, resetSession, refreshAssistantMeta,
  };
}
