import {useEffect, useRef, useState, type FormEvent} from 'react';
import {BookOpen, Bot, RotateCcw, Send, Terminal} from 'lucide-react';
import type {ChatTurnItem, ProfileId} from '../types/conversation.ts';
import {WebChatCloudIcon} from './AppIcons.tsx';
import {TurnMessageItem} from './TurnMessageItem.tsx';

interface ConversationConsoleProps {
  profileId: ProfileId;
  turns: ChatTurnItem[];
  sending: boolean;
  errorText: string;
  onProfileChange: (profile: ProfileId) => void;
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
  onProfileChange,
  onSendMessage,
  onResetSession,
}: ConversationConsoleProps) {
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({behavior: 'smooth', block: 'end'});
  }, [turns.length, sending]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const clean = draft.trim();
    if (!clean || sending) return;
    setDraft('');
    await onSendMessage(clean);
  }

  return (
    <div className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3 sm:px-5">
        <div
          role="group"
          aria-label="Assistant role"
          className="flex flex-wrap items-center gap-1.5"
        >
          {ROLES.map((role) => {
            const active = profileId === role.id;
            return (
              <button
                key={role.id}
                type="button"
                aria-pressed={active}
                onClick={() => onProfileChange(role.id)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-blue-500 bg-blue-600/20 text-blue-200'
                    : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700 hover:bg-slate-800 hover:text-slate-100'
                }`}
              >
                <RoleIcon id={role.id} />
                <span>{role.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onResetSession}
          disabled={sending}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-800 bg-slate-950 px-3.5 text-xs font-medium text-slate-300 transition-colors duration-150 hover:border-slate-700 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      <div className="min-h-[400px] max-h-[560px] overflow-y-auto px-4 py-5 sm:px-6 space-y-5">
        {turns.length === 0 ? (
          <div className="flex min-h-[340px] items-center justify-center">
            <WebChatCloudIcon className="h-20 w-20 text-slate-700" />
          </div>
        ) : (
          turns.map((turn) => <TurnMessageItem key={turn.id} turn={turn} />)
        )}
        <div ref={endRef} />
      </div>

      {errorText && (
        <div className="border-t border-red-900/60 bg-red-950/50 px-5 py-2.5 text-xs font-medium text-red-300">
          {errorText}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-3 border-t border-slate-800 p-4 sm:px-5"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message..."
          aria-label="Message"
          className="min-h-[44px] flex-1 rounded-xl border border-slate-800 bg-slate-950 px-4 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{sending ? 'Sending...' : 'Send'}</span>
        </button>
      </form>
    </div>
  );
}
