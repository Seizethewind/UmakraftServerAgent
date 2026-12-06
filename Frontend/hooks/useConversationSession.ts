import {useEffect, useState} from 'react';
import type {
  AgentProcessPayload,
  ChannelMode,
  ChatTurnItem,
  ModelProviderItem,
  ProfileId,
} from '../types/conversation.ts';

export function useConversationSession() {
  const [channel, setChannel] = useState<ChannelMode>('http');
  const [profileId, setProfileId] = useState<ProfileId>('lily');
  const [turns, setTurns] = useState<ChatTurnItem[]>([]);
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const [activeProviderId, setActiveProviderId] = useState('deterministic');
  const [providers, setProviders] = useState<ModelProviderItem[]>([]);
  const [feedbackStats, setFeedbackStats] = useState({
    positiveCount: 0,
    negativeCount: 0,
    totalEvaluations: 0,
  });

  async function refreshAssistantMeta() {
    try {
      const [statusRes, modelsRes] = await Promise.all([
        fetch('/api/lilyai/status'),
        fetch('/api/lilyai/models'),
      ]);
      if (statusRes.ok) {
        const sJson = (await statusRes.json()) as {
          data?: {
            activeProfileId?: ProfileId;
            modelProvider?: string;
            learning?: {positiveCount: number; negativeCount: number; totalEvaluations: number};
          };
        };
        if (sJson.data?.activeProfileId) setProfileId(sJson.data.activeProfileId);
        if (sJson.data?.modelProvider) setActiveProviderId(sJson.data.modelProvider);
        if (sJson.data?.learning) setFeedbackStats(sJson.data.learning);
      }
      if (modelsRes.ok) {
        const mJson = (await modelsRes.json()) as {
          data?: {activeProviderId: string; providers: ModelProviderItem[]};
        };
        if (mJson.data?.providers) setProviders(mJson.data.providers);
      }
    } catch {
      // Keep UI resilient while server boots
    }
  }

  useEffect(() => {
    void refreshAssistantMeta();
  }, []);

  async function changeProfile(nextProfile: ProfileId) {
    setChatError('');
    try {
      const res = await fetch('/api/lilyai/personality/profile', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({profileId: nextProfile}),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setProfileId(nextProfile);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to switch profile.');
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
          channel,
          senderId: 'workspace-user',
          conversationId: `workspace-${channel}`,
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
          channel,
          profileId: result.trace.profileId,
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

  async function sendFeedback(turnId: string, signal: 'positive' | 'negative') {
    const turn = turns.find((t) => t.id === turnId);
    if (!turn) return;
    try {
      const res = await fetch('/api/lilyai/learning/feedback', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          signal,
          topic: turn.conversation?.activeTopic ?? 'general',
          note: `Workspace ${turn.conversation?.style ?? 'command'} turn`,
          senderId: 'workspace-user',
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setTurns((prev) => prev.map((t) => (t.id === turnId ? {...t, feedbackSent: signal} : t)));
      void refreshAssistantMeta();
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to record feedback.');
    }
  }

  async function resetSession() {
    setChatError('');
    try {
      await fetch(`/api/lilyai/conversation/state/workspace-${channel}`, {method: 'DELETE'});
    } finally {
      setTurns([]);
    }
  }

  return {
    channel,
    setChannel,
    profileId,
    turns,
    sending,
    chatError,
    activeProviderId,
    providers,
    feedbackStats,
    changeProfile,
    sendMessage,
    sendFeedback,
    resetSession,
  };
}
