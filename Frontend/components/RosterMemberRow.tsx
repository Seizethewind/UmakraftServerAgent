import {useState} from 'react';
import {Check, Pencil, Trash2, X} from 'lucide-react';
import type {RosterMemberEntry} from '../types/roster.ts';

interface RosterMemberRowProps {
  member: RosterMemberEntry;
  saving: boolean;
  onSave: (input: {
    discordUserId: string;
    discordUsername?: string;
    trainerId?: string | null;
    ingameName?: string | null;
  }) => Promise<boolean>;
  onDelete: (discordUserId: string) => Promise<boolean>;
}

function formatShortDate(iso: string | null): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '—';
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function RosterMemberRow({
  member,
  saving,
  onSave,
  onDelete,
}: RosterMemberRowProps) {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [discordName, setDiscordName] = useState(member.discordUsername);
  const [trainerId, setTrainerId] = useState(member.trainerId ?? '');
  const [ingameName, setIngameName] = useState(member.ingameName ?? '');

  function beginEdit() {
    setDiscordName(member.discordUsername);
    setTrainerId(member.trainerId ?? '');
    setIngameName(member.ingameName ?? '');
    setConfirmDelete(false);
    setEditing(true);
  }

  async function handleSave() {
    const ok = await onSave({
      discordUserId: member.discordUserId,
      discordUsername: discordName.trim() || member.discordUsername,
      trainerId: trainerId.trim() ? trainerId.trim() : null,
      ingameName: ingameName.trim() ? ingameName.trim() : null,
    });
    if (ok) setEditing(false);
  }

  return (
    <tr className="border-b border-slate-800/80 text-sm transition-colors hover:bg-slate-800/40">
      <td className="px-4 py-2.5 text-slate-100 font-medium">
        {editing ? (
          <input
            type="text"
            value={discordName}
            onChange={(e) => setDiscordName(e.target.value)}
            aria-label="Discord User Name"
            className="w-full min-w-[130px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
          />
        ) : (
          member.discordUsername
        )}
      </td>

      <td className="px-4 py-2.5 font-mono text-xs text-slate-300 tabular-nums whitespace-nowrap">
        {member.discordUserId}
      </td>

      <td className="px-4 py-2.5 text-slate-100">
        {editing ? (
          <input
            type="text"
            value={ingameName}
            onChange={(e) => setIngameName(e.target.value)}
            placeholder="Auto or manual IGN"
            aria-label="In-Game User Name"
            className="w-full min-w-[130px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
          />
        ) : (
          <span className={member.ingameName ? 'text-slate-100' : 'text-slate-500'}>
            {member.ingameName ?? '—'}
          </span>
        )}
      </td>

      <td className="px-4 py-2.5 font-mono text-xs tabular-nums whitespace-nowrap">
        {editing ? (
          <input
            type="text"
            value={trainerId}
            onChange={(e) => setTrainerId(e.target.value)}
            placeholder="Trainer ID"
            aria-label="Trainer ID"
            className="w-full min-w-[120px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 font-mono text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
          />
        ) : member.trainerId ? (
          <span className="text-emerald-400">{member.trainerId}</span>
        ) : (
          <span className="text-amber-400">Unlinked</span>
        )}
      </td>

      <td className="px-4 py-2.5 font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
        {formatShortDate(member.lastSyncedAt ?? member.updatedAt)}
      </td>

      <td className="px-4 py-2.5 text-right whitespace-nowrap">
        {editing ? (
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              aria-label="Save member"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              aria-label="Cancel edit"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : confirmDelete ? (
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void onDelete(member.discordUserId)}
              disabled={saving}
              className="inline-flex h-8 items-center rounded-lg bg-red-600 px-2.5 text-xs font-medium text-white hover:bg-red-500 disabled:opacity-50 cursor-pointer"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="inline-flex h-8 items-center rounded-lg border border-slate-700 bg-slate-800 px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={beginEdit}
              aria-label={`Edit ${member.discordUsername}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700 hover:bg-slate-800 cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label={`Remove ${member.discordUsername}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-950 text-slate-400 hover:border-red-900/60 hover:text-red-300 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </td>
    </tr>
  );
}
