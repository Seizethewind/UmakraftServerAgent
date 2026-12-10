import type {ModelCircuitStatus, ModelHealthStatus} from '../types/gateway.ts';

function statusClass(status: ModelCircuitStatus): string {
  if (status === 'healthy') return 'text-emerald-400';
  if (status === 'cooldown') return 'text-red-400';
  return 'text-amber-400';
}

export function RouterHealthStrip({health}: {health: ModelHealthStatus[]}) {
  if (health.length === 0) return null;
  return (
    <div className="divide-y divide-slate-800/80 px-5 py-2">
      {health.map((item) => (
        <div key={item.modelId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
          <span className="font-mono text-slate-200">{item.modelId}</span>
          <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-slate-400">
            <span className={statusClass(item.status)}>{item.status}</span>
            <span>· failovers {item.totalFailovers}</span>
            <span>· recovered {item.recoveredStreams}</span>
            {item.lastError && <span className="text-red-400 truncate max-w-[240px]">· {item.lastError}</span>}
          </div>
        </div>
      ))}
    </div>
  );
}
