import type {FormEvent} from 'react';
import {Plus, RefreshCw} from 'lucide-react';
import type {McpAuthType, McpServerFormValues, McpTransportKind} from '../types/mcp.ts';

interface McpConnectionFormProps {
  form: McpServerFormValues;
  editingId: string | null;
  saving: boolean;
  serverCount: number;
  activeToolCount: number;
  onChange: (updater: (prev: McpServerFormValues) => McpServerFormValues) => void;
  onSubmit: (e: FormEvent) => void;
  onCancelEdit: () => void;
}

export function McpConnectionForm({
  form,
  editingId,
  saving,
  serverCount,
  activeToolCount,
  onChange,
  onSubmit,
  onCancelEdit,
}: McpConnectionFormProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">
            {editingId ? `Edit MCP Server (${editingId})` : 'Add MCP Connection'}
          </h3>
          <p className="text-xs text-slate-400">
            Save external MCP endpoints and keys directly here; credentials stay encrypted on the server.
          </p>
        </div>
        {editingId && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="min-h-[36px] rounded-lg border border-slate-700 px-3 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            Cancel Edit
          </button>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="space-y-1 text-xs">
          <span className="text-slate-400">Server ID</span>
          <input
            required
            disabled={Boolean(editingId)}
            value={form.id}
            onChange={(e) => onChange((f) => ({...f, id: e.target.value}))}
            placeholder="lily-sandbox"
            className="w-full min-h-[40px] rounded-xl border border-slate-800 bg-slate-950 px-3 font-mono text-sm text-slate-100 placeholder:text-slate-600 focus:border-blue-500 focus:outline-none disabled:opacity-60"
          />
        </label>
        <label className="space-y-1 text-xs">
          <span className="text-slate-400">Display Name</span>
          <input
            required
            value={form.name}
            onChange={(e) => onChange((f) => ({...f, name: e.target.value}))}
            placeholder="LilySandbox"
            className="w-full min-h-[40px] rounded-xl border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 placeholder:text-slate-600 focus:border-blue-500 focus:outline-none"
          />
        </label>
        <label className="space-y-1 text-xs">
          <span className="text-slate-400">Transport</span>
          <select
            value={form.transport}
            onChange={(e) => onChange((f) => ({...f, transport: e.target.value as McpTransportKind}))}
            className="w-full min-h-[40px] rounded-xl border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
          >
            <option value="streamable-http">Streamable HTTP (MCP JSON-RPC)</option>
            <option value="sse">SSE Transport</option>
            <option value="http-rest">HTTP REST</option>
          </select>
        </label>
        <label className="space-y-1 text-xs sm:col-span-2">
          <span className="text-slate-400">Endpoint URL</span>
          <input
            required
            type="url"
            value={form.endpoint}
            onChange={(e) => onChange((f) => ({...f, endpoint: e.target.value}))}
            placeholder="https://example.workers.dev/mcp"
            className="w-full min-h-[40px] rounded-xl border border-slate-800 bg-slate-950 px-3 font-mono text-sm text-slate-100 placeholder:text-slate-600 focus:border-blue-500 focus:outline-none"
          />
        </label>
        <label className="space-y-1 text-xs">
          <span className="text-slate-400">Auth Type</span>
          <select
            value={form.authType}
            onChange={(e) => onChange((f) => ({...f, authType: e.target.value as McpAuthType}))}
            className="w-full min-h-[40px] rounded-xl border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
          >
            <option value="bearer">Bearer Token</option>
            <option value="header">Custom Header</option>
            <option value="basic">Basic Auth</option>
            <option value="none">None</option>
          </select>
        </label>
        {form.authType === 'header' && (
          <label className="space-y-1 text-xs">
            <span className="text-slate-400">Header Name</span>
            <input
              value={form.headerName}
              onChange={(e) => onChange((f) => ({...f, headerName: e.target.value}))}
              placeholder="X-API-Key"
              className="w-full min-h-[40px] rounded-xl border border-slate-800 bg-slate-950 px-3 font-mono text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </label>
        )}
        {form.authType !== 'none' && (
          <label className={`space-y-1 text-xs ${form.authType === 'header' ? 'sm:col-span-2' : 'sm:col-span-3'}`}>
            <span className="text-slate-400">API Key / Secret Token</span>
            <input
              type="password"
              required={!editingId}
              value={form.token}
              onChange={(e) => onChange((f) => ({...f, token: e.target.value}))}
              placeholder={editingId ? 'Leave blank to keep stored token' : 'Paste Bearer token...'}
              className="w-full min-h-[40px] rounded-xl border border-slate-800 bg-slate-950 px-3 font-mono text-sm text-slate-100 placeholder:text-slate-600 focus:border-blue-500 focus:outline-none"
            />
          </label>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {saving ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          <span>{saving ? 'Connecting...' : editingId ? 'Update & Discover' : 'Save & Discover'}</span>
        </button>
        <span className="font-mono text-xs text-slate-400 tabular-nums">
          {serverCount} connected <span aria-hidden="true">·</span> {activeToolCount} tools active
        </span>
      </div>
    </form>
  );
}
