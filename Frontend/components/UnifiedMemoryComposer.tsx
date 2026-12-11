import {useState, type FormEvent} from 'react';
import {Plus} from 'lucide-react';
import type {MemoryCategory, WorkspaceOption} from '../types/memory.ts';

interface UnifiedMemoryComposerProps {
  workspaceId: string;
  workspaces: WorkspaceOption[];
  projectEntryCount: number;
  factCount: number;
  summaryCount: number;
  saving: boolean;
  onAddEntry: (input: {
    projectId: string;
    category: MemoryCategory;
    title: string;
    summary: string;
  }) => Promise<void>;
  onSaveFact: (key: string, value: string, category: MemoryCategory, projectId: string) => Promise<void>;
}

export function UnifiedMemoryComposer({
  workspaceId,
  workspaces,
  projectEntryCount,
  factCount,
  summaryCount,
  saving,
  onAddEntry,
  onSaveFact,
}: UnifiedMemoryComposerProps) {
  const [mode, setMode] = useState<'none' | 'note' | 'fact'>('none');
  const [formProject, setFormProject] = useState(workspaceId === 'all' ? 'default' : workspaceId);
  const [formCat, setFormCat] = useState<MemoryCategory>('project');
  const [titleOrKey, setTitleOrKey] = useState('');
  const [bodyOrValue, setBodyOrValue] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!titleOrKey.trim() || !bodyOrValue.trim()) return;
    const targetPid = workspaceId === 'all' ? formProject : workspaceId;
    if (mode === 'note') {
      await onAddEntry({projectId: targetPid, category: formCat, title: titleOrKey.trim(), summary: bodyOrValue.trim()});
    } else if (mode === 'fact') {
      await onSaveFact(titleOrKey.trim(), bodyOrValue.trim(), formCat, targetPid);
    }
    setTitleOrKey('');
    setBodyOrValue('');
    setMode('none');
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-400 font-mono tabular-nums">
          {projectEntryCount} project logs · {factCount} facts · {summaryCount} summaries
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode(mode === 'note' ? 'none' : 'note')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 text-xs font-medium text-white hover:bg-blue-500 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Log Project Note</span>
          </button>
          <button
            type="button"
            onClick={() => setMode(mode === 'fact' ? 'none' : 'fact')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Fact</span>
          </button>
        </div>
      </div>

      {mode !== 'none' && (
        <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-800 bg-slate-900 p-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <select
              value={formCat}
              onChange={(e) => setFormCat(e.target.value as MemoryCategory)}
              aria-label="Memory category"
              className="min-h-[38px] rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100"
            >
              <option value="project">Project</option>
              <option value="coding_agent">Coding Agent</option>
              <option value="telegram">Telegram</option>
              <option value="discord">Discord</option>
              <option value="webchat">WebChat</option>
            </select>
            <select
              value={workspaceId === 'all' ? formProject : workspaceId}
              disabled={workspaceId !== 'all'}
              onChange={(e) => setFormProject(e.target.value)}
              aria-label="Target workspace"
              className="min-h-[38px] rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100 disabled:opacity-60"
            >
              {workspaces.map((w) => (
                <option key={w.projectId} value={w.projectId}>{w.label}</option>
              ))}
            </select>
            <input
              type="text"
              value={titleOrKey}
              onChange={(e) => setTitleOrKey(e.target.value)}
              placeholder={mode === 'note' ? 'Entry title...' : 'Fact key (e.g. deploy_region)'}
              className="min-h-[38px] rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100 placeholder:text-slate-500"
            />
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={bodyOrValue}
              onChange={(e) => setBodyOrValue(e.target.value)}
              placeholder={mode === 'note' ? 'Decision, fix, or architectural note...' : 'Fact value...'}
              className="min-h-[38px] flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100 placeholder:text-slate-500"
            />
            <button
              type="submit"
              disabled={saving || !titleOrKey.trim() || !bodyOrValue.trim()}
              className="min-h-[38px] rounded-xl bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              Save
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
