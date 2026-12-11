import {useState, type FormEvent} from 'react';
import {Play} from 'lucide-react';
import type {RoleSimulationResult} from '../hooks/useTaskRoles.ts';

interface TaskRoleSimulatorProps {
  simulating: boolean;
  result: RoleSimulationResult | null;
  onSimulate: (text: string) => Promise<void>;
}

const SAMPLE_PROMPTS = [
  'Debug the TypeScript error in httpRouter.ts',
  'Research the latest MCP protocol specs',
  'Check Discord webhook and roster sync status',
  'Hey Lily, how are you doing today?',
];

export function TaskRoleSimulator({simulating, result, onSimulate}: TaskRoleSimulatorProps) {
  const [prompt, setPrompt] = useState(SAMPLE_PROMPTS[0]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!prompt.trim() || simulating) return;
    await onSimulate(prompt);
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
      <div>
        <h2 className="text-sm font-semibold text-slate-100">Routing Simulator</h2>
        <p className="mt-1 text-xs text-slate-400">
          Preview which specialist role and tool focus groups LilyAi activates for a prompt without modifying chat history.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Type a test message..."
          className="flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-blue-500"
        />
        <button
          type="submit"
          disabled={simulating || !prompt.trim()}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Play className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{simulating ? 'Testing...' : 'Test Prompt'}</span>
        </button>
      </form>

      <div className="flex flex-wrap gap-2 text-[11px]">
        {SAMPLE_PROMPTS.map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => {
              setPrompt(sample);
              void onSimulate(sample);
            }}
            className="text-left text-slate-400 underline-offset-2 hover:text-blue-300 hover:underline cursor-pointer"
          >
            {sample}
          </button>
        ))}
      </div>

      {result && (
        <div className="border-t border-slate-800 pt-3 space-y-1.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-100">
              Resolved: {result.profile.name} ({result.profile.id})
            </span>
            <span className="font-mono text-slate-400 tabular-nums">
              score {result.score} · topic {result.topic}
            </span>
          </div>
          <p className="text-slate-300">{result.reason}</p>
          <p className="text-slate-400">
            Tool focus: {result.focusToolGroups.length > 0 ? result.focusToolGroups.join(' · ') : 'all authorized tools'}
          </p>
          {result.matchedSignals.length > 0 && (
            <p className="text-slate-500">Signals: {result.matchedSignals.join(', ')}</p>
          )}
        </div>
      )}
    </div>
  );
}
