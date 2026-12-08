import {useCallback, useEffect, useState} from 'react';
import type {
  EmbeddingProbeReport,
  HybridSearchHit,
  PersistenceDriverMode,
  PersistenceStatusData,
} from '../types/persistence.ts';

export function usePersistenceConsole() {
  const [status, setStatus] = useState<PersistenceStatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [lastExportAt, setLastExportAt] = useState<string | null>(null);

  const [embeddingProbe, setEmbeddingProbe] = useState<EmbeddingProbeReport | null>(null);
  const [probingEmbedding, setProbingEmbedding] = useState(false);

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchMode, setSearchMode] = useState<PersistenceDriverMode | null>(null);
  const [hits, setHits] = useState<HybridSearchHit[]>([]);
  const [searchError, setSearchError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);

  const refreshStatus = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/lilyai/persistence/status');
      const json = (await res.json()) as {
        ok: boolean;
        data?: PersistenceStatusData;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error ?? `HTTP ${res.status}`);
      }
      setStatus(json.data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load persistence status.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const probeEmbedding = useCallback(async () => {
    setProbingEmbedding(true);
    try {
      const res = await fetch('/api/lilyai/persistence/probe-embedding', {
        method: 'POST',
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: EmbeddingProbeReport;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error ?? `HTTP ${res.status}`);
      }
      setEmbeddingProbe(json.data);
    } catch (err) {
      setEmbeddingProbe({
        ok: false,
        provider: 'none',
        model: 'error',
        dimensions: 0,
        latencyMs: 0,
        error: err instanceof Error ? err.message : 'Embedding probe failed.',
      });
    } finally {
      setProbingEmbedding(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
    void probeEmbedding();
  }, [refreshStatus, probeEmbedding]);

  async function runHybridSearch(searchText: string) {
    const clean = searchText.trim();
    if (!clean) {
      setHits([]);
      setHasSearched(false);
      setSearchError('');
      return;
    }
    setSearching(true);
    setSearchError('');
    setHasSearched(true);
    try {
      const params = new URLSearchParams({q: clean, limit: '8'});
      const res = await fetch(`/api/lilyai/persistence/search?${params.toString()}`);
      const json = (await res.json()) as {
        ok: boolean;
        data?: {mode: PersistenceDriverMode; hits: HybridSearchHit[]};
        error?: string;
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error ?? `HTTP ${res.status}`);
      }
      setSearchMode(json.data.mode);
      setHits(json.data.hits);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearching(false);
    }
  }

  async function exportSnapshot() {
    setExporting(true);
    setError('');
    try {
      const res = await fetch('/api/lilyai/persistence/snapshot');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      anchor.href = url;
      anchor.download = `lilyai-backup-${stamp}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setLastExportAt(new Date().toISOString());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Snapshot export failed.');
    } finally {
      setExporting(false);
    }
  }

  return {
    status,
    loading,
    error,
    exporting,
    lastExportAt,
    embeddingProbe,
    probingEmbedding,
    query,
    setQuery,
    searching,
    searchMode,
    hits,
    searchError,
    hasSearched,
    refreshStatus,
    probeEmbedding,
    runHybridSearch,
    exportSnapshot,
  };
}
