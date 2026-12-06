import {ThumbsDown, ThumbsUp} from 'lucide-react';
import type {ChatTurnItem} from '../types/conversation.ts';

interface TurnMessageItemProps {
  turn: ChatTurnItem;
  onSendFeedback: (turnId: string, signal: 'positive' | 'negative') => Promise<void>;
}

export function TurnMessageItem({turn, onSendFeedback}: TurnMessageItemProps) {
  return (
    <div className="space-y-3 py-4 first:pt-0 last:pb-0">
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-sm font-medium text-slate-900">{turn.userText}</p>
        <span className="font-mono text-xs text-slate-400 tabular-nums shrink-0">
          {turn.channel}
        </span>
      </div>

      <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-700 whitespace-pre-wrap">
        {turn.replyText}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <div className="flex flex-wrap items-center gap-2">
          <span>{turn.profileId}</span>
          <span aria-hidden="true">·</span>
          <span>{turn.conversation ? turn.conversation.style : 'command'}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">{turn.modelProvider}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Mark response helpful"
            disabled={Boolean(turn.feedbackSent)}
            onClick={() => onSendFeedback(turn.id, 'positive')}
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors cursor-pointer ${
              turn.feedbackSent === 'positive'
                ? 'bg-emerald-50 text-emerald-700 font-medium'
                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50'
            }`}
          >
            <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Helpful</span>
          </button>
          <button
            type="button"
            aria-label="Mark response needs work"
            disabled={Boolean(turn.feedbackSent)}
            onClick={() => onSendFeedback(turn.id, 'negative')}
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors cursor-pointer ${
              turn.feedbackSent === 'negative'
                ? 'bg-amber-50 text-amber-700 font-medium'
                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50'
            }`}
          >
            <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Needs work</span>
          </button>
        </div>
      </div>
    </div>
  );
}
