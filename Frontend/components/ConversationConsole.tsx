import {useEffect, useRef, useState, type FormEvent} from 'react';
import {RotateCcw, SlidersHorizontal} from 'lucide-react';
import {useCompanionDrawer} from '../hooks/useCompanionDrawer.ts';
import {useCompanionVoice} from '../hooks/useCompanionVoice.ts';
import type {AvatarFrame} from '../types/agentProfile.ts';
import type {ChatTurnItem, ProfileId, RolePermissionMode, TaskRoleItem} from '../types/conversation.ts';
import {CompanionAvatar} from './CompanionAvatar.tsx';
import {CompanionComposer} from './CompanionComposer.tsx';
import {CompanionDrawer} from './CompanionDrawer.tsx';
import {CompanionVoiceBar} from './CompanionVoiceBar.tsx';
import {TurnMessageItem} from './TurnMessageItem.tsx';
import {WebChatRoleBar} from './WebChatRoleBar.tsx';

interface ConversationConsoleProps {
  profileId: ProfileId;
  autoSwapEnabled: boolean;
  permissionMode: RolePermissionMode;
  taskRoles: TaskRoleItem[];
  turns: ChatTurnItem[];
  sending: boolean;
  errorText: string;
  latestEmotion?: string;
  latestPortraitUrl?: string | null;
  avatarFrame?: AvatarFrame;
  onToggleAutoSwap: (enabled: boolean) => Promise<void> | void;
  onTogglePermissionMode: (mode: RolePermissionMode) => Promise<void> | void;
  onProfileChange: (profile: ProfileId) => Promise<void> | void;
  onSendMessage: (text: string) => Promise<void>;
  onResetSession: () => Promise<void>;
  onToggleAvatarFrame?: () => void;
}

