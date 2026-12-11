import {useState} from 'react';
import {ImageOff, Volume2} from 'lucide-react';
import type {ChatTurnItem, MessageAttachment, MessageEmbed} from '../types/conversation.ts';

interface TurnMessageItemProps {
  turn: ChatTurnItem;
  onSpeak?: (text: string) => void;
}

function InlineAttachmentCard({attachment}: {attachment: MessageAttachment}) {
  const [failed, setFailed] = useState(false);

  return (
    <figure className="max-w-sm overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
      {failed ? (
        <div className="flex items-center gap-3 px-4 py-5 text-xs text-slate-400">
          <ImageOff className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
          <span className="truncate">{attachment.alt || 'Image preview unavailable'}</span>
        </div>
      ) : (
        <img
          src={attachment.url}
          alt={attachment.alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="max-h-72 w-full object-cover bg-slate-900"
        />
      )}
      {(attachment.caption || attachment.emotion) && (
        <figcaption className="border-t border-slate-800 px-3 py-2 text-xs text-slate-300">
          <span>{attachment.caption || attachment.alt}</span>
          {attachment.emotion && (
            <span className="text-slate-500"> · {attachment.emotion}</span>
          )}
        </figcaption>
      )}
    </figure>
  );
}

function SystemizedEmbedCard({embed}: {embed: MessageEmbed}) {
  return (
    <div className="max-w-[85%] rounded-xl border border-slate-800 bg-slate-900 px-4 py-3 space-y-2">
      {embed.title && (
        <div className="text-xs font-semibold text-slate-100">{embed.title}</div>
      )}
      {embed.description && (
        <p className="text-xs leading-relaxed text-slate-300 whitespace-pre-wrap">
          {embed.description}
        </p>
      )}
      {embed.fields && embed.fields.length > 0 && (
        <dl className="grid grid-cols-1 gap-x-4 gap-y-2 pt-1 sm:grid-cols-2">
          {embed.fields.map((field, idx) => (
            <div key={`${field.label}-${idx}`} className={field.inline === false ? 'sm:col-span-2' : undefined}>
              <dt className="text-[11px] text-slate-400">{field.label}</dt>
              <dd className="text-xs font-medium text-slate-100 tabular-nums break-words">
                {field.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {embed.footer && (
        <p className="pt-1 text-[11px] text-slate-500">{embed.footer}</p>
      )}
    </div>
  );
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

      <div className="space-y-2">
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

        {turn.embed && <SystemizedEmbedCard embed={turn.embed} />}

        {turn.attachments && turn.attachments.length > 0 && (
          <div className="flex flex-wrap gap-2.5">
            {turn.attachments.map((att) => (
              <InlineAttachmentCard key={att.id} attachment={att} />
            ))}
          </div>
        )}

        <p className="px-1 text-[11px] text-slate-500">
          {roleLabel}
          {turn.autoSwapped ? ' · auto-swapped' : ''}
          {turn.modelProvider && turn.modelProvider !== 'persisted' ? ` · ${turn.modelProvider}` : ''}
        </p>
      </div>
    </div>
  );
}
