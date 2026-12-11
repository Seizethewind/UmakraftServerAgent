import {BookOpen, Bot, Code2, Lock, Sparkles, Terminal, Unlock, Wrench} from 'lucide-react';
import type {ProfileId, RolePermissionMode, TaskRoleItem} from '../types/conversation.ts';

interface WebChatRoleBarProps {
  profileId: ProfileId;
  autoSwapEnabled: boolean;
  permissionMode: RolePermissionMode;
  taskRoles: TaskRoleItem[];
  resolvedProfileId: ProfileId;
  resolvedProfileName?: string;
  onToggleAutoSwap: (enabled: boolean) => Promise<void> | void;
  onTogglePermissionMode: (mode: RolePermissionMode) => Promise<void> | void;
  onProfileChange: (profile: ProfileId) => Promise<void> | void;
}

const FALLBACK_ROLES: ReadonlyArray<{id: string; name: string}> = [
  {id: 'lily', name: 'LilyAi'},
  {id: 'coder', name: 'Coder'},
  {id: 'researcher', name: 'Researcher'},
  {id: 'operator', name: 'Operator'},
];

function RoleIcon({id}: {id: ProfileId}) {
  if (id === 'coder') return <Code2 className="h-4 w-4 shrink-0" aria-hidden="true" />;
  if (id === 'researcher') return <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />;
  if (id === 'operator') return <Terminal className="h-4 w-4 shrink-0" aria-hidden="true" />;
  if (id !== 'lily') return <Wrench className="h-4 w-4 shrink-0" aria-hidden="true" />;
  return <Bot className="h-4 w-4 shrink-0" aria-hidden="true" />;
}

export function WebChatRoleBar({
  profileId,
  autoSwapEnabled,
  permissionMode,
  taskRoles,
  resolvedProfileId,
  resolvedProfileName,
  onToggleAutoSwap,
  onTogglePermissionMode,
  onProfileChange,
}: WebChatRoleBarProps) {
  const roles = taskRoles.length > 0
    ? taskRoles.filter((r) => r.enabled !== false)
    : FALLBACK_ROLES;

  const activeName =
    resolvedProfileName ??
    roles.find((r) => r.id === resolvedProfileId)?.name ??
    resolvedProfileId;

  return (
    <div className="space-y-1.5">
      <div role="group" aria-label="Task role mode" className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          aria-pressed={autoSwapEnabled}
          onClick={() => void onToggleAutoSwap(!autoSwapEnabled)}
          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            autoSwapEnabled
              ? 'border-blue-500 bg-blue-600/20 text-blue-200'
              : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700 hover:bg-slate-800'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Auto</span>
        </button>

        <button
          type="button"
          aria-pressed={permissionMode === 'auto'}
          onClick={() => void onTogglePermissionMode(permissionMode === 'auto' ? 'strict' : 'auto')}
          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            permissionMode === 'auto'
              ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-200'
              : 'border-amber-500/50 bg-amber-500/10 text-amber-200'
          }`}
        >
          {permissionMode === 'auto'
            ? <Unlock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            : <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
          <span>{permissionMode === 'auto' ? 'Permissions: Auto' : 'Permissions: Strict'}</span>
        </button>

        {roles.map((role) => {
          const isSelected = !autoSwapEnabled && profileId === role.id;
          const isAutoActive = autoSwapEnabled && resolvedProfileId === role.id;
          return (
            <button
              key={role.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => void onProfileChange(role.id)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isSelected
                  ? 'border-blue-500 bg-blue-600/20 text-blue-200'
                  : isAutoActive
                    ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-200'
                    : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700 hover:bg-slate-800 hover:text-slate-100'
              }`}
            >
              <RoleIcon id={role.id} />
              <span>{role.id === 'lily' ? 'Lily' : role.name}</span>
            </button>
          );
        })}
      </div>

      <p className="text-[11px] text-slate-400">
        {autoSwapEnabled
          ? `Auto-swap active · Last: ${activeName}`
          : `Locked role: ${roles.find((r) => r.id === profileId)?.name ?? profileId} · Click Auto to resume`}
        {' · '}
        {permissionMode === 'auto' ? 'Tools & swaps unrestricted' : 'Strict role gating'}
      </p>
    </div>
  );
}
