import {useCallback, useEffect, useState} from 'react';
import type {McpCapabilityItem, McpServerFormValues, McpServerItem} from '../types/mcp.ts';

export function useMcpConnections(onChanged?: () => Promise<void> | void) {
  const [servers, setServers] = useState<McpServerItem[]>([]);
  const [capabilities, setCapabilities] = useState<McpCapabilityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyServerId, setBusyServerId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [srvRes, capRes] = await Promise.all([
        fetch('/api/mcp/servers'),
        fetch('/api/mcp/capabilities'),
      ]);
      const srvJson = (await srvRes.json()) as {ok: boolean; servers?: McpServerItem[]; error?: string};
      const capJson = (await capRes.json()) as {ok: boolean; capabilities?: McpCapabilityItem[]};
      if (!srvRes.ok || !srvJson.ok) throw new Error(srvJson.error ?? 'Failed to load MCP servers.');
      setServers(srvJson.servers ?? []);
      setCapabilities(capJson.capabilities ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load MCP servers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function saveServer(values: McpServerFormValues, editing: boolean): Promise<boolean> {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const auth: Record<string, unknown> = {type: values.authType};
      if (values.authType !== 'none') {
        if (values.token.trim()) auth.token = values.token.trim();
        if (values.authType === 'header' && values.headerName.trim()) {
          auth.headerName = values.headerName.trim();
        }
      }
      const payload = editing
        ? {name: values.name.trim(), transport: values.transport, endpoint: values.endpoint.trim(), auth}
        : {id: values.id.trim(), name: values.name.trim(), transport: values.transport, endpoint: values.endpoint.trim(), auth};

      const url = editing
        ? `/api/mcp/servers/${encodeURIComponent(values.id.trim())}`
        : '/api/mcp/servers';
      const res = await fetch(url, {
        method: editing ? 'PATCH' : 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {ok: boolean; server?: McpServerItem; error?: string};
      if (!res.ok || !json.ok) throw new Error(json.error ?? 'Failed to save MCP server.');

      const serverId = json.server?.id ?? values.id.trim();
      let discoverMsg = 'Saved server.';
      if (values.transport === 'streamable-http' || values.transport === 'sse') {
        const discRes = await fetch(`/api/mcp/servers/${encodeURIComponent(serverId)}/discover`, {method: 'POST'});
        const discJson = (await discRes.json()) as {ok: boolean; discoveredCount?: number; error?: string};
        discoverMsg = discRes.ok && discJson.ok
          ? `Connected & discovered ${discJson.discoveredCount ?? 0} tools.`
          : `Saved, but discovery failed: ${discJson.error ?? discRes.status}`;
      }
      setNotice(discoverMsg);
      await refresh();
      await onChanged?.();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function pingServer(serverId: string) {
    setBusyServerId(serverId);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/mcp/servers/${encodeURIComponent(serverId)}/ping`, {method: 'POST'});
      const json = (await res.json()) as {ok: boolean; error?: string};
      if (!res.ok || !json.ok) throw new Error(json.error ?? `Ping failed (HTTP ${res.status}).`);
      setNotice(`Ping succeeded for ${serverId}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ping failed.');
    } finally {
      setBusyServerId(null);
    }
  }

  async function discoverServer(serverId: string) {
    setBusyServerId(serverId);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/mcp/servers/${encodeURIComponent(serverId)}/discover`, {method: 'POST'});
      const json = (await res.json()) as {ok: boolean; discoveredCount?: number; error?: string};
      if (!res.ok || !json.ok) throw new Error(json.error ?? `Discovery failed (HTTP ${res.status}).`);
      setNotice(`Discovered ${json.discoveredCount ?? 0} tools on ${serverId}.`);
      await refresh();
      await onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Discovery failed.');
    } finally {
      setBusyServerId(null);
    }
  }

  async function removeServer(serverId: string) {
    setBusyServerId(serverId);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/mcp/servers/${encodeURIComponent(serverId)}`, {method: 'DELETE'});
      const json = (await res.json()) as {ok: boolean; error?: string};
      if (!res.ok || !json.ok) throw new Error(json.error ?? 'Failed to remove MCP server.');
      setNotice(`Removed ${serverId}.`);
      await refresh();
      await onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusyServerId(null);
    }
  }

  return {servers, capabilities, loading, saving, busyServerId, notice, error, refresh, saveServer, pingServer, discoverServer, removeServer};
}