export function ConversationConsole({
  profileId, autoSwapEnabled, permissionMode, taskRoles, turns, sending, errorText,
  latestEmotion = 'neutral', latestPortraitUrl = null, avatarFrame = 'circle',
  onToggleAutoSwap, onTogglePermissionMode, onProfileChange, onSendMessage, onResetSession, onToggleAvatarFrame,
}: ConversationConsoleProps) {
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const voice = useCompanionVoice();
  const drawer = useCompanionDrawer('workspace-http', 'workspace-user');
  const latestTurn = turns[turns.length - 1];
  const lastSpokenIdRef = useRef<string | undefined>(latestTurn?.id);
  const {autoSpeak, speak} = voice;
  const {refreshAll} = drawer;

  const resolvedProfileId =
    autoSwapEnabled && latestTurn?.profileId ? latestTurn.profileId : profileId;
  const resolvedRole = taskRoles.find((r) => r.id === resolvedProfileId);

  useEffect(() => {
    endRef.current?.scrollIntoView({behavior: 'smooth', block: 'end'});
  }, [turns.length, sending]);

  useEffect(() => {
    if (!latestTurn || latestTurn.id === lastSpokenIdRef.current) return;
    lastSpokenIdRef.current = latestTurn.id;
    if (latestTurn.modelProvider !== 'persisted') {
      if (autoSpeak) speak(latestTurn.replyText);
      void refreshAll();
    }
  }, [latestTurn, autoSpeak, speak, refreshAll]);

  async function handleRoleSwitch(next: ProfileId) {
    await onProfileChange(next);
    await refreshAll();
  }

  async function handleToggleAuto(enabled: boolean) {
    await onToggleAutoSwap(enabled);
    await refreshAll();
  }

  async function handleReset() {
    voice.stopSpeaking();
    await onResetSession();
    await refreshAll();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const clean = draft.trim();
    if (!clean || sending) return;
    setDraft('');
    await onSendMessage(clean);
  }

  const gridCols = drawer.drawerOpen
    ? 'lg:grid-cols-[290px_1fr] xl:grid-cols-[290px_1fr_340px]'
    : 'lg:grid-cols-[310px_1fr]';

  return (
    <div className={`grid grid-cols-1 gap-5 items-stretch ${gridCols}`}>
      <div className="flex flex-col gap-4">
        <CompanionAvatar
          profileId={resolvedProfileId}
          emotion={latestEmotion}
          thinking={sending}
          speaking={voice.speaking}
          listening={voice.listening}
          companionName={resolvedRole?.name ?? drawer.personality?.name}
          portraitUrl={latestPortraitUrl}
          avatarFrame={avatarFrame}
          onToggleAvatarFrame={onToggleAvatarFrame}
        />
        <CompanionVoiceBar
          ttsSupported={voice.ttsSupported} autoSpeak={voice.autoSpeak}
          speaking={voice.speaking} speechRate={voice.speechRate}
          voices={voice.voices} selectedVoiceUri={voice.selectedVoiceUri}
          latestReplyText={latestTurn?.replyText} voiceError={voice.voiceError}
          onToggleAutoSpeak={() => voice.setAutoSpeak(!voice.autoSpeak)}
          onRateChange={voice.setSpeechRate} onVoiceChange={voice.setSelectedVoiceUri}
          onSpeakLatest={() => latestTurn && voice.speak(latestTurn.replyText)} onStopSpeaking={voice.stopSpeaking}
        />
      </div>

      <div className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 px-4 py-3 sm:px-5">
          <WebChatRoleBar
            profileId={profileId}
            autoSwapEnabled={autoSwapEnabled}
            permissionMode={permissionMode}
            taskRoles={taskRoles}
            resolvedProfileId={resolvedProfileId}
            resolvedProfileName={latestTurn?.profileName ?? resolvedRole?.name}
            onToggleAutoSwap={handleToggleAuto}
            onTogglePermissionMode={onTogglePermissionMode}
            onProfileChange={handleRoleSwitch}
          />

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button" aria-pressed={drawer.drawerOpen} onClick={() => drawer.setDrawerOpen((prev) => !prev)}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                drawer.drawerOpen ? 'border-blue-500 bg-blue-600/20 text-blue-200' : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700 hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" /><span>Memory &amp; Traits</span>
            </button>
            <button
              type="button" onClick={() => void handleReset()} disabled={sending}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" /><span>Reset</span>
            </button>
          </div>
        </div>

        <div className="min-h-[420px] max-h-[580px] flex-1 overflow-y-auto px-4 py-5 sm:px-6 space-y-5">
          {turns.length === 0 ? (
            <div className="flex min-h-[340px] flex-col items-center justify-center text-center px-4">
              <p className="text-sm font-medium text-slate-200">Say hi to {drawer.personality?.name ?? 'LilyAi'}</p>
              <p className="mt-1 max-w-sm text-xs text-slate-400">
                Auto-swap switches LilyAi between Companion, Coder, Researcher, Operator, and custom roles per message, then reverts on casual chat.
              </p>
            </div>
          ) : (
            turns.map((turn) => (
              <TurnMessageItem
                key={turn.id}
                turn={turn}
                onSpeak={voice.ttsSupported ? voice.speak : undefined}
              />
            ))
          )}
          <div ref={endRef} />
        </div>

        {errorText && (
          <div className="border-t border-red-900/60 bg-red-950/50 px-5 py-2.5 text-xs font-medium text-red-300">{errorText}</div>
        )}

        <CompanionComposer
          draft={draft} sending={sending} sttSupported={voice.sttSupported} listening={voice.listening}
          onDraftChange={setDraft} onSubmit={handleSubmit}
          onToggleListening={() => voice.toggleListening((t) => setDraft((p) => (p.trim() ? `${p.trim()} ${t}` : t)))}
        />
      </div>

      <CompanionDrawer
        open={drawer.drawerOpen} activeTab={drawer.activeTab} loading={drawer.loading}
        saving={drawer.saving} error={drawer.error} summary={drawer.summary}
        totalTurns={drawer.totalTurns} facts={drawer.facts} personality={drawer.personality}
        onClose={() => drawer.setDrawerOpen(false)} onTabChange={drawer.setActiveTab}
        onSummarizeNow={drawer.summarizeNow} onClearSummary={drawer.clearSummary}
        onSaveFact={drawer.saveFact} onDeleteFact={drawer.deleteFact} onUpdateTraits={drawer.updateTraits}
      />
    </div>
  );
}
