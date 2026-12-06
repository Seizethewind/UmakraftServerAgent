import {useState} from 'react';
import {Activity, AlertCircle, ArrowUpRight, CheckCircle2} from 'lucide-react';
import {ConversationConsole} from './components/ConversationConsole.tsx';
import {DialogueInspector} from './components/DialogueInspector.tsx';
import {useConversationSession} from './hooks/useConversationSession.ts';

interface HealthSnapshot {
  ok: boolean;
  service: string;
  mode: string;
  timestamp: string;
}

const DOMAINS = [
  {name: 'LilyAi', role: 'Central Router & Conversation Engine', scope: 'Dialogue, Policy, Dispatch & Memory'},
  {name: 'Discord', role: 'Channel Adapter', scope: 'Inbound Events & Replies'},
  {name: 'Telegram', role: 'Channel Adapter', scope: 'Update Normalization & Replies'},
  {name: 'Tools', role: 'Capability Registry', scope: 'Typed Local Execution'},
  {name: 'Mcp', role: 'Protocol Bridge', scope: 'External Server Invocation'},
] as const;

export default function App() {
  const [health, setHealth] = useState<HealthSnapshot | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const session = useConversationSession();

  async function runHealthCheck() {
    setStatus('loading');
    setErrorMessage('');
    try {
      const response = await fetch('/api/health');
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setHealth((await response.json()) as HealthSnapshot);
      setStatus('ready');
    } catch (error) {
      setStatus('error');
      setErrorMessage(error instanceof Error ? error.message : 'Unable to reach server.');
    }
  }

  const latestConversation = [...session.turns]
    .reverse()
    .find((t) => t.conversation)?.conversation;

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <a href="#overview" className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            LilyAi Router
          </a>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#overview" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Overview</a>
            <a href="#conversation" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Conversation</a>
            <a href="#domains" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Domains</a>
            <a href="#server" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Server</a>
          </nav>
          <button
            type="button"
            onClick={runHealthCheck}
            disabled={status === 'loading'}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Activity className="h-4 w-4" aria-hidden="true" />
            <span>{status === 'loading' ? 'Checking...' : 'Check Server'}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10 space-y-10">
        <section id="overview" className="max-w-3xl space-y-3">
          <p className="text-xs font-medium text-slate-500">
            Workspace Console · Conversation Engine &amp; Multi-Channel Router · Port 3000
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 text-balance sm:text-4xl">
            Natural dialogue management paired with deterministic assistant control.
          </h1>
          <p className="text-base leading-relaxed text-slate-600">
            Test multi-turn conversation continuity, dynamic style switching, and command routing across HTTP, Discord, and Telegram channels.
          </p>
        </section>

        <section id="conversation" className="space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xl font-semibold text-slate-900">Conversation Console</h2>
            <span className="text-sm text-slate-500 tabular-nums">{session.turns.length} turns</span>
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            <div className="lg:col-span-8">
              <ConversationConsole
                channel={session.channel}
                profileId={session.profileId}
                turns={session.turns}
                sending={session.sending}
                errorText={session.chatError}
                onChannelChange={session.setChannel}
                onProfileChange={session.changeProfile}
                onSendMessage={session.sendMessage}
                onSendFeedback={session.sendFeedback}
                onResetSession={session.resetSession}
              />
            </div>
            <div className="lg:col-span-4">
              <DialogueInspector
                conversationTrace={latestConversation}
                activeProviderId={session.activeProviderId}
                providers={session.providers}
                feedbackStats={session.feedbackStats}
              />
            </div>
          </div>
        </section>

        <section id="server" className="rounded-xl border border-slate-200 bg-slate-50 p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900">Web Server Health Verification</h2>
              <p className="text-sm text-slate-600">Endpoint <code className="font-mono text-slate-900">GET /api/health</code></p>
            </div>
            {status === 'ready' && health && (
              <div className="flex items-center gap-2 text-sm font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Healthy · {health.mode} · <span className="font-mono tabular-nums">{health.timestamp}</span></span>
              </div>
            )}
            {status === 'error' && (
              <div className="flex items-center gap-2 text-sm font-medium text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Error: {errorMessage}</span>
              </div>
            )}
            {status === 'idle' && (
              <p className="text-sm text-slate-500">Select Check Server to query the live Express health route.</p>
            )}
          </div>
        </section>

        <section id="domains" className="space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xl font-semibold text-slate-900">Connected Domains</h2>
            <span className="text-sm text-slate-500 tabular-nums">5 modules</span>
          </div>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Directory</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Primary Scope</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {DOMAINS.map((domain) => (
                  <tr key={domain.name} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 font-mono font-medium text-slate-900">
                      <span className="inline-flex items-center gap-1">
                        {domain.name}/
                        <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{domain.role}</td>
                    <td className="px-4 py-3 text-slate-600">{domain.scope}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
