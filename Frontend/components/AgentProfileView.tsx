import {useState} from 'react';
import {ArrowLeft, Images, SlidersHorizontal, UserCircle2} from 'lucide-react';
import {useAgentProfile} from '../hooks/useAgentProfile.ts';
import {AgentProfileRulesEditor} from './AgentProfileRulesEditor.tsx';
import {EmotePoolPanel} from './EmotePoolPanel.tsx';

interface AgentProfileViewProps {
  onBack: () => void;
  onProfileChanged?: () => void;
}

type ProfileTab = 'profile' | 'emotes';

export function AgentProfileView({onBack, onProfileChanged}: AgentProfileViewProps) {
  const [activeTab, setActiveTab] = useState<ProfileTab>('profile');
  const store = useAgentProfile(onProfileChanged);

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
            <UserCircle2 className="h-8 w-8 text-blue-400 shrink-0" aria-hidden="true" />
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-50">Agent Profile</h1>
              <p className="text-xs text-slate-400">
                Shared LilyAi anchor portrait, Visual Appearance Lock, bio, rules, and AI-assisted 10-slot Emote Pool.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 p-1">
          <button
            type="button"
            aria-pressed={activeTab === 'profile'}
            onClick={() => setActiveTab('profile')}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-3.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'profile' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Profile &amp; Rules</span>
          </button>
          <button
            type="button"
            aria-pressed={activeTab === 'emotes'}
            onClick={() => setActiveTab('emotes')}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-3.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'emotes' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Images className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Emote Pool</span>
            <span className="font-mono text-[11px] tabular-nums opacity-80">({store.emotes.length})</span>
          </button>
        </div>
      </div>

      {store.error && (
        <div className="rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-3 text-xs font-medium text-red-200">
          {store.error}
        </div>
      )}

      {store.loading && !store.profile ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center text-sm text-slate-400">
          Loading Agent Profile...
        </div>
      ) : activeTab === 'profile' && store.profile ? (
        <AgentProfileRulesEditor
          profile={store.profile}
          avatarUrl={store.avatarUrl}
          saving={store.saving}
          uploading={store.uploading}
          onSave={store.saveProfile}
          onUploadAvatar={store.uploadAvatar}
          onUseDefaultAvatar={store.useDefaultAvatar}
          onClearAvatar={store.clearAvatar}
        />
      ) : (
        <EmotePoolPanel
          emotes={store.emotes}
          countsByEmotion={store.countsByEmotion}
          aiStatus={store.aiStatus}
          drafts={store.drafts}
          uploading={store.uploading}
          generating={store.generating}
          onUploadEmote={store.uploadEmote}
          onDeleteEmote={store.deleteEmote}
          onGenerateSingle={store.generateSingle}
          onGenerateBatch={store.generateBatch}
          onApproveDraft={store.approveDraft}
          onApproveAllFit={store.approveAllFitDrafts}
          onUpdateDraftLabel={store.updateDraftLabel}
          onDiscardDraft={store.discardDraft}
          onRegenerateDraft={store.regenerateDraft}
        />
      )}
    </section>
  );
}
