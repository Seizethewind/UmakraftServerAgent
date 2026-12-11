import {useCallback, useEffect, useState} from 'react';
import type {RolePermissionMode, TaskRoleItem, TaskRoleStateResponse, ToolFocusGroup} from '../types/conversation.ts';

export interface RoleSimulationResult {
  profile: TaskRoleItem;
  autoSwapped: boolean;
  reason: string;
  matchedSignals: string[];
  score: number;
  topic: string;
  focusToolGroups: ToolFocusGroup[];
}

export function useTaskRoles(onChanged?: () => void) {
  const [autoSwapEnabled, setAutoSwapEnabled] = useState(true);
  const [permissionMode, setPermissionMode] = useState<RolePermissionMode>('auto');
  const [activeProfileId, setActiveProfileId] = useState('lily');
  const [roles, setRoles] = useState<TaskRoleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [simResult, setSimResult] = useState<RoleSimulationResult | null>(null);
  const [simulating, setSimulating] = useState(false);

  const loadRoles = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/lilyai/roles/task');
      const json = (await res.json()) as {ok: boolean; data?: TaskRoleStateResponse; error?: string};
      if (!res.ok || !json.ok || !json.data) throw new Error(json.error ?? `HTTP ${res.status}`);
      setAutoSwapEnabled(json.data.autoSwapEnabled);
      if (json.data.permissionMode) setPermissionMode(json.data.permissionMode);
      setActiveProfileId(json.data.activeProfileId);
      setRoles(json.data.profiles);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load task roles.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRoles();
  }, [loadRoles]);

  async function toggleAutoSwap(enabled: boolean) {
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/lilyai/roles/task/auto', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({enabled}),
      });
      const json = (await res.json()) as {ok: boolean; data?: {autoSwapEnabled: boolean; activeProfileId: string}; error?: string};
      if (!res.ok || !json.ok || !json.data) throw new Error(json.error ?? `HTTP ${res.status}`);
      setAutoSwapEnabled(json.data.autoSwapEnabled);
      setActiveProfileId(json.data.activeProfileId);
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update auto-swap setting.');
    } finally {
      setSaving(false);
    }
  }

  async function togglePermissionMode(mode: RolePermissionMode) {
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/lilyai/roles/permission', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({mode}),
      });
      const json = (await res.json()) as {ok: boolean; data?: {permissionMode: RolePermissionMode}; error?: string};
      if (!res.ok || !json.ok || !json.data) throw new Error(json.error ?? `HTTP ${res.status}`);
      setPermissionMode(json.data.permissionMode);
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update permission mode.');
    } finally {
      setSaving(false);
    }
  }

  async function saveRole(payload: Partial<TaskRoleItem> & {name: string}): Promise<TaskRoleItem | null> {
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/lilyai/roles/task', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {ok: boolean; data?: TaskRoleItem; error?: string};
      if (!res.ok || !json.ok || !json.data) throw new Error(json.error ?? `HTTP ${res.status}`);
      await loadRoles();
      onChanged?.();
      return json.data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save task role.');
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function deleteRole(id: string): Promise<boolean> {
    setSaving(true);
    setError('');
    try {
      const res = await fetch(`/api/lilyai/roles/task/${encodeURIComponent(id)}`, {method: 'DELETE'});
      const json = (await res.json()) as {ok: boolean; error?: string};
      if (!res.ok || !json.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      await loadRoles();
      onChanged?.();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete custom role.');
      return false;
    }
  }

  async function simulatePrompt(text: string) {
    if (!text.trim()) return;
    setSimulating(true);
    setError('');
    try {
      const res = await fetch('/api/lilyai/roles/task/simulate', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({text}),
      });
      const json = (await res.json()) as {ok: boolean; data?: RoleSimulationResult; error?: string};
      if (!res.ok || !json.ok || !json.data) throw new Error(json.error ?? `HTTP ${res.status}`);
      setSimResult(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed.');
    } finally {
      setSimulating(false);
    }
  }

  return {
    autoSwapEnabled,
    permissionMode,
    activeProfileId,
    roles,
    loading,
    saving,
    error,
    simResult,
    simulating,
    loadRoles,
    toggleAutoSwap,
    togglePermissionMode,
    saveRole,
    deleteRole,
    simulatePrompt,
  };
}
