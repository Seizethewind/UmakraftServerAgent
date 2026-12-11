import {useEffect, useState, type FormEvent} from 'react';
import {Check, Plus, X} from 'lucide-react';
import type {PersonalitySnapshot, PersonalityToneValue} from '../hooks/useCompanionDrawer.ts';

interface CompanionTraitsTabProps {
  personality: PersonalitySnapshot | null;
  saving: boolean;
  onSave: (patch: Partial<PersonalitySnapshot>) => Promise<void>;
}

const TONES: ReadonlyArray<{value: PersonalityToneValue; label: string}> = [
  {value: 'warm', label: 'Warm'},
  {value: 'playful', label: 'Playful'},
  {value: 'concise', label: 'Concise'},
  {value: 'technical', label: 'Technical'},
];

export function CompanionTraitsTab({personality, saving, onSave}: CompanionTraitsTabProps) {
  const [name, setName] = useState(personality?.name ?? 'Lily');
  const [tone, setTone] = useState<PersonalityToneValue>(personality?.tone ?? 'warm');
  const [traits, setTraits] = useState<string[]>(personality?.traits ?? []);
  const [newTrait, setNewTrait] = useState('');
  const [rulesText, setRulesText] = useState((personality?.behaviorRules ?? []).join('\n'));
  const [savedFlag, setSavedFlag] = useState(false);

  useEffect(() => {
    if (!personality) return;
    setName(personality.name);
    setTone(personality.tone);
    setTraits(personality.traits);
    setRulesText(personality.behaviorRules.join('\n'));
  }, [personality]);

  function handleAddTrait() {
    const clean = newTrait.trim();
    if (!clean || traits.includes(clean)) return;
    setTraits((prev) => [...prev, clean]);
    setNewTrait('');
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const cleanRules = rulesText.split('\n').map((line) => line.trim()).filter(Boolean);
    await onSave({
      name: name.trim() || 'Lily',
      tone,
      traits,
      behaviorRules: cleanRules,
    });
    setSavedFlag(true);
    window.setTimeout(() => setSavedFlag(false), 1800);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <p className="text-[11px] text-slate-400">
        Quick shortcut — edits to Lily&apos;s base identity sync directly with Agent Profile.
      </p>
      <div className="space-y-1.5">
        <label htmlFor="companion-name" className="block text-xs font-medium text-slate-300">
          Companion Name
        </label>
        <input
          id="companion-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="min-h-[40px] w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
        />
      </div>

      <div className="space-y-1.5">
        <span className="block text-xs font-medium text-slate-300">Conversation Tone</span>
        <div className="grid grid-cols-2 gap-2">
          {TONES.map((item) => {
            const active = tone === item.value;
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={active}
                onClick={() => setTone(item.value)}
                className={`min-h-[40px] rounded-xl border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-blue-500 bg-blue-600/20 text-blue-200'
                    : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700 hover:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <span className="block text-xs font-medium text-slate-300">Personality Traits</span>
        <div className="flex flex-wrap gap-1.5">
          {traits.map((trait) => (
            <span
              key={trait}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-200"
            >
              <span>{trait}</span>
              <button
                type="button"
                aria-label={`Remove trait ${trait}`}
                onClick={() => setTraits((prev) => prev.filter((t) => t !== trait))}
                className="text-slate-400 hover:text-red-300 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={newTrait}
            onChange={(e) => setNewTrait(e.target.value)}
            placeholder="Add trait (e.g. empathetic)"
            aria-label="New trait"
            className="min-h-[40px] flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleAddTrait}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs font-medium text-slate-200 hover:border-slate-700 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add</span>
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="companion-rules" className="block text-xs font-medium text-slate-300">
          Behavior Rules (one per line)
        </label>
        <textarea
          id="companion-rules"
          rows={4}
          value={rulesText}
          onChange={(e) => setRulesText(e.target.value)}
          className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs leading-relaxed text-slate-100 focus:border-blue-500 focus:outline-none"
        />
      </div>

      <button
        type="submit"
        disabled={saving}
        className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Check className="h-4 w-4" aria-hidden="true" />
        <span>{saving ? 'Saving...' : savedFlag ? 'Saved' : 'Save Traits'}</span>
      </button>
    </form>
  );
}
