import {useState, type FormEvent} from 'react';
import {RotateCcw, Send} from 'lucide-react';
import type {ChannelMode, ChatTurnItem, ProfileId} from '../types/conversation.ts';
import {TurnMessageItem} from './TurnMessageItem.tsx';

interface ConversationConsoleProps {
  channel: ChannelMode;
  profileId: ProfileId;
  turns: ChatTurnItem[];
  sending: boolean;
  errorText: string;
  onChannelChange: (channel: ChannelMode) => void;
  onProfileChange: (profile: ProfileId) => void;
  onSendMessage: (text: string) => Promise<void>;
  onSendFeedback: (turnId: string, signal: 'positive' | 'negative') => Promise<void>;
  onResetSession: () => Promise<void>;
}

const STARTER_PROMPTS = [
  "I'm tired of coding today 😭",
  'Trying to fix my backend again.',
  '/status',
];

const CHANNELS: ChannelMode[] = ['http', 'discord', 'telegram'];
const PROFILES: ProfileId[] = ['lily', 'researcher', 'operator'];

export function ConversationConsole({
  channel,
  profileId,
  turns,
  sending,
  errorText,
  onChannelChange,
  onProfileChange,
  onSendMessage,
  onSendFeedback,
  onResetSession,
}: ConversationConsoleProps) {
  const [draft, setDraft] = useState('');

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const clean = draft.trim();
    if (!clean || sending) return;
    setDraft('');
    await onSendMessage(clean);
  }

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {CHANNELS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => onChannelChange(item)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  channel === item
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {PROFILES.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => onProfileChange(item)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  profileId === item
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onResetSession}
          disabled={sending}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reset Thread</span>
        </button>
      </div>

      <div className="min-h-[320px] max-h-[420px] overflow-y-auto divide-y divide-slate-100 px-5 py-4">
        {turns.length === 0 ? (
          <div className="flex min-h-[280px] flex-col items-start justify-center gap-4">
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-900">
                Test multi-turn dialogue and assistant routing
              </p>
              <p className="text-sm text-slate-500">
                Try a casual update, a debugging follow-up, or a deterministic command.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sending}
                  onClick={() => onSendMessage(prompt)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          turns.map((turn) => (
            <TurnMessageItem
              key={turn.id}
              turn={turn}
              onSendFeedback={onSendFeedback}
            />
          ))
        )}
      </div>

      {errorText && (
        <div className="border-t border-red-200 bg-red-50 px-5 py-2.5 text-xs font-medium text-red-700">
          {errorText}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-3 border-t border-slate-200 px-5 py-3.5"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message LilyAi naturally or enter a command (/status, /search)..."
          className="flex-1 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          <span>{sending ? 'Sending...' : 'Send'}</span>
        </button>
      </form>
    </div>
  );
}
