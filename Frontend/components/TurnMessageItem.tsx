import {Volume2} from 'lucide-react';
import type {ChatTurnItem} from '../types/conversation.ts';

interface TurnMessageItemProps {
  turn: ChatTurnItem;
  onSpeak?: (text: string) => void;
}

export function TurnMessageItem({turn, onSpeak}: TurnMessageItemProps) {
  const roleLabel =
    turn.profileName ??
    (turn.profileId === 'lily'
      ? 'Lily'
      : turn.profileId.charAt(0).toUpperCase() + turn.profileId.slice(1));

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <div className="max-w-[82%] rounded-2xl rounded-br-sm bg-blue-600 px-4 py-2.5 text-sm leading-relaxed text-white whitespace-pre-wrap">
          {turn.userText}
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex items-end justify-start gap-2">
          <div className="max-w-[85%] rounded-2xl rounded-bl-sm border border-slate-800 bg-slate-950 px-4 py-3 text-sm leading-relaxed text-slate-100 whitespace-pre-wrap">
            {turn.replyText}
          </div>
          {onSpeak && (
            <button
              type="button"
              onClick={() => onSpeak(turn.replyText)}
              aria-label="Read reply aloud"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-100 cursor-pointer"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <p className="px-1 text-[11px] text-slate-500">
          {roleLabel}
          {turn.autoSwapped ? ' · auto-swapped' : ''}
          {turn.modelProvider && turn.modelProvider !== 'persisted' ? ` · ${turn.modelProvider}` : ''}
        </p>
      </div>
    </div>
  );
}
