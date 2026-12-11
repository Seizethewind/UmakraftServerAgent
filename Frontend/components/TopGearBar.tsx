import {useEffect, useRef, useState} from 'react';
import {Activity, Code2, FileText, Home, KeyRound, Layers, RefreshCw, Settings, Sparkles, UserCircle2, Users} from 'lucide-react';
import type {AppView} from '../types/system.ts';
import {
  CrossedWrenchesIcon,
  UmakraftEmblemIcon,
  WebChatCloudIcon,
} from './AppIcons.tsx';

interface TopGearBarProps {
  activeView: AppView;
  probing: boolean;
  onNavigate: (view: AppView) => void;
  onRefresh: () => void;
}

const MENU_ITEMS: ReadonlyArray<{id: AppView; label: string}> = [
  {id: 'home', label: 'Home'},
  {id: 'monitor', label: 'Live Monitor'},
  {id: 'roster', label: 'Member Roster'},
  {id: 'docs', label: 'Docs'},
  {id: 'keys', label: 'API Keys'},
  {id: 'coding-agent', label: 'Coding Agent'},
  {id: 'memory', label: 'Memory & Blueprint'},
  {id: 'roles', label: 'Task Roles'},
  {id: 'agent-profile', label: 'Agent Profile'},
  {id: 'webchat', label: 'WebChat'},
  {id: 'config', label: 'Config'},
  {id: 'settings', label: 'Settings'},
];

function MenuItemIcon({id}: {id: AppView}) {
  if (id === 'monitor') return <Activity className="h-5 w-5 text-emerald-400 shrink-0" aria-hidden="true" />;
  if (id === 'roster') return <Users className="h-5 w-5 text-sky-400 shrink-0" aria-hidden="true" />;
  if (id === 'docs') return <FileText className="h-5 w-5 text-amber-400 shrink-0" aria-hidden="true" />;
  if (id === 'keys') return <KeyRound className="h-5 w-5 text-blue-400 shrink-0" aria-hidden="true" />;
  if (id === 'coding-agent') return <Code2 className="h-5 w-5 text-blue-400 shrink-0" aria-hidden="true" />;
  if (id === 'memory') return <Layers className="h-5 w-5 text-violet-400 shrink-0" aria-hidden="true" />;
  if (id === 'roles') return <Sparkles className="h-5 w-5 text-cyan-400 shrink-0" aria-hidden="true" />;
  if (id === 'agent-profile') return <UserCircle2 className="h-5 w-5 text-blue-400 shrink-0" aria-hidden="true" />;
  if (id === 'webchat') return <WebChatCloudIcon className="h-6 w-6 text-blue-400 shrink-0" />;
  if (id === 'config') return <CrossedWrenchesIcon className="h-6 w-6 text-slate-200 shrink-0" />;
  if (id === 'settings') return <Settings className="h-5 w-5 text-slate-200 shrink-0" aria-hidden="true" />;
  return <Home className="h-5 w-5 text-slate-200 shrink-0" aria-hidden="true" />;
}

export function TopGearBar({
  activeView,
  probing,
  onNavigate,
  onRefresh,
}: TopGearBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false);
    }
    function handleClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    window.addEventListener('keydown', handleKey);
    window.addEventListener('mousedown', handleClick);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('mousedown', handleClick);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div ref={containerRef} className="relative flex items-center gap-3">
          <button
            type="button"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            aria-controls="umakraft-gear-menu"
            onClick={() => setMenuOpen((prev) => !prev)}
            className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border transition-all duration-150 active:scale-[0.96] cursor-pointer ${
              menuOpen
                ? 'border-blue-500 bg-slate-800 text-blue-400'
                : 'border-slate-800 bg-slate-900 text-slate-200 hover:border-slate-700 hover:bg-slate-800'
            }`}
          >
            <Settings
              className={`h-5 w-5 transition-transform duration-200 ${menuOpen ? 'rotate-45' : ''}`}
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onNavigate('home');
            }}
            className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl px-2 text-left transition-colors hover:bg-slate-900 cursor-pointer"
          >
            <UmakraftEmblemIcon className="h-7 w-7 text-blue-400 shrink-0" />
            <span className="text-sm font-semibold tracking-tight text-slate-100 whitespace-nowrap">
              Umakraft Server
            </span>
          </button>

          {menuOpen && (
            <nav
              id="umakraft-gear-menu"
              aria-label="Menu"
              className="absolute left-0 top-14 z-40 w-56 rounded-2xl border border-slate-700 bg-slate-900 p-2 shadow-2xl shadow-black/60"
            >
              <div className="px-3 py-1.5 text-[11px] font-mono uppercase tracking-[0.18em] text-slate-400">
                Menu
              </div>
              <div className="mt-1 flex flex-col gap-1">
                {MENU_ITEMS.map((item) => {
                  const active = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onNavigate(item.id);
                        setMenuOpen(false);
                      }}
                      className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
                          : 'text-slate-200 hover:bg-slate-800 border border-transparent'
                      }`}
                    >
                      <span className="flex h-7 w-7 items-center justify-center">
                        <MenuItemIcon id={item.id} />
                      </span>
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </nav>
          )}
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={probing}
          aria-label="Refresh system status"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-700 hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${probing ? 'animate-spin text-blue-400' : 'text-slate-400'}`} aria-hidden="true" />
          <span className="hidden sm:inline">{probing ? 'Probing...' : 'Refresh'}</span>
        </button>
      </div>
    </header>
  );
}
