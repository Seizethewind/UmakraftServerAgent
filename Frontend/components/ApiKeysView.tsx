import {useState} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  KeyRound,
  RefreshCw,
  Search,
} from 'lucide-react';
import {useApiKeys} from '../hooks/useApiKeys.ts';
import {useRouterResilience} from '../hooks/useRouterResilience.ts';
import {ApiKeyCreateBanner} from './ApiKeyCreateBanner.tsx';
import {ApiKeyRow} from './ApiKeyRow.tsx';
import {RouterFailoverPanel} from './RouterFailoverPanel.tsx';

interface ApiKeysViewProps {
  onBack: () => void;
}

export function ApiKeysView({onBack}: ApiKeysViewProps) {
  const keysState = useApiKeys();
  const resilience = useRouterResilience();
  const [copiedUrl, setCopiedUrl] = useState(false);

  const baseUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/v1` : '/v1';
  const active = keysState.activeProvider;
  const providerReady = Boolean(active && active.available && active.kind === 'external');

  async function copyBaseUrl() {
    try {
      await navigator.clipboard.writeText(baseUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setCopiedUrl(false);
    }
  }

  return (
    <section className="mx-auto max-w-5xl px-6 py-8 space-y-6">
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
          <div className="flex items-center gap-3">
            <KeyRound className="h-7 w-7 text-blue-400 shrink-0" aria-hidden="true" />
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-50">API Keys</h1>
              <p className="text-xs text-slate-400">
                Connect external coding platforms using the OpenAI-compatible Base URL and a Bearer key.
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            void keysState.refresh();
            void resilience.refresh();
          }}
          disabled={keysState.loading}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-4 text-sm font-medium text-slate-200 hover:border-slate-700 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${keysState.loading ? 'animate-spin text-blue-400' : 'text-slate-400'}`} aria-hidden="true" />
          <span>{keysState.loading ? 'Loading...' : 'Refresh'}</span>
        </button>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="text-xs font-medium text-slate-400">OpenAI-Compatible Base URL</div>
            <code className="block font-mono text-sm text-slate-100 break-all">{baseUrl}</code>
          </div>
          <button
            type="button"
            onClick={() => void copyBaseUrl()}
            className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              copiedUrl
                ? 'bg-emerald-600 text-white'
                : 'border border-slate-700 bg-slate-950 text-slate-100 hover:bg-slate-800'
            }`}
          >
            {copiedUrl ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
            <span>{copiedUrl ? 'Copied' : 'Copy Base URL'}</span>
          </button>
        </div>

        <p className="text-xs font-mono text-slate-400">
          Model ID: <span className="text-slate-200">{resilience.primaryModel || 'auto'}</span> · Alias:{' '}
          <span className="text-slate-300">lilyai-router</span> · Upstream:{' '}
          <span className={providerReady ? 'text-emerald-400' : 'text-amber-400'}>
            {providerReady && active
              ? `${active.modelName} (${active.id})`
              : 'No external LLM provider configured'}
          </span>
        </p>
      </div>

      {keysState.error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-3 text-xs font-medium text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{keysState.error}</span>
        </div>
      )}

      <RouterFailoverPanel
        draft={resilience.draft}
        health={resilience.health}
        primaryModel={resilience.primaryModel}
        loading={resilience.loading}
        saving={resilience.saving}
        dirty={resilience.dirty}
        notice={resilience.notice}
        error={resilience.error}
        onAddModel={resilience.addFallbackModel}
        onRemoveModel={resilience.removeFallbackModel}
        onMoveModel={resilience.moveFallbackModel}
        onSetField={resilience.setField}
        onSave={() => void resilience.saveConfig()}
        onResetHealth={() => void resilience.resetHealth()}
      />

      <ApiKeyCreateBanner
        submitting={keysState.submitting}
        createdSecret={keysState.createdSecret}
        onCreate={keysState.createKey}
        onDismissSecret={keysState.clearCreatedSecret}
      />

      <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-800 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <input
              type="search"
              value={keysState.search}
              onChange={(e) => keysState.setSearch(e.target.value)}
              placeholder="Filter keys by label or prefix..."
              className="w-full min-h-[40px] rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950 p-1">
            {(['all', 'active', 'revoked'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => keysState.setStatusFilter(tab)}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-medium capitalize transition-colors cursor-pointer ${
                  keysState.statusFilter === tab
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {keysState.loading && keysState.keys.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-slate-400">
            Loading platform API keys...
          </div>
        ) : keysState.filteredKeys.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-slate-400">
            {keysState.keys.length === 0
              ? 'No API keys created yet. Generate one above to connect your coding platform.'
              : 'No keys match the active filter.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-800">
            {keysState.filteredKeys.map((item) => (
              <ApiKeyRow
                key={item.id}
                item={item}
                busy={keysState.busyId === item.id}
                onRevoke={(id) => void keysState.revokeKey(id)}
                onDelete={(id) => void keysState.deleteKey(id)}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
