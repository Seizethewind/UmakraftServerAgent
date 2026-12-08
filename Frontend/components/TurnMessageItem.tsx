import type {ChatTurnItem} from '../types/conversation.ts';

interface TurnMessageItemProps {
  turn: ChatTurnItem;
}

export function TurnMessageItem({turn}: TurnMessageItemProps) {
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <div className="max-w-[82%] rounded-2xl rounded-br-sm bg-blue-600 px-4 py-2.5 text-sm leading-relaxed text-white whitespace-pre-wrap">
          {turn.userText}
        </div>
      </div>

      <div className="flex justify-start">
        <div className="max-w-[85%] rounded-2xl rounded-bl-sm border border-slate-800 bg-slate-950 px-4 py-3 text-sm leading-relaxed text-slate-100 whitespace-pre-wrap">
          {turn.replyText}
        </div>
      </div>
    </div>
  );
}
