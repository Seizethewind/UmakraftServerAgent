import {useCallback, useEffect, useState} from 'react';
import type {LiveMonitorPayload} from '../types/monitor.ts';

export function useLiveMonitor(pollIntervalMs = 2000) {
  const [data, setData] = useState<LiveMonitorPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchLive = useCallback(async () => {
    try {
      const res = await fetch('/api/lilyai/monitor/live');
      const json = (await res.json()) as {
        ok: boolean;
        data?: LiveMonitorPayload;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error ?? `HTTP ${res.status}`);
      }
      setData(json.data);
      setError('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load live monitor.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchLive();
    const timer = window.setInterval(() => {
      void fetchLive();
    }, pollIntervalMs);
    return () => window.clearInterval(timer);
  }, [fetchLive, pollIntervalMs]);

  return {data, loading, error, refresh: fetchLive};
}
