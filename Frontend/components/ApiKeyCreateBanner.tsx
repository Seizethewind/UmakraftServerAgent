import {useState, type FormEvent} from 'react';
import {AlertTriangle, Check, Copy, Plus, X} from 'lucide-react';
import type {
  ApiKeyScope,
  CreatedApiKeySecret,
  CreateApiKeyPayload,
} from '../types/gateway.ts';

interface ApiKeyCreateBannerProps {
  submitting: boolean;
  createdSecret: CreatedApiKeySecret | null;
  onCreate: (payload: CreateApiKeyPayload) => Promise<boolean>;
  onDismissSecret: () => void;
}

export function ApiKeyCreateBanner({
  submitting,
  createdSecret,
  onCreate,
  onDismissSecret,
}: ApiKeyCreateBannerProps) {
  const [name, setName] = useState('');
  const [scope, setScope] = useState<ApiKeyScope>('read_write');
  const [injectKnowledge, setInjectKnowledge] = useState(true);
  const [allowTools, setAllowTools] = useState(true);
  const [enforceLilyCharacter, setEnforceLilyCharacter] = useState(false);
  const [copied, setCopied] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || submitting) return;
    const ok = await onCreate({name: trimmed, scope, injectKnowledge, allowTools, enforceLilyCharacter});
    if (ok) {
      setName('');
      setCopied(false);
    }
  }

  async function copySecret() {
    if (!createdSecret) return;
    try {
      await navigator.clipboard.writeText(createdSecret.key);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-4">
      {createdSecret && (
        <div className="rounded-2xl border border-amber-700/60 bg-amber-950/30 p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-amber-200">
                  Copy API key now · {createdSecret.record.name}
                </h2>
                <p className="text-xs text-amber-300/80 mt-0.5">
                  This full secret is shown once. After dismissing, only the masked prefix remains visible.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismissSecret}
              aria-label="Dismiss new key notice"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-amber-700/50 text-amber-300 hover:bg-amber-900/40 shrink-0 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <code className="flex-1 overflow-x-auto rounded-xl border border-amber-800/60 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-amber-100 select-all">
              {createdSecret.key}
            </code>
            <button
              type="button"
              onClick={() => void copySecret()}
              className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                copied
                  ? 'bg-emerald-600 text-white'
                  : 'bg-blue-600 text-white hover:bg-blue-500'
              }`}
            >
              {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
              <span>{copied ? 'Copied' : 'Copy Key'}</span>
            </button>
          </div>
        </div>
      )}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4"
      >
        <div className="grid gap-3 sm:grid-cols-[1fr_210px_auto] sm:items-end">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">Key Label</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={64}
              placeholder="e.g. Coding Platform"
              className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">Permission Scope</span>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value === 'read' ? 'read' : 'read_write')}
              className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            >
              <option value="read_write">Full MCP + Tools</option>
              <option value="read">Read & Docs Only</option>
            </select>
          </label>

          <button
            type="submit"
            disabled={submitting || !name.trim()}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? 'Generating...' : 'Generate Key'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs text-slate-300">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={injectKnowledge}
              onChange={(e) => setInjectKnowledge(e.target.checked)}
              className="h-4 w-4 rounded border-slate-700 bg-slate-950 text-blue-600"
            />
            <span>Auto-attach Knowledge Base context</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={allowTools}
              onChange={(e) => setAllowTools(e.target.checked)}
              className="h-4 w-4 rounded border-slate-700 bg-slate-950 text-blue-600"
            />
            <span>Enable server MCP &amp; web tools</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={enforceLilyCharacter}
              onChange={(e) => setEnforceLilyCharacter(e.target.checked)}
              className="h-4 w-4 rounded border-slate-700 bg-slate-950 text-blue-600"
            />
            <span>Force Lily character voice</span>
          </label>
        </div>
      </form>
    </div>
  );
}
