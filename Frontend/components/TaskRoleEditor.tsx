import {useState, type FormEvent} from 'react';
import type {PersonalityTone, TaskRoleItem, ToolFocusGroup} from '../types/conversation.ts';

interface TaskRoleEditorProps {
  initialRole: TaskRoleItem | null;
  saving: boolean;
  onSave: (payload: Partial<TaskRoleItem> & {name: string}) => Promise<void>;
  onCancel: () => void;
}

const TOOL_GROUPS: ReadonlyArray<{id: ToolFocusGroup; label: string}> = [
  {id: 'coding_mcp', label: 'Coding & MCP'},
  {id: 'project_read', label: 'Project Blueprint'},
  {id: 'web', label: 'Web Research'},
  {id: 'knowledge', label: 'Knowledge'},
  {id: 'ops', label: 'Discord / Ops'},
  {id: 'memory', label: 'Memory'},
  {id: 'tasks', label: 'Tasks'},
  {id: 'roster', label: 'Roster'},
];

const TONES: ReadonlyArray<{id: PersonalityTone; label: string}> = [
  {id: 'warm', label: 'Warm'},
  {id: 'technical', label: 'Technical'},
  {id: 'concise', label: 'Concise'},
  {id: 'playful', label: 'Playful'},
];

export function TaskRoleEditor({initialRole, saving, onSave, onCancel}: TaskRoleEditorProps) {
  const [name, setName] = useState(initialRole?.name ?? '');
  const [roleTitle, setRoleTitle] = useState(initialRole?.roleTitle ?? '');
  const [tone, setTone] = useState<PersonalityTone>(initialRole?.tone ?? 'technical');
  const [greeting, setGreeting] = useState(initialRole?.greeting ?? '');
  const [keywordsText, setKeywordsText] = useState((initialRole?.triggerKeywords ?? []).join(', '));
  const [rulesText, setRulesText] = useState((initialRole?.behaviorRules ?? []).join('\n'));
  const [toolGroups, setToolGroups] = useState<ToolFocusGroup[]>(
    initialRole?.toolGroups?.length ? initialRole.toolGroups : ['memory', 'knowledge'],
  );
  const [enabled, setEnabled] = useState(initialRole?.enabled ?? true);

  function toggleGroup(groupId: ToolFocusGroup) {
    setToolGroups((prev) =>
      prev.includes(groupId) ? prev.filter((g) => g !== groupId) : [...prev, groupId],
    );
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || saving) return;
    await onSave({
      id: initialRole?.id,
      name: name.trim(),
      roleTitle: roleTitle.trim() || 'Specialist Assistant',
      tone,
      greeting: greeting.trim(),
      enabled: initialRole?.id === 'lily' ? true : enabled,
      toolGroups,
      triggerKeywords: keywordsText.split(',').map((s) => s.trim()).filter(Boolean),
      behaviorRules: rulesText.split('\n').map((s) => s.trim()).filter(Boolean),
    });
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-100">
          {initialRole ? `Edit Role · ${initialRole.name}` : 'New Custom Task Role'}
        </h2>
        <button
          type="button" onClick={onCancel}
          className="text-xs font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
        >
          Cancel
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs">
          <span className="text-slate-400">Role Name</span>
          <input
            type="text" required value={name} onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Raid Planner"
            className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
          />
        </label>
        <label className="space-y-1 text-xs">
          <span className="text-slate-400">Tone</span>
          <select
            value={tone} onChange={(e) => setTone(e.target.value as PersonalityTone)}
            className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
          >
            {TONES.map((t) => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </select>
        </label>
      </div>

      <label className="block space-y-1 text-xs">
        <span className="text-slate-400">Role Title</span>
        <input
          type="text" value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)}
          placeholder="e.g. Club Strategy & Matchup Coordinator"
          className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
        />
      </label>

      <label className="block space-y-1 text-xs">
        <span className="text-slate-400">Trigger Keywords (comma-separated)</span>
        <input
          type="text" value={keywordsText} onChange={(e) => setKeywordsText(e.target.value)}
          disabled={initialRole?.id === 'lily'}
          placeholder="e.g. raid, tournament, matchup, strategy"
          className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500 disabled:opacity-50"
        />
      </label>

      <div className="space-y-1.5 text-xs">
        <span className="text-slate-400">Prioritized Tool Groups</span>
        <div className="flex flex-wrap gap-1.5">
          {TOOL_GROUPS.map((grp) => {
            const selected = toolGroups.includes(grp.id);
            return (
              <button
                key={grp.id} type="button" onClick={() => toggleGroup(grp.id)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selected
                    ? 'border-blue-500 bg-blue-600/20 text-blue-200'
                    : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                {grp.label}
              </button>
            );
          })}
        </div>
      </div>

      <label className="block space-y-1 text-xs">
        <span className="text-slate-400">Behavior Rules (one per line)</span>
        <textarea
          rows={3} value={rulesText} onChange={(e) => setRulesText(e.target.value)}
          placeholder="Inspect relevant docs first. Keep answers concise."
          className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-100 outline-none focus:border-blue-500"
        />
      </label>

      <label className="block space-y-1 text-xs">
        <span className="text-slate-400">Greeting</span>
        <input
          type="text" value={greeting} onChange={(e) => setGreeting(e.target.value)}
          placeholder="Mode active greeting..."
          className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
        />
      </label>

      {initialRole?.id !== 'lily' && (
        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
          <input
            type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)}
            className="h-4 w-4 rounded border-slate-700 bg-slate-950 text-blue-500"
          />
          <span>Enable for auto-swap routing</span>
        </label>
      )}

      <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
        <button
          type="button" onClick={onCancel}
          className="min-h-[40px] rounded-xl border border-slate-800 bg-slate-950 px-4 text-xs font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit" disabled={saving || !name.trim()}
          className="min-h-[40px] rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
        >
          {saving ? 'Saving...' : 'Save Role'}
        </button>
      </div>
    </form>
  );
}
