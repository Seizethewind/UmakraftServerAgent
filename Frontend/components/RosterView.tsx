import {useState} from 'react';
import {AlertCircle, ArrowLeft, Plus, RefreshCw, Search, Users, X} from 'lucide-react';
import {useMemberRoster} from '../hooks/useMemberRoster.ts';
import type {RosterFilterMode} from '../types/roster.ts';
import {RosterMemberRow} from './RosterMemberRow.tsx';
import {RosterSummaryBar} from './RosterSummaryBar.tsx';

interface RosterViewProps {
  onBack: () => void;
}

const FILTER_OPTIONS: ReadonlyArray<{id: RosterFilterMode; label: string}> = [
  {id: 'all', label: 'All'},
  {id: 'linked', label: 'Linked'},
  {id: 'unlinked', label: 'Unlinked'},
];

export function RosterView({onBack}: RosterViewProps) {
  const roster = useMemberRoster();
  const [showAddForm, setShowAddForm] = useState(false);
  const [discordUserId, setDiscordUserId] = useState('');
  const [discordUsername, setDiscordUsername] = useState('');
  const [trainerId, setTrainerId] = useState('');
  const [ingameName, setIngameName] = useState('');

  async function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!discordUserId.trim()) return;
    const ok = await roster.upsertMember({
      discordUserId: discordUserId.trim(),
      discordUsername: discordUsername.trim() || undefined,
      trainerId: trainerId.trim() ? trainerId.trim() : null,
      ingameName: ingameName.trim() ? ingameName.trim() : undefined,
    });
    if (ok) {
      setDiscordUserId('');
      setDiscordUsername('');
      setTrainerId('');
      setIngameName('');
      setShowAddForm(false);
    }
  }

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
          <div className="flex items-center gap-3">
            <Users className="h-7 w-7 text-blue-400 shrink-0" aria-hidden="true" />
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-50">Member Roster</h1>
              <p className="text-xs text-slate-400">
                Persistent Discord &amp; Umamusume Trainer ID directory · 24h auto-sync
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 text-sm font-medium text-slate-100 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showAddForm ? <X className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4 text-blue-400" aria-hidden="true" />}
            <span>{showAddForm ? 'Close' : 'Add Member'}</span>
          </button>
          <button
            type="button"
            onClick={() => void roster.syncNow()}
            disabled={roster.syncing}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${roster.syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{roster.syncing ? 'Syncing...' : 'Sync Roster'}</span>
          </button>
        </div>
      </div>

      <RosterSummaryBar stats={roster.stats} syncReport={roster.syncReport} />

      {roster.error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-3 text-xs font-medium text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{roster.error}</span>
        </div>
      )}

      {roster.syncReport?.discordFallbackUsed && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-900/60 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-300">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{roster.syncReport.discordFallbackReason ?? 'Discord Server Members Intent fallback active; passive message capture & MCP trainer sync active.'}</span>
        </div>
      )}

      {showAddForm && (
        <form onSubmit={(e) => void handleAddSubmit(e)} className="grid gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:grid-cols-5">
          <input type="text" required value={discordUserId} onChange={(e) => setDiscordUserId(e.target.value)} placeholder="Discord User ID *" className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-blue-500 focus:outline-none" />
          <input type="text" value={discordUsername} onChange={(e) => setDiscordUsername(e.target.value)} placeholder="Discord Name" className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none" />
          <input type="text" value={trainerId} onChange={(e) => setTrainerId(e.target.value)} placeholder="Trainer ID" className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-blue-500 focus:outline-none" />
          <input type="text" value={ingameName} onChange={(e) => setIngameName(e.target.value)} placeholder="IGN (auto via MCP)" className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none" />
          <button type="submit" disabled={roster.saving} className="min-h-[40px] rounded-xl bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer">
            {roster.saving ? 'Saving...' : 'Save Member'}
          </button>
        </form>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={roster.query}
            onChange={(e) => roster.setQuery(e.target.value)}
            placeholder="Search Discord name, Discord ID, IGN, or Trainer ID..."
            className="w-full rounded-xl border border-slate-800 bg-slate-900 py-2.5 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </div>
        <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900 p-1">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => roster.setFilter(opt.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                roster.filter === opt.id ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900">
        {roster.loading ? (
          <div className="p-4 space-y-2.5">
            {[0, 1, 2].map((i) => <div key={i} className="h-10 rounded-lg bg-slate-800/60 animate-pulse" />)}
          </div>
        ) : roster.members.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
            <Users className="h-9 w-9 text-slate-500" aria-hidden="true" />
            <p className="text-sm text-slate-300">
              {roster.totalMembers === 0
                ? 'No members recorded yet. Members auto-register on Discord replies or via /link.'
                : 'No roster entries match your current filter.'}
            </p>
            {roster.totalMembers === 0 && (
              <button type="button" onClick={() => setShowAddForm(true)} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-500 cursor-pointer">
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add First Member</span>
              </button>
            )}
          </div>
        ) : (
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/60 text-xs font-medium text-slate-400">
                <th className="px-4 py-3">Discord User Name</th>
                <th className="px-4 py-3">Discord User ID</th>
                <th className="px-4 py-3">In-Game User Name</th>
                <th className="px-4 py-3">Trainer ID</th>
                <th className="px-4 py-3">Last Synced</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {roster.members.map((member) => (
                <RosterMemberRow
                  key={member.discordUserId}
                  member={member}
                  saving={roster.saving}
                  onSave={roster.upsertMember}
                  onDelete={roster.removeMember}
                />
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
