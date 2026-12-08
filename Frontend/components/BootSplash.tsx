import {UmakraftEmblemIcon} from './AppIcons.tsx';

interface BootSplashProps {
  probing: boolean;
}

export function BootSplash({probing}: BootSplashProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950 px-6 text-slate-100"
    >
      <div className="flex flex-col items-center gap-6 text-center">
        <div className="flex h-24 w-24 items-center justify-center rounded-3xl border border-slate-800 bg-slate-900 shadow-2xl shadow-blue-950/30">
          <UmakraftEmblemIcon className="h-14 w-14 text-blue-400" />
        </div>

        <div className="space-y-2">
          <h1 className="text-4xl font-bold tracking-tight text-slate-50 sm:text-5xl text-balance">
            Umakraft Server
          </h1>
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-slate-400">
            {probing ? 'Initializing Systems' : 'Systems Ready'}
          </p>
        </div>

        <div className="h-1 w-48 overflow-hidden rounded bg-slate-800">
          <div
            className={`h-full bg-blue-500 transition-all duration-500 ${
              probing ? 'w-2/3' : 'w-full'
            }`}
          />
        </div>
      </div>
    </div>
  );
}
