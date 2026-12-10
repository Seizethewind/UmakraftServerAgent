import type {FormEvent} from 'react';
import {Mic, MicOff, Send} from 'lucide-react';

interface CompanionComposerProps {
  draft: string;
  sending: boolean;
  sttSupported: boolean;
  listening: boolean;
  onDraftChange: (value: string) => void;
  onToggleListening: () => void;
  onSubmit: (event: FormEvent) => Promise<void>;
}

export function CompanionComposer({
  draft,
  sending,
  sttSupported,
  listening,
  onDraftChange,
  onToggleListening,
  onSubmit,
}: CompanionComposerProps) {
  return (
    <form onSubmit={onSubmit} className="flex items-center gap-2.5 border-t border-slate-800 p-4 sm:px-5">
      {sttSupported && (
        <button
          type="button"
          aria-label={listening ? 'Stop voice dictation' : 'Start voice dictation'}
          aria-pressed={listening}
          onClick={onToggleListening}
          className={`inline-flex min-h-[44px] w-11 shrink-0 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
            listening
              ? 'border-rose-500 bg-rose-600/20 text-rose-200'
              : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700 hover:bg-slate-800'
          }`}
        >
          {listening ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
        </button>
      )}
      <input
        type="text"
        value={draft}
        onChange={(e) => onDraftChange(e.target.value)}
        placeholder={listening ? 'Listening...' : 'Message...'}
        aria-label="Message"
        className="min-h-[44px] flex-1 rounded-xl border border-slate-800 bg-slate-950 px-4 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
      />
      <button
        type="submit"
        disabled={sending || !draft.trim()}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{sending ? 'Sending...' : 'Send'}</span>
      </button>
    </form>
  );
}
