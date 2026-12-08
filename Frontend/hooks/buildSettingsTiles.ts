import type {
  EmbeddingProbeReport,
  PersistenceStatusData,
  SettingsTileId,
} from '../types/persistence.ts';
import type {HealthSnapshot, ProbeStatus} from '../types/system.ts';

export interface SettingsTileMeta {
  id: SettingsTileId;
  name: string;
  status: ProbeStatus;
  label: string;
}

export function buildSettingsTiles(params: {
  status: PersistenceStatusData | null;
  error: string;
  lastExportAt: string | null;
  embeddingProbe: EmbeddingProbeReport | null;
  health: HealthSnapshot | null;
  probeError: string;
}): SettingsTileMeta[] {
  const {status, error, lastExportAt, embeddingProbe, health, probeError} = params;

  const neonStatus: ProbeStatus = error
    ? 'error'
    : status?.neonConnected
      ? 'ok'
      : 'unconfigured';
  const neonLabel = error
    ? 'Error'
    : status?.neonConnected
      ? 'Connected'
      : status?.mode === 'json'
        ? 'Fallback'
        : 'Checking';

  const backupStatus: ProbeStatus = status ? 'ok' : 'unconfigured';
  const backupLabel = lastExportAt
    ? 'Exported'
    : status?.lastSyncAt
      ? 'Synced'
      : 'Ready';

  const searchStatus: ProbeStatus = !embeddingProbe
    ? 'unconfigured'
    : embeddingProbe.ok
      ? 'ok'
      : 'error';
  const searchLabel = !embeddingProbe
    ? 'Checking'
    : embeddingProbe.ok
      ? 'Ready'
      : 'Error';

  const healthStatus: ProbeStatus = health ? 'ok' : probeError ? 'error' : 'unconfigured';
  const healthLabel = health ? 'Healthy' : probeError ? 'Error' : 'Pending';

  return [
    {id: 'neon', name: 'Neon DB', status: neonStatus, label: neonLabel},
    {id: 'backup', name: 'Backup', status: backupStatus, label: backupLabel},
    {id: 'search', name: 'Search', status: searchStatus, label: searchLabel},
    {id: 'health', name: 'Health', status: healthStatus, label: healthLabel},
  ];
}
