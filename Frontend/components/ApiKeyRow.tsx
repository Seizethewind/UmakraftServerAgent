import {useState} from 'react';
import {ShieldAlert, Trash2} from 'lucide-react';
import type {PlatformApiKeyItem} from '../types/gateway.ts';

interface ApiKeyRowProps {
  item: PlatformApiKeyItem;
  busy: boolean;
  onRevoke: (id: string) => void;
  onDelete: (id: string) => void;
}

function formatDateCompact(iso: string | null): string {
  if (!iso) return 'Never';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Never';
  return dt.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ApiKeyRow({item, busy, onRevoke, onDelete}: ApiKeyRowProps) {
  const [confirming, setConfirming] = useState<'revoke' | 'delete' | null>(null);
  const isRevoked = item.status === 'revoked';

  return (
    <div className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1">
        <div className="flex items-center gap-2.5">
          <span
            className={`h-2 w-2 rounded-full shrink-0 ${
              isRevoked ? 'bg-slate-500' : 'bg-emerald-400'
            }`}
            aria-hidden="true"
          />
          <span className={`truncate text-sm font-semibold ${isRevoked ? 'text-slate-400 line-through' : 'text-slate-100'}`}>
            {item.name}
          </span>
        </div>

        <p className="text-xs font-mono text-slate-400 truncate">
          {item.prefix} · {item.scope === 'read' ? 'Read & Docs' : 'Full MCP + Tools'} ·{' '}
          {item.injectKnowledge ? 'Docs On' : 'Docs Off'} ·{' '}
          {item.allowTools ? 'Tools On' : 'Tools Off'} ·{' '}
          {item.enforceLilyCharacter ? 'Lily Voice Locked · ' : ''}
          <span className={isRevoked ? 'text-red-400' : 'text-emerald-400'}>
            {isRevoked ? 'Revoked' : 'Active'}
          </span>
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-5 sm:justify-end">
        <div className="grid grid-cols-4 gap-4 text-right font-mono text-xs tabular-nums">
          <div>
            <div className="text-[11px] font-sans text-slate-500">Requests</div>
            <div className="text-slate-200">{item.requestCount.toLocaleString()}</div>
          </div>
          <div>
            <div className="text-[11px] font-sans text-slate-500">Read</div>
            <div className="text-slate-200">{item.promptTokens.toLocaleString()}</div>
          </div>
          <div>
            <div className="text-[11px] font-sans text-slate-500">Written</div>
            <div className="text-slate-200">{item.completionTokens.toLocaleString()}</div>
          </div>
          <div>
            <div className="text-[11px] font-sans text-slate-500">Last Used</div>
            <div className="text-slate-300">{formatDateCompact(item.lastUsedAt)}</div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isRevoked && confirming !== 'revoke' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirming('revoke')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs font-medium text-red-300 hover:border-red-700/60 hover:bg-red-950/30 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Revoke</span>
            </button>
          )}

          {!isRevoked && confirming === 'revoke' && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setConfirming(null);
                  onRevoke(item.id);
                }}
                className="inline-flex min-h-[38px] items-center rounded-xl bg-red-600 px-3 text-xs font-medium text-white hover:bg-red-500 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                Confirm Revoke
              </button>
              <button
                type="button"
                onClick={() => setConfirming(null)}
                className="inline-flex min-h-[38px] items-center rounded-xl border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-300 hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                Cancel
              </button>
            </>
          )}

          {isRevoked && confirming !== 'delete' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirming('delete')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs font-medium text-slate-300 hover:border-red-700/60 hover:text-red-300 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Delete</span>
            </button>
          )}

          {isRevoked && confirming === 'delete' && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setConfirming(null);
                  onDelete(item.id);
                }}
                className="inline-flex min-h-[38px] items-center rounded-xl bg-red-600 px-3 text-xs font-medium text-white hover:bg-red-500 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirming(null)}
                className="inline-flex min-h-[38px] items-center rounded-xl border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-300 hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                Cancel
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
