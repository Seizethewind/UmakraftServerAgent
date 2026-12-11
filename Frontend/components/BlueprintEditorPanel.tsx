import {useEffect, useState, type FormEvent} from 'react';
import {AlertTriangle, Check, Save, X} from 'lucide-react';
import type {ProjectBlueprint, WorkspaceOption} from '../types/memory.ts';

interface BlueprintEditorPanelProps {
  projectId: string;
  workspaces: WorkspaceOption[];
  blueprint: ProjectBlueprint | undefined;
  saving: boolean;
  onSelectProject: (projectId: string) => void;
  onSave: (
    projectId: string,
    patch: Pick<ProjectBlueprint, 'title' | 'summary' | 'stack' | 'architecture' | 'conventions' | 'keyPaths'>,
  ) => Promise<void>;
  onResolveProposal: (projectId: string, action: 'approve' | 'dismiss') => Promise<void>;
}

export function BlueprintEditorPanel({
  projectId,
  workspaces,
  blueprint,
  saving,
  onSelectProject,
  onSave,
  onResolveProposal,
}: BlueprintEditorPanelProps) {
  const effectiveId = projectId === 'all' ? (workspaces[0]?.projectId ?? 'default') : projectId;
  const [title, setTitle] = useState(blueprint?.title ?? effectiveId);
  const [summary, setSummary] = useState(blueprint?.summary ?? '');
  const [stack, setStack] = useState(blueprint?.stack ?? '');
  const [architecture, setArchitecture] = useState(blueprint?.architecture ?? '');
  const [conventions, setConventions] = useState(blueprint?.conventions ?? '');
  const [keyPaths, setKeyPaths] = useState(blueprint?.keyPaths ?? '');

  useEffect(() => {
    setTitle(blueprint?.title ?? effectiveId);
    setSummary(blueprint?.summary ?? '');
    setStack(blueprint?.stack ?? '');
    setArchitecture(blueprint?.architecture ?? '');
    setConventions(blueprint?.conventions ?? '');
    setKeyPaths(blueprint?.keyPaths ?? '');
  }, [effectiveId, blueprint]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void onSave(effectiveId, {title, summary, stack, architecture, conventions, keyPaths});
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-100">Project Blueprint</h2>
          <div className="text-xs text-slate-400">
            <span>Workspace: <span className="font-mono text-slate-200">{effectiveId}</span></span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {blueprint ? `Version ${blueprint.version} · Updated ${blueprint.updatedAt.slice(0, 10)}` : 'Not saved yet'}
            </span>
          </div>
        </div>

        <select
          aria-label="Select blueprint workspace"
          value={effectiveId}
          onChange={(e) => onSelectProject(e.target.value)}
          className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs font-medium text-slate-100 focus:border-blue-500 focus:outline-none"
        >
          {workspaces.map((w) => (
            <option key={w.projectId} value={w.projectId}>
              {w.label}
            </option>
          ))}
        </select>
      </div>

      {blueprint?.pendingProposal && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/20 p-4 space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1 text-xs">
                <div className="font-semibold text-amber-200">Pending Blueprint Update Proposal</div>
                <p className="text-slate-300 leading-relaxed">{blueprint.pendingProposal.reason}</p>
                {blueprint.pendingProposal.summary && (
                  <p className="font-mono text-[11px] text-slate-400 whitespace-pre-wrap">
                    Proposed summary: {blueprint.pendingProposal.summary}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={saving}
                onClick={() => void onResolveProposal(effectiveId, 'approve')}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Approve</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void onResolveProposal(effectiveId, 'dismiss')}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Dismiss</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-xs">
            <span className="font-medium text-slate-300">Project Name</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. LilySandbox API Service"
              className="min-h-[40px] w-full rounded-xl border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </label>
          <label className="space-y-1.5 text-xs">
            <span className="font-medium text-slate-300">Tech Stack &amp; Runtime</span>
            <input
              type="text"
              value={stack}
              onChange={(e) => setStack(e.target.value)}
              placeholder="e.g. TypeScript, Express, Cloudflare Workers, Neon Postgres"
              className="min-h-[40px] w-full rounded-xl border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </label>
        </div>

        <label className="block space-y-1.5 text-xs">
          <span className="font-medium text-slate-300">Project Summary &amp; Purpose</span>
          <textarea
            rows={2}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="High-level goal, primary users, and core responsibilities..."
            className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </label>

        <label className="block space-y-1.5 text-xs">
          <span className="font-medium text-slate-300">Architecture &amp; Data Flow</span>
          <textarea
            rows={3}
            value={architecture}
            onChange={(e) => setArchitecture(e.target.value)}
            placeholder="Entry points, service boundaries, database schema rules, external integrations..."
            className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-xs">
            <span className="font-medium text-slate-300">Conventions &amp; Invariants</span>
            <textarea
              rows={3}
              value={conventions}
              onChange={(e) => setConventions(e.target.value)}
              placeholder="e.g. Max 200 lines per file, agent/* branch isolation, never commit secrets..."
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </label>
          <label className="space-y-1.5 text-xs">
            <span className="font-medium text-slate-300">Key Modules &amp; Directory Paths</span>
            <textarea
              rows={3}
              value={keyPaths}
              onChange={(e) => setKeyPaths(e.target.value)}
              placeholder="e.g. LilyAi/AgentCore, LilyAi/Gateway, Frontend/components..."
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </label>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? 'Saving...' : 'Save Blueprint'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
