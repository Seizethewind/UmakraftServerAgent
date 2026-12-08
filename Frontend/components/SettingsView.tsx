import {useState} from 'react';
import {
  Activity,
  AlertCircle,
  Archive,
  ArrowLeft,
  CheckCircle2,
  Database,
  MinusCircle,
  RefreshCw,
  Search,
  Settings,
} from 'lucide-react';
import {buildSettingsTiles} from '../hooks/buildSettingsTiles.ts';
import {usePersistenceConsole} from '../hooks/usePersistenceConsole.ts';
import type {SettingsTileId} from '../types/persistence.ts';
import type {HealthSnapshot, ProbeStatus} from '../types/system.ts';
import {BackupPanel} from './BackupPanel.tsx';
import {HealthTilePanel} from './HealthTilePanel.tsx';
import {HybridSearchPanel} from './HybridSearchPanel.tsx';
import {NeonDbPanel} from './NeonDbPanel.tsx';

interface SettingsViewProps {
  health: HealthSnapshot | null;
  probing: boolean;
  probeError: string;
  onBack: () => void;
  onRefresh: () => void;
}

function TileGlyph({id}: {id: SettingsTileId}) {
  if (id === 'neon') return <Database className="h-10 w-10 text-emerald-400 stroke-[1.75]" aria-hidden="true" />;
  if (id === 'backup') return <Archive className="h-10 w-10 text-blue-400 stroke-[1.75]" aria-hidden="true" />;
  if (id === 'search') return <Search className="h-10 w-10 text-violet-400 stroke-[1.75]" aria-hidden="true" />;
  return <Activity className="h-10 w-10 text-sky-400 stroke-[1.75]" aria-hidden="true" />;
}

function TileStatusRow({status, label}: {status: ProbeStatus; label: string}) {
  const cls =
    status === 'ok'
      ? 'text-emerald-400'
      : status === 'error'
        ? 'text-red-400'
        : 'text-amber-400';
  const Icon =
    status === 'ok' ? CheckCircle2 : status === 'error' ? AlertCircle : MinusCircle;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${cls}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function SettingsView({
  health,
  probing,
  probeError,
  onBack,
  onRefresh,
}: SettingsViewProps) {
  const [selectedTile, setSelectedTile] = useState<SettingsTileId>('neon');
  const persistence = usePersistenceConsole();
  const tiles = buildSettingsTiles({
    status: persistence.status,
    error: persistence.error,
    lastExportAt: persistence.lastExportAt,
    embeddingProbe: persistence.embeddingProbe,
    health,
    probeError,
  });
  const refreshing = probing || persistence.loading || persistence.probingEmbedding;

  return (
    <section className="mx-auto max-w-5xl px-6 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to launcher"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-200 hover:border-slate-700 hover:bg-slate-800 cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="flex items-center gap-3">
            <Settings className="h-7 w-7 text-blue-400 shrink-0" aria-hidden="true" />
            <h1 className="text-2xl font-bold tracking-tight text-slate-50">Settings</h1>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onRefresh();
            void persistence.refreshStatus();
            void persistence.probeEmbedding();
          }}
          disabled={refreshing}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {tiles.map((tile) => {
          const active = tile.id === selectedTile;
          return (
            <button
              key={tile.id}
              type="button"
              onClick={() => setSelectedTile(tile.id)}
              className={`group flex flex-col items-center gap-2.5 rounded-2xl border p-4 text-center transition-all duration-150 active:scale-[0.97] cursor-pointer ${
                active
                  ? 'border-blue-500 bg-slate-800/90 shadow-lg shadow-blue-950/20'
                  : 'border-slate-800 bg-slate-900 hover:border-slate-700 hover:bg-slate-800/60'
              }`}
            >
              <span className="flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-800 bg-slate-950/80">
                <TileGlyph id={tile.id} />
              </span>
              <span className="text-sm font-semibold text-slate-100">{tile.name}</span>
              <TileStatusRow status={tile.status} label={tile.label} />
            </button>
          );
        })}
      </div>

      {selectedTile === 'neon' && (
        <NeonDbPanel
          status={persistence.status}
          loading={persistence.loading}
          error={persistence.error}
          embeddingProbe={persistence.embeddingProbe}
          probingEmbedding={persistence.probingEmbedding}
          exporting={persistence.exporting}
          onProbeEmbedding={() => void persistence.probeEmbedding()}
          onExport={() => void persistence.exportSnapshot()}
        />
      )}

      {selectedTile === 'backup' && (
        <BackupPanel
          status={persistence.status}
          exporting={persistence.exporting}
          lastExportAt={persistence.lastExportAt}
          error={persistence.error}
          onExport={() => void persistence.exportSnapshot()}
        />
      )}

      {selectedTile === 'search' && (
        <HybridSearchPanel
          query={persistence.query}
          searching={persistence.searching}
          searchMode={persistence.searchMode}
          hits={persistence.hits}
          searchError={persistence.searchError}
          hasSearched={persistence.hasSearched}
          embeddingProbe={persistence.embeddingProbe}
          probingEmbedding={persistence.probingEmbedding}
          onQueryChange={persistence.setQuery}
          onSearch={(q) => void persistence.runHybridSearch(q)}
          onProbeEmbedding={() => void persistence.probeEmbedding()}
        />
      )}

      {selectedTile === 'health' && (
        <HealthTilePanel
          health={health}
          probing={probing}
          probeError={probeError}
          onRefresh={onRefresh}
        />
      )}
    </section>
  );
}
