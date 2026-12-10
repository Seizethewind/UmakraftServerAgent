import {useState} from 'react';
import {ChevronDown, ChevronUp, Pencil, Plug, RefreshCw, Trash2} from 'lucide-react';
import type {McpCapabilityItem, McpServerItem} from '../types/mcp.ts';

interface McpServerRowProps {
  server: McpServerItem;
  capabilities: McpCapabilityItem[];
  busy: boolean;
  onPing: (id: string) => void;
  onDiscover: (id: string) => void;
  onEdit: (server: McpServerItem) => void;
  onRemove: (id: string) => void;
}

export function McpServerRow({
  server,
  capabilities,
  busy,
  onPing,
  onDiscover,
  onEdit,
  onRemove,
}: McpServerRowProps) {
  const [expanded, setExpanded] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const visibleCaps = capabilities.filter((c) => c.name !== 'http');
  const authText =
    server.auth.type === 'none'
      ? 'No auth'
      : server.auth.envVar
        ? `${server.auth.type} (${server.auth.envVar})`
        : server.auth.tokenPreview
          ? `${server.auth.type} ${server.auth.tokenPreview}`
          : `${server.auth.type} (token missing)`;

  return (
    <div className="py-4 space-y-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-sm font-semibold text-slate-100">{server.name}</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="font-mono text-xs text-slate-400">{server.id}</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="font-mono text-xs text-blue-400 tabular-nums">
              {visibleCaps.length} tools
            </span>
          </div>
          <p className="font-mono text-xs text-slate-400 truncate">{server.endpoint}</p>
          <p className="font-mono text-xs text-slate-500">
            {server.transport} <span aria-hidden="true">·</span> {authText}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => onPing(server.id)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plug className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            <span>Ping</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onDiscover(server.id)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-blue-400 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Discover</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onEdit(server)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <span>Edit</span>
          </button>
          {visibleCaps.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-800 px-2.5 text-xs font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Tools</span>
              {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          )}
          {!confirmRemove ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmRemove(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-red-900/50 px-3 text-xs font-medium text-red-300 hover:bg-red-950/40 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Remove</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setConfirmRemove(false);
                  onRemove(server.id);
                }}
                className="inline-flex min-h-[38px] items-center rounded-lg bg-red-600 px-3 text-xs font-medium text-white hover:bg-red-500 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmRemove(false)}
                className="inline-flex min-h-[38px] items-center rounded-lg border border-slate-700 px-2.5 text-xs text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {expanded && visibleCaps.length > 0 && (
        <div className="border-t border-slate-800/80 pt-3 grid gap-2 sm:grid-cols-2">
          {visibleCaps.map((cap) => (
            <div key={`${cap.serverId}:${cap.name}`} className="text-xs space-y-0.5">
              <div className="font-mono font-medium text-slate-200">{cap.name}</div>
              <div className="text-slate-400 line-clamp-1">{cap.description}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
