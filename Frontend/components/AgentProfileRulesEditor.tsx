import {useEffect, useState, type FormEvent} from 'react';
import {Check, RotateCcw, X} from 'lucide-react';
import type {AgentProfileData, AvatarFrame, SpeakingVoiceConfig} from '../types/agentProfile.ts';
import type {PersonalityTone} from '../types/conversation.ts';
import {AgentProfileAnchorCard} from './AgentProfileAnchorCard.tsx';
import {AgentProfileRuleList} from './AgentProfileRuleList.tsx';
import {SpeakingVoiceEditor} from './SpeakingVoiceEditor.tsx';
import {DEFAULT_SPEAKING_VOICE} from '../utils/speakingVoicePresets.ts';

interface AgentProfileRulesEditorProps {
  profile: AgentProfileData;
  avatarUrl: string | null;
  saving: boolean;
  uploading: boolean;
  onSave: (patch: Partial<AgentProfileData>) => Promise<boolean>;
  onUploadAvatar: (file: File) => Promise<boolean>;
  onUseDefaultAvatar: () => Promise<boolean>;
  onClearAvatar: () => Promise<boolean>;
}

const DEFAULT_APPEARANCE_LOCK =
  'Chibi anime girl with pastel sakura-pink twin-tails and a curved top ahoge strand, two small horizontal pink-and-white bar hair clips on her right bang, striped pink-and-white bows tying each twin-tail, and a white 5-petal lily flower hairpin on her upper right side. Large bright magenta-pink eyes with white blossom petal highlights and soft pink cheek blush. Wearing a frilly pastel pink-and-white idol dress with a pink flower choker, bow centerpiece with white lily blossom, and matching wrist ribbon cuffs. Soft pastel pink circular emblem badge border with white lily flowers and delicate sparkles.';

const TONES: ReadonlyArray<{value: PersonalityTone; label: string}> = [
  {value: 'warm', label: 'Warm'},
  {value: 'playful', label: 'Playful'},
  {value: 'concise', label: 'Concise'},
  {value: 'technical', label: 'Technical'},
];

