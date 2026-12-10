import {useEffect, useRef, useState, type FormEvent} from 'react';
import {BookOpen, Bot, RotateCcw, SlidersHorizontal, Terminal} from 'lucide-react';
import {useCompanionDrawer} from '../hooks/useCompanionDrawer.ts';
import {useCompanionVoice} from '../hooks/useCompanionVoice.ts';
import type {ChatTurnItem, ProfileId} from '../types/conversation.ts';
import {CompanionAvatar} from './CompanionAvatar.tsx';
import {CompanionComposer} from './CompanionComposer.tsx';
import {CompanionDrawer} from './CompanionDrawer.tsx';
import {CompanionVoiceBar} from './CompanionVoiceBar.tsx';
import {TurnMessageItem} from './TurnMessageItem.tsx';

interface ConversationConsoleProps {
  profileId: ProfileId;
  turns: ChatTurnItem[];
  sending: boolean;
  errorText: string;
  latestEmotion?: string;
  onProfileChange: (profile: ProfileId) => Promise<void> | void;
  onSendMessage: (text: string) => Promise<void>;
  onResetSession: () => Promise<void>;
}

const ROLES: ReadonlyArray<{id: ProfileId; label: string}> = [
  {id: 'lily', label: 'Lily'},
  {id: 'researcher', label: 'Researcher'},
  {id: 'operator', label: 'Operator'},
];

function RoleIcon({id}: {id: ProfileId}) {
  if (id === 'researcher') return <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />;
  if (id === 'operator') return <Terminal className="h-4 w-4 shrink-0" aria-hidden="true" />;
  return <Bot className="h-4 w-4 shrink-0" aria-hidden="true" />;
}

export function ConversationConsole({
  profileId,
  turns,
  sending,
  errorText,
  latestEmotion = 'neutral',
  onProfileChange,
  onSendMessage,
  onResetSession,
}: ConversationConsoleProps) {
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const voice = useCompanionVoice();
  const drawer = useCompanionDrawer('workspace-http', 'workspace-user');
  const latestTurn = turns[turns.length - 1];
  const lastSpokenIdRef = useRef<string | undefined>(latestTurn?.id);
  const {autoSpeak, speak} = voice;
  const {refreshAll} = drawer;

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
          profileId={profileId} emotion={latestEmotion} thinking={sending}
          speaking={voice.speaking} listening={voice.listening} companionName={drawer.personality?.name}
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3 sm:px-5">
          <div role="group" aria-label="Companion role" className="flex flex-wrap items-center gap-1.5">
            {ROLES.map((role) => {
              const active = profileId === role.id;
              return (
                <button
                  key={role.id} type="button" aria-pressed={active} onClick={() => void handleRoleSwitch(role.id)}
                  className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'border-blue-500 bg-blue-600/20 text-blue-200' : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700 hover:bg-slate-800 hover:text-slate-100'
                  }`}
                >
                  <RoleIcon id={role.id} /><span>{role.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button" aria-pressed={drawer.drawerOpen} onClick={() => drawer.setDrawerOpen((prev) => !prev)}
              className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                drawer.drawerOpen ? 'border-blue-500 bg-blue-600/20 text-blue-200' : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700 hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" /><span>Memory &amp; Traits</span>
            </button>
            <button
              type="button" onClick={() => void handleReset()} disabled={sending}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" /><span>Reset</span>
            </button>
          </div>
        </div>

        <div className="min-h-[420px] max-h-[580px] flex-1 overflow-y-auto px-4 py-5 sm:px-6 space-y-5">
          {turns.length === 0 ? (
            <div className="flex min-h-[340px] flex-col items-center justify-center text-center px-4">
              <p className="text-sm font-medium text-slate-200">Say hi to {drawer.personality?.name ?? 'Lily'}</p>
              <p className="mt-1 max-w-sm text-xs text-slate-400">
                Type below or use the microphone button to talk. Open Memory &amp; Traits anytime to inspect summaries, facts, and personality rules.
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
