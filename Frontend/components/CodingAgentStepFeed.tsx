import {
  AlertCircle,
  CheckCircle2,
  GitBranch,
  Loader2,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type {CodingAgentStepEvent} from '../types/codingAgent.ts';

interface CodingAgentStepFeedProps {
  steps: CodingAgentStepEvent[];
  running: boolean;
}

function StepIcon({ev}: {ev: CodingAgentStepEvent}) {
  if (ev.type === 'checkpoint') return <ShieldCheck className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />;
  if (ev.type === 'branch') return <GitBranch className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />;
  if (ev.type === 'error' || ev.ok === false) return <AlertCircle className="h-4 w-4 text-red-400 shrink-0" aria-hidden="true" />;
  if (ev.type === 'done' || ev.type === 'verify') return <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />;
  if (ev.type === 'tool_start') return <Loader2 className="h-4 w-4 text-blue-400 shrink-0" aria-hidden="true" />;
  return <Terminal className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />;
}

export function CodingAgentStepFeed({steps, running}: CodingAgentStepFeedProps) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
        <h2 className="text-sm font-semibold text-slate-100">Execution Feed</h2>
        <span className="font-mono text-xs text-slate-400 tabular-nums">
          {steps.length} events {running ? '· running' : ''}
        </span>
      </div>

      {steps.length === 0 ? (
        <div className="px-5 py-10 text-center text-xs text-slate-400">
          {running
            ? 'Starting coding agent run...'
            : 'Submit a coding task above to watch checkpoints, branch checks, reads, patches, and verification output live.'}
        </div>
      ) : (
        <div className="max-h-[460px] overflow-y-auto divide-y divide-slate-800">
          {steps.map((ev, idx) => (
            <div key={`${ev.timestamp}-${idx}`} className="px-5 py-3 space-y-1.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="mt-0.5"><StepIcon ev={ev} /></span>
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-medium text-slate-100 break-words">{ev.message}</p>
                    {ev.toolName && (
                      <p className="font-mono text-[11px] text-slate-400 truncate">
                        {ev.toolName}
                        {ev.toolArgs ? `(${JSON.stringify(ev.toolArgs).slice(0, 120)})` : ''}
                      </p>
                    )}
                  </div>
                </div>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                  {ev.timestamp.slice(11, 19)}
                </span>
              </div>
              {ev.outputPreview && (
                <pre className="overflow-x-auto rounded-lg bg-slate-950 px-3 py-2 font-mono text-[11px] text-slate-300 whitespace-pre-wrap">
                  {ev.outputPreview}
                </pre>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
