import {useState, type FormEvent} from 'react';
import {AlertCircle, CheckCircle2} from 'lucide-react';
import {useMcpConnections} from '../hooks/useMcpConnections.ts';
import type {McpServerFormValues, McpServerItem} from '../types/mcp.ts';
import {McpConnectionForm} from './McpConnectionForm.tsx';
import {McpServerRow} from './McpServerRow.tsx';

interface McpConnectionsPanelProps {
  onSynced?: () => Promise<void> | void;
}

const EMPTY_FORM: McpServerFormValues = {
  id: '',
  name: '',
  transport: 'streamable-http',
  endpoint: '',
  authType: 'bearer',
  headerName: 'Authorization',
  token: '',
};

export function McpConnectionsPanel({onSynced}: McpConnectionsPanelProps) {
  const mcp = useMcpConnections(onSynced);
  const [form, setForm] = useState<McpServerFormValues>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);

  function startEdit(server: McpServerItem) {
    setEditingId(server.id);
    setForm({
      id: server.id,
      name: server.name,
      transport: server.transport,
      endpoint: server.endpoint,
      authType: server.auth.type,
      headerName: server.auth.headerName ?? 'X-API-Key',
      token: '',
    });
  }

  function resetForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = await mcp.saveServer(form, Boolean(editingId));
    if (ok) resetForm();
  }

  return (
    <div className="space-y-6 border-t border-slate-800 pt-5">
      <McpConnectionForm
        form={form}
        editingId={editingId}
        saving={mcp.saving}
        serverCount={mcp.servers.length}
        activeToolCount={mcp.capabilities.filter((c) => c.name !== 'http').length}
        onChange={setForm}
        onSubmit={(e) => void handleSubmit(e)}
        onCancelEdit={resetForm}
      />

      {mcp.error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-900/50 bg-red-950/40 px-4 py-2.5 text-xs text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{mcp.error}</span>
        </div>
      )}
      {mcp.notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-900/50 bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{mcp.notice}</span>
        </div>
      )}

      <div className="border-t border-slate-800">
        {mcp.loading && mcp.servers.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">Loading connected MCP servers...</p>
        ) : mcp.servers.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            No MCP endpoints saved yet. Add an MCP endpoint and key above to enable sandbox coding tools.
          </p>
        ) : (
          <div className="divide-y divide-slate-800">
            {mcp.servers.map((srv) => (
              <McpServerRow
                key={srv.id}
                server={srv}
                capabilities={mcp.capabilities.filter((c) => c.serverId === srv.id)}
                busy={mcp.busyServerId === srv.id}
                onPing={(id) => void mcp.pingServer(id)}
                onDiscover={(id) => void mcp.discoverServer(id)}
                onEdit={startEdit}
                onRemove={(id) => void mcp.removeServer(id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