export function AgentProfileRulesEditor({
  profile, avatarUrl, saving, uploading, onSave, onUploadAvatar, onUseDefaultAvatar, onClearAvatar,
}: AgentProfileRulesEditorProps) {
  const [name, setName] = useState(profile.name);
  const [roleTitle, setRoleTitle] = useState(profile.roleTitle);
  const [bio, setBio] = useState(profile.bio);
  const [appearanceLock, setAppearanceLock] = useState(profile.appearanceLock || DEFAULT_APPEARANCE_LOCK);
  const [tone, setTone] = useState<PersonalityTone>(profile.tone);
  const [traits, setTraits] = useState<string[]>(profile.traits);
  const [traitDraft, setTraitDraft] = useState('');
  const [doRules, setDoRules] = useState<string[]>(profile.doRules);
  const [dontRules, setDontRules] = useState<string[]>(profile.dontRules);
  const [instructions, setInstructions] = useState(profile.instructions);
  const [avatarFrame, setAvatarFrame] = useState<AvatarFrame>(profile.avatarFrame ?? 'circle');
  const [speakingVoice, setSpeakingVoice] = useState<SpeakingVoiceConfig>(profile.speakingVoice ?? DEFAULT_SPEAKING_VOICE);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setName(profile.name);
    setRoleTitle(profile.roleTitle);
    setBio(profile.bio);
    setAppearanceLock(profile.appearanceLock || DEFAULT_APPEARANCE_LOCK);
    setTone(profile.tone);
    setTraits(profile.traits);
    setDoRules(profile.doRules);
    setDontRules(profile.dontRules);
    setInstructions(profile.instructions);
    setAvatarFrame(profile.avatarFrame ?? 'circle');
    setSpeakingVoice(profile.speakingVoice ?? DEFAULT_SPEAKING_VOICE);
  }, [profile]);

  async function handleFrameChange(nextFrame: AvatarFrame) {
    setAvatarFrame(nextFrame);
    await onSave({avatarFrame: nextFrame});
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const ok = await onSave({
      name: name.trim() || 'LilyAi',
      roleTitle: roleTitle.trim() || 'Warm AI Companion & Friend',
      bio, appearanceLock, tone, traits, doRules, dontRules, instructions, avatarFrame, speakingVoice,
    });
    if (ok) {
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 1800);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[260px_1fr]">
        <AgentProfileAnchorCard
          name={name}
          avatarUrl={avatarUrl}
          avatarMode={profile.avatarMode ?? 'default'}
          avatarFrame={avatarFrame}
          uploading={uploading}
          onUploadAvatar={onUploadAvatar}
          onUseDefaultAvatar={onUseDefaultAvatar}
          onClearAvatar={onClearAvatar}
          onFrameChange={(f) => void handleFrameChange(f)}
        />

        <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="ap-name" className="block text-xs font-medium text-slate-300">Agent Name</label>
              <input id="ap-name" type="text" value={name} onChange={(e) => setName(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 focus:border-blue-500 focus:outline-none" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="ap-role" className="block text-xs font-medium text-slate-300">Base Role Title</label>
              <input id="ap-role" type="text" value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 focus:border-blue-500 focus:outline-none" />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ap-bio" className="block text-xs font-medium text-slate-300">Bio &amp; Backstory</label>
            <textarea id="ap-bio" rows={3} value={bio} onChange={(e) => setBio(e.target.value)}
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs leading-relaxed text-slate-100 focus:border-blue-500 focus:outline-none" />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-300">Default Tone</span>
              <div className="grid grid-cols-2 gap-2">
                {TONES.map((t) => (
                  <button key={t.value} type="button" aria-pressed={tone === t.value} onClick={() => setTone(t.value)}
                    className={`min-h-[38px] rounded-xl border px-3 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                      tone === t.value ? 'border-blue-500 bg-blue-600/20 text-blue-200' : 'border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'
                    }`}>{t.label}</button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-300">Personality Traits</span>
              <div className="flex flex-wrap gap-1.5">
                {traits.map((tr) => (
                  <span key={tr} className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1 text-xs text-slate-200">
                    {tr}
                    <button type="button" aria-label={`Remove trait ${tr}`} onClick={() => setTraits((p) => p.filter((x) => x !== tr))} className="text-slate-400 hover:text-red-300 cursor-pointer">
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input type="text" value={traitDraft} onChange={(e) => setTraitDraft(e.target.value)} placeholder="Add trait"
                  className="min-h-[38px] flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100 focus:border-blue-500 focus:outline-none" />
                <button type="button" onClick={() => {
                  const c = traitDraft.trim();
                  if (c && !traits.includes(c)) setTraits((p) => [...p, c]);
                  setTraitDraft('');
                }} className="min-h-[38px] rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer">Add</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-2 rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <label htmlFor="ap-lock" className="block text-sm font-semibold text-slate-100">Visual Appearance Lock</label>
            <p className="text-xs text-slate-400">Sent alongside Lily&apos;s anchor image when generating AI emotes so hair, lily hairpin, eyes, and outfit stay identical.</p>
          </div>
          <button type="button" onClick={() => setAppearanceLock(DEFAULT_APPEARANCE_LOCK)}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer">
            <RotateCcw className="h-3 w-3" aria-hidden="true" /><span>Reset Default Lock</span>
          </button>
        </div>
        <textarea id="ap-lock" rows={3} value={appearanceLock} onChange={(e) => setAppearanceLock(e.target.value)}
          className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs leading-relaxed text-slate-100 focus:border-blue-500 focus:outline-none" />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <AgentProfileRuleList title="What She Does (Do Rules)" items={doRules} placeholder="Add a positive guideline..." onChange={setDoRules} />
        <AgentProfileRuleList title="What She Must Not Do (Don't Rules)" items={dontRules} placeholder="Add a strict boundary..." onChange={setDontRules} />
      </div>

      <SpeakingVoiceEditor value={speakingVoice} onChange={setSpeakingVoice} />

      <div className="space-y-2 rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <label htmlFor="ap-instructions" className="block text-sm font-semibold text-slate-100">Core Instructions</label>
        <p className="text-xs text-slate-400">Applied across WebChat, Discord, and Telegram alongside active specialist task roles.</p>
        <textarea id="ap-instructions" rows={4} value={instructions} onChange={(e) => setInstructions(e.target.value)}
          className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-xs leading-relaxed text-slate-100 focus:border-blue-500 focus:outline-none" />
      </div>

      <div className="flex justify-end">
        <button type="submit" disabled={saving}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-5 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer">
          <Check className="h-4 w-4" aria-hidden="true" />
          <span>{saving ? 'Saving Profile...' : savedNotice ? 'Profile Saved' : 'Save Agent Profile'}</span>
        </button>
      </div>
    </form>
  );
}
