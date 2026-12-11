import {Activity, CheckCircle2, ChevronRight, Layers, Settings, Users} from 'lucide-react';
import type {AppView} from '../types/system.ts';
import {
  CrossedWrenchesIcon,
  UmakraftEmblemIcon,
  WebChatCloudIcon,
} from './AppIcons.tsx';

interface LauncherHomeProps {
  connectedCount: number;
  totalCount: number;
  onNavigate: (view: AppView) => void;
}

export function LauncherHome({
  connectedCount,
  totalCount,
  onNavigate,
}: LauncherHomeProps) {
  return (
    <section
      aria-label="Umakraft Server Launcher"
      className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-4xl flex-col items-center justify-between px-6 pt-10 pb-6"
    >
      <div className="flex flex-1 flex-col items-center justify-center w-full">
        <div className="flex flex-col items-center text-center space-y-5 mb-14">
          <UmakraftEmblemIcon className="h-16 w-16 text-blue-400" />
          <h1 className="text-[clamp(2.5rem,6vw,4.5rem)] font-bold tracking-tight leading-[1.05] text-slate-50 text-balance">
            Umakraft Server
          </h1>
          <div className="inline-flex items-center gap-2 text-sm font-medium text-slate-400">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span className="font-mono tabular-nums text-slate-300">
              {connectedCount} of {totalCount} Systems Connected
            </span>
          </div>
        </div>

        <div className="grid w-full max-w-2xl grid-cols-3 gap-5 sm:gap-10 justify-items-center">
          <button
            type="button"
            onClick={() => onNavigate('webchat')}
            className="group flex flex-col items-center gap-3.5 focus:outline-none cursor-pointer"
          >
            <span className="flex h-24 w-24 sm:h-32 sm:w-32 items-center justify-center rounded-3xl border border-slate-800 bg-slate-900 text-blue-400 shadow-lg shadow-black/40 transition-all duration-150 group-hover:border-blue-500/70 group-hover:bg-slate-800/90 group-hover:-translate-y-0.5 group-active:scale-[0.96] group-focus-visible:ring-2 group-focus-visible:ring-blue-500">
              <WebChatCloudIcon className="h-12 w-12 sm:h-16 sm:w-16" />
            </span>
            <span className="text-sm sm:text-base font-semibold tracking-tight text-slate-100 group-hover:text-blue-300 transition-colors">
              WebChat
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('config')}
            className="group flex flex-col items-center gap-3.5 focus:outline-none cursor-pointer"
          >
            <span className="flex h-24 w-24 sm:h-32 sm:w-32 items-center justify-center rounded-3xl border border-slate-800 bg-slate-900 text-slate-100 shadow-lg shadow-black/40 transition-all duration-150 group-hover:border-blue-500/70 group-hover:bg-slate-800/90 group-hover:-translate-y-0.5 group-active:scale-[0.96] group-focus-visible:ring-2 group-focus-visible:ring-blue-500">
              <CrossedWrenchesIcon className="h-12 w-12 sm:h-16 sm:w-16" />
            </span>
            <span className="text-sm sm:text-base font-semibold tracking-tight text-slate-100 group-hover:text-blue-300 transition-colors">
              Config
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="group flex flex-col items-center gap-3.5 focus:outline-none cursor-pointer"
          >
            <span className="flex h-24 w-24 sm:h-32 sm:w-32 items-center justify-center rounded-3xl border border-slate-800 bg-slate-900 text-slate-200 shadow-lg shadow-black/40 transition-all duration-150 group-hover:border-blue-500/70 group-hover:bg-slate-800/90 group-hover:-translate-y-0.5 group-active:scale-[0.96] group-focus-visible:ring-2 group-focus-visible:ring-blue-500">
              <Settings className="h-11 w-11 sm:h-14 sm:w-14 stroke-[1.75]" aria-hidden="true" />
            </span>
            <span className="text-sm sm:text-base font-semibold tracking-tight text-slate-100 group-hover:text-blue-300 transition-colors">
              Settings
            </span>
          </button>
        </div>
      </div>

      <nav aria-label="Bottom LilyAi menu" className="mt-10 flex w-full flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={() => onNavigate('monitor')}
          className="group flex min-h-[48px] items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/95 px-5 py-2.5 shadow-lg shadow-black/40 transition-all duration-150 hover:border-blue-500/70 hover:bg-slate-800 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-800 bg-slate-950">
            <UmakraftEmblemIcon className="h-5 w-5 text-blue-400" />
          </span>
          <span className="text-sm font-semibold tracking-tight text-slate-100">LilyAi</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
            <Activity className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Live Monitor</span>
          </span>
          <ChevronRight className="h-4 w-4 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-300" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('roster')}
          className="group flex min-h-[48px] items-center gap-2.5 rounded-2xl border border-slate-800 bg-slate-900/95 px-5 py-2.5 shadow-lg shadow-black/40 transition-all duration-150 hover:border-blue-500/70 hover:bg-slate-800 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
        >
          <Users className="h-4 w-4 text-sky-400 shrink-0" aria-hidden="true" />
          <span className="text-sm font-semibold tracking-tight text-slate-100">Member Roster</span>
          <ChevronRight className="h-4 w-4 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-300" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('memory')}
          className="group flex min-h-[48px] items-center gap-2.5 rounded-2xl border border-slate-800 bg-slate-900/95 px-5 py-2.5 shadow-lg shadow-black/40 transition-all duration-150 hover:border-blue-500/70 hover:bg-slate-800 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
        >
          <Layers className="h-4 w-4 text-violet-400 shrink-0" aria-hidden="true" />
          <span className="text-sm font-semibold tracking-tight text-slate-100 whitespace-nowrap">Memory &amp; Blueprint</span>
          <ChevronRight className="h-4 w-4 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-300" aria-hidden="true" />
        </button>
      </nav>
    </section>
  );
}
