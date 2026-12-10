import {useCallback, useEffect, useRef, useState} from 'react';
import type {
  CodingAgentRunResult,
  CodingAgentStepEvent,
  CodingWorkspaceInspection,
  CodingWorkspaceSummary,
} from '../types/codingAgent.ts';

export function useCodingAgent() {
  const [workspaces, setWorkspaces] = useState<CodingWorkspaceSummary[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [inspection, setInspection] = useState<CodingWorkspaceInspection | null>(null);
  const [loading, setLoading] = useState(true);
  const [inspecting, setInspecting] = useState(false);
  const [running, setRunning] = useState(false);
  const [rollingBack, setRollingBack] = useState(false);
  const [steps, setSteps] = useState<CodingAgentStepEvent[]>([]);
  const [assistantText, setAssistantText] = useState('');
  const [activeCheckpointId, setActiveCheckpointId] = useState<string | null>(null);
  const [activeBranch, setActiveBranch] = useState<string | null>(null);
  const [runResult, setRunResult] = useState<CodingAgentRunResult | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  const loadWorkspaces = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/lilyai/coding-agent/workspaces');
      const json = (await res.json()) as {ok: boolean; data?: CodingWorkspaceSummary[]; error?: string};
      if (!res.ok || !json.ok) throw new Error(json.error ?? 'Failed to load workspaces.');
      const list = json.data ?? [];
      setWorkspaces(list);
      setSelectedId((prev) => (prev && list.some((w) => w.serverId === prev) ? prev : list[0]?.serverId ?? ''));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load coding workspaces.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspaces();
  }, [loadWorkspaces]);

  const inspectWorkspace = useCallback(async (serverId: string) => {
    if (!serverId) return;
    setInspecting(true);
    setError('');
    try {
      const res = await fetch('/api/lilyai/coding-agent/inspect', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({serverId}),
      });
      const json = (await res.json()) as {ok: boolean; data?: CodingWorkspaceInspection; error?: string};
      if (!res.ok || !json.ok || !json.data) throw new Error(json.error ?? 'Inspect failed.');
      setInspection(json.data);
      if (json.data.branch) setActiveBranch(json.data.branch);
      await loadWorkspaces();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Workspace inspect failed.');
    } finally {
      setInspecting(false);
    }
  }, [loadWorkspaces]);

  async function runTask(params: {
    serverId: string;
    objective: string;
    autoCheckpoint: boolean;
    isolateBranch: boolean;
  }) {
    if (!params.serverId || !params.objective.trim()) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setError('');
    setNotice('');
    setSteps([]);
    setAssistantText('');
    setRunResult(null);
    setActiveCheckpointId(null);

    try {
      const res = await fetch('/api/lilyai/coding-agent/run', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(params),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) throw new Error(`Agent run failed (HTTP ${res.status}).`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const {done, value} = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, {stream: true});
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const payload = trimmed.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const ev = JSON.parse(payload) as CodingAgentStepEvent & {result?: CodingAgentRunResult};
            if (ev.type === ('result' as unknown)) {
              if (ev.result) {
                setRunResult(ev.result);
                if (ev.result.answer) setAssistantText(ev.result.answer);
                if (ev.result.checkpointId) setActiveCheckpointId(ev.result.checkpointId);
                if (ev.result.branch) setActiveBranch(ev.result.branch);
              }
              continue;
            }
            if (ev.type === 'delta') {
              setAssistantText((prev) => prev + ev.message);
              continue;
            }
            if (ev.checkpointId) setActiveCheckpointId(ev.checkpointId);
            if (ev.branch) setActiveBranch(ev.branch);
            setSteps((prev) => [...prev, ev]);
          } catch {
            // Ignore malformed SSE chunks
          }
        }
      }
      await inspectWorkspace(params.serverId);
    } catch (err) {
      if ((err as {name?: string})?.name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Coding agent execution failed.');
      }
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  }

  function stopRun() {
    abortRef.current?.abort();
  }

  async function rollback(serverId: string, checkpointId: string) {
    setRollingBack(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/lilyai/coding-agent/rollback', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({serverId, checkpointId}),
      });
      const json = (await res.json()) as {ok: boolean; output?: string; error?: string};
      if (!res.ok || !json.ok) throw new Error(json.error ?? 'Rollback failed.');
      setNotice(`Rolled back workspace to checkpoint ${checkpointId}.`);
      await inspectWorkspace(serverId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rollback failed.');
    } finally {
      setRollingBack(false);
    }
  }

  return {
    workspaces,
    selectedId,
    setSelectedId,
    inspection,
    loading,
    inspecting,
    running,
    rollingBack,
    steps,
    assistantText,
    activeCheckpointId,
    activeBranch,
    runResult,
    error,
    notice,
    loadWorkspaces,
    inspectWorkspace,
    runTask,
    stopRun,
    rollback,
  };
}
