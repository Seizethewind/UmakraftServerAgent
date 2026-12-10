import {useCallback, useEffect, useState} from 'react';
import type {PersistenceStatusData} from '../types/persistence.ts';
import type {EnvProbePayload, HealthSnapshot} from '../types/system.ts';
import {buildSystemTiles} from './buildSystemTiles.ts';

export function useSystemProbe() {
  const [booting, setBooting] = useState(true);
  const [probing, setProbing] = useState(false);
  const [health, setHealth] = useState<HealthSnapshot | null>(null);
  const [probe, setProbe] = useState<EnvProbePayload | null>(null);
  const [persistence, setPersistence] = useState<PersistenceStatusData | null>(null);
  const [pollingRunning, setPollingRunning] = useState(false);
  const [pollingError, setPollingError] = useState<string | undefined>(undefined);
  const [gatewayRunning, setGatewayRunning] = useState(false);
  const [gatewayConnected, setGatewayConnected] = useState(false);
  const [gatewayError, setGatewayError] = useState<string | undefined>(undefined);
  const [mcpServerCount, setMcpServerCount] = useState(0);
  const [mcpToolCount, setMcpToolCount] = useState(0);
  const [probeError, setProbeError] = useState('');

  const runProbe = useCallback(async () => {
    setProbing(true);
    setProbeError('');
    try {
      const [hRes, pRes, dbRes, pollRes, gwRes, mcpSrvRes, mcpCapRes] = await Promise.all([
        fetch('/api/health'),
        fetch('/api/env/probe'),
        fetch('/api/lilyai/persistence/status'),
        fetch('/api/telegram/polling/status'),
        fetch('/api/discord/gateway/status'),
        fetch('/api/mcp/servers'),
        fetch('/api/mcp/capabilities'),
      ]);
      if (hRes.ok) setHealth((await hRes.json()) as HealthSnapshot);
      setProbe((await pRes.json()) as EnvProbePayload);
      if (dbRes.ok) {
        const dbJson = (await dbRes.json()) as {data?: PersistenceStatusData};
        if (dbJson.data) setPersistence(dbJson.data);
      }
      if (pollRes.ok) {
        const pollJson = (await pollRes.json()) as {
          data?: {running?: boolean; lastError?: string};
        };
        setPollingRunning(Boolean(pollJson.data?.running));
        setPollingError(pollJson.data?.lastError);
      }
      if (gwRes.ok) {
        const gwJson = (await gwRes.json()) as {
          data?: {running?: boolean; connected?: boolean; lastError?: string};
        };
        setGatewayRunning(Boolean(gwJson.data?.running));
        setGatewayConnected(Boolean(gwJson.data?.connected));
        setGatewayError(gwJson.data?.lastError);
      }
      if (mcpSrvRes.ok) {
        const srvJson = (await mcpSrvRes.json()) as {servers?: unknown[]};
        setMcpServerCount(srvJson.servers?.length ?? 0);
      }
      if (mcpCapRes.ok) {
        const capJson = (await mcpCapRes.json()) as {capabilities?: Array<{name: string}>};
        setMcpToolCount((capJson.capabilities ?? []).filter((c) => c.name !== 'http').length);
      }
    } catch (err) {
      setProbeError(err instanceof Error ? err.message : 'Unable to reach Umakraft Server.');
    } finally {
      setProbing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const minDelay = new Promise((r) => setTimeout(r, 850));
    void Promise.all([runProbe(), minDelay]).finally(() => {
      if (active) setBooting(false);
    });
    return () => {
      active = false;
    };
  }, [runProbe]);

  async function toggleTelegramPolling() {
    const endpoint = pollingRunning ? '/api/telegram/polling/stop' : '/api/telegram/polling/start';
    const res = await fetch(endpoint, {method: 'POST'});
    if (res.ok) {
      const json = (await res.json()) as {data?: {running?: boolean; lastError?: string}};
      setPollingRunning(Boolean(json.data?.running));
      setPollingError(json.data?.lastError);
    }
  }

  async function toggleDiscordGateway() {
    const endpoint = gatewayRunning ? '/api/discord/gateway/stop' : '/api/discord/gateway/start';
    const res = await fetch(endpoint, {method: 'POST'});
    if (res.ok) {
      const json = (await res.json()) as {
        data?: {running?: boolean; connected?: boolean; lastError?: string};
      };
      setGatewayRunning(Boolean(json.data?.running));
      setGatewayConnected(Boolean(json.data?.connected));
      setGatewayError(json.data?.lastError);
    }
  }

  async function syncMcpTools() {
    const res = await fetch('/api/mcp/sync', {method: 'POST'});
    if (!res.ok) {
      throw new Error(`MCP sync failed (HTTP ${res.status})`);
    }
    await runProbe();
  }

  const systems = buildSystemTiles(probe, persistence, {
    pollingRunning,
    pollingError,
    gatewayRunning,
    gatewayConnected,
    gatewayError,
    mcpServerCount,
    mcpToolCount,
  });
  const connectedCount = systems.filter((s) => s.status === 'ok').length;

  return {
    booting,
    probing,
    health,
    probeError,
    systems,
    connectedCount,
    pollingRunning,
    gatewayRunning,
    gatewayConnected,
    runProbe,
    toggleTelegramPolling,
    toggleDiscordGateway,
    syncMcpTools,
  };
}
