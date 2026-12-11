import {useState} from 'react';
import {ArrowLeft, Lock, Pencil, Plus, Sparkles, Trash2, Unlock} from 'lucide-react';
import {useTaskRoles} from '../hooks/useTaskRoles.ts';
import type {TaskRoleItem} from '../types/conversation.ts';
import {TaskRoleEditor} from './TaskRoleEditor.tsx';
import {TaskRoleSimulator} from './TaskRoleSimulator.tsx';

interface RolesViewProps {
  onBack: () => void;
  onRolesChanged?: () => void;
}

export function RolesView({onBack, onRolesChanged}: RolesViewProps) {
  const rolesApi = useTaskRoles(onRolesChanged);
  const [editingRole, setEditingRole] = useState<TaskRoleItem | null | 'new'>(null);

  return (
    <section className="mx-auto max-w-6xl px-6 py-8 space-y-6">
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
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-50">LilyAi Task Roles</h1>
            <p className="text-xs text-slate-400">
              Specialist role swapping per message with Auto unrestricted or Strict role-gated permissions.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={rolesApi.permissionMode === 'auto'}
            disabled={rolesApi.saving}
            onClick={() => void rolesApi.togglePermissionMode(rolesApi.permissionMode === 'auto' ? 'strict' : 'auto')}
            className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl border px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              rolesApi.permissionMode === 'auto'
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                : 'border-amber-500/60 bg-amber-500/15 text-amber-200'
            }`}
          >
            {rolesApi.permissionMode === 'auto'
              ? <Unlock className="h-4 w-4 shrink-0" aria-hidden="true" />
              : <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />}
            <span>{rolesApi.permissionMode === 'auto' ? 'Permissions: Auto' : 'Permissions: Strict'}</span>
          </button>
          <button
            type="button"
            aria-pressed={rolesApi.autoSwapEnabled}
            disabled={rolesApi.saving}
            onClick={() => void rolesApi.toggleAutoSwap(!rolesApi.autoSwapEnabled)}
            className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl border px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              rolesApi.autoSwapEnabled
                ? 'border-blue-500 bg-blue-600/20 text-blue-200'
                : 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{rolesApi.autoSwapEnabled ? 'Auto-Swap: On' : 'Auto-Swap: Pinned'}</span>
          </button>
          <button
            type="button"
            onClick={() => setEditingRole('new')}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>New Custom Role</span>
          </button>
        </div>
      </div>

      {rolesApi.error && (
        <div className="rounded-xl border border-red-900/60 bg-red-950/50 px-4 py-3 text-xs font-medium text-red-300">
          {rolesApi.error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.2fr_1fr] items-start">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 divide-y divide-slate-800">
          {rolesApi.loading ? (
            <p className="p-5 text-xs text-slate-400">Loading task roles...</p>
          ) : (
            rolesApi.roles.map((role) => (
              <div key={role.id} className="p-4 sm:p-5 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-100">{role.name}</div>
                    <p className="text-xs text-slate-400">
                      {role.roleTitle} · {role.tone} · {role.isBuiltIn ? 'built-in' : 'custom'}
                      {role.enabled === false ? ' · disabled' : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingRole(role)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 px-2.5 text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-slate-100 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    {!role.isBuiltIn && (
                      <button
                        type="button"
                        disabled={rolesApi.saving}
                        onClick={() => void rolesApi.deleteRole(role.id)}
                        aria-label={`Delete ${role.name}`}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 px-2.5 text-xs font-medium text-red-300 hover:border-red-800/70 hover:bg-red-950/40 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-xs text-slate-400 tabular-nums">
                  Tools: {(role.toolGroups ?? []).length > 0 ? role.toolGroups?.join(' · ') : 'default'}
                  {' · '}
                  Triggers: {(role.triggerKeywords ?? []).length}
                </p>
              </div>
            ))
          )}
        </div>

        <div className="space-y-5">
          {editingRole !== null && (
            <TaskRoleEditor
              key={editingRole === 'new' ? 'new' : editingRole.id}
              initialRole={editingRole === 'new' ? null : editingRole}
              saving={rolesApi.saving}
              onSave={async (payload) => {
                const saved = await rolesApi.saveRole(payload);
                if (saved) setEditingRole(null);
              }}
              onCancel={() => setEditingRole(null)}
            />
          )}

          <TaskRoleSimulator
            simulating={rolesApi.simulating}
            result={rolesApi.simResult}
            onSimulate={rolesApi.simulatePrompt}
          />
        </div>
      </div>
    </section>
  );
}
