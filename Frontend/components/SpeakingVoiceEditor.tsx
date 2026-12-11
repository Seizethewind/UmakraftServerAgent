import {useState} from 'react';
import {Lock, MessageSquareHeart, X} from 'lucide-react';
import type {
  ExpressivenessLevel,
  KaomojiCadence,
  SpeakingVoiceConfig,
  TechnicalBalanceMode,
} from '../types/agentProfile.ts';
import {KAOMOJI_BY_CADENCE, VOICE_ARCHETYPE_UI} from '../utils/speakingVoicePresets.ts';

interface SpeakingVoiceEditorProps {
  value: SpeakingVoiceConfig;
  onChange: (next: SpeakingVoiceConfig) => void;
}

export function SpeakingVoiceEditor({value, onChange}: SpeakingVoiceEditorProps) {
  const [phraseDraft, setPhraseDraft] = useState('');
  const [previewKind, setPreviewKind] = useState<'casual' | 'emotional' | 'coding'>('casual');
  const activeSpec = VOICE_ARCHETYPE_UI.find((a) => a.id === value.archetype) ?? VOICE_ARCHETYPE_UI[0]!;
  const previewText = `${activeSpec.samples[previewKind]}${previewKind === 'coding' ? '' : KAOMOJI_BY_CADENCE[value.kaomojiCadence]}`;

  function addPhrase() {
    const clean = phraseDraft.trim().slice(0, 40);
    if (!clean || value.catchphrases.some((p) => p.toLowerCase() === clean.toLowerCase())) {
      setPhraseDraft('');
      return;
    }
    onChange({...value, catchphrases: [...value.catchphrases, clean].slice(0, 16)});
    setPhraseDraft('');
  }

  return (
    <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <MessageSquareHeart className="h-4 w-4 text-pink-400" aria-hidden="true" />
            <span>Speaking Style &amp; Router Character Lock</span>
          </div>
          <p className="text-xs text-slate-400">
            Enrich how Lily speaks across moods and force the router to keep her cute character active during tool and role swaps.
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={value.forceRouterLock}
          onClick={() => onChange({...value, forceRouterLock: !value.forceRouterLock})}
          className={`inline-flex min-h-[38px] items-center gap-2 rounded-xl border px-3.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
            value.forceRouterLock
              ? 'border-blue-500 bg-blue-600/20 text-blue-200'
              : 'border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'
          }`}
        >
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{value.forceRouterLock ? 'Router Lock On' : 'Router Lock Off'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {VOICE_ARCHETYPE_UI.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={value.archetype === item.id}
            onClick={() => onChange({...value, archetype: item.id})}
            className={`rounded-xl border p-3 text-left cursor-pointer transition-colors ${
              value.archetype === item.id
                ? 'border-blue-500 bg-blue-600/15 text-slate-100'
                : 'border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800/70'
            }`}
          >
            <div className="text-xs font-semibold">{item.label}</div>
            <div className="mt-1 text-[11px] leading-snug text-slate-400">{item.note}</div>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-slate-300">Expressiveness</span>
          <div className="grid grid-cols-3 gap-1.5">
            {(['subtle', 'balanced', 'lively'] as ExpressivenessLevel[]).map((lvl) => (
              <button
                key={lvl}
                type="button"
                aria-pressed={value.expressiveness === lvl}
                onClick={() => onChange({...value, expressiveness: lvl})}
                className={`min-h-[36px] rounded-lg border px-2 text-xs font-medium capitalize whitespace-nowrap cursor-pointer ${
                  value.expressiveness === lvl ? 'border-blue-500 bg-blue-600/20 text-blue-200' : 'border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'
                }`}
              >{lvl}</button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-slate-300">Kaomoji Cadence</span>
          <div className="grid grid-cols-3 gap-1.5">
            {(['none', 'light', 'expressive'] as KaomojiCadence[]).map((cad) => (
              <button
                key={cad}
                type="button"
                aria-pressed={value.kaomojiCadence === cad}
                onClick={() => onChange({...value, kaomojiCadence: cad})}
                className={`min-h-[36px] rounded-lg border px-2 text-xs font-medium capitalize whitespace-nowrap cursor-pointer ${
                  value.kaomojiCadence === cad ? 'border-blue-500 bg-blue-600/20 text-blue-200' : 'border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'
                }`}
              >{cad}</button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-slate-300">Coding &amp; Serious Tasks</span>
          <div className="grid grid-cols-2 gap-1.5">
            {([
              {id: 'cute_wrapper_crisp_core', label: 'Cute + Crisp Code'},
              {id: 'always_full_cute', label: 'Always Full Cute'},
            ] as ReadonlyArray<{id: TechnicalBalanceMode; label: string}>).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={value.technicalBalance === opt.id}
                onClick={() => onChange({...value, technicalBalance: opt.id})}
                className={`min-h-[36px] rounded-lg border px-2 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  value.technicalBalance === opt.id ? 'border-blue-500 bg-blue-600/20 text-blue-200' : 'border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'
                }`}
              >{opt.label}</button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <span className="block text-xs font-medium text-slate-300">Signature Expressions</span>
          <div className="flex flex-wrap gap-1.5">
            {value.catchphrases.map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => onChange({...value, catchphrases: value.catchphrases.filter((p) => p !== phrase)})}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1 text-xs text-slate-200 hover:border-red-800/60 hover:text-red-200 cursor-pointer"
              >
                <span>{phrase}</span>
                <X className="h-3 w-3 text-slate-400" aria-hidden="true" />
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={phraseDraft}
              onChange={(e) => setPhraseDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addPhrase(); } }}
              placeholder="Add catchphrase (e.g. hehe~)"
              className="min-h-[38px] flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
            />
            <button type="button" onClick={addPhrase} className="min-h-[38px] rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer">
              Add
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-300">Voice Preview</span>
            <div className="flex items-center gap-1">
              {(['casual', 'emotional', 'coding'] as const).map((kind) => (
                <button key={kind} type="button" onClick={() => setPreviewKind(kind)} className={`rounded-md px-2 py-1 text-[11px] font-medium capitalize cursor-pointer ${previewKind === kind ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'}`}>
                  {kind}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs leading-relaxed text-slate-200">{previewText}</div>
          <input
            type="text"
            value={value.customVoiceNote}
            onChange={(e) => onChange({...value, customVoiceNote: e.target.value})}
            placeholder="Optional custom speaking quirk note..."
            className="min-h-[38px] w-full rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}
