import {useState} from 'react';
import {Plus, X} from 'lucide-react';

interface AgentProfileRuleListProps {
  title: string;
  items: string[];
  placeholder: string;
  onChange: (next: string[]) => void;
}

export function AgentProfileRuleList({title, items, placeholder, onChange}: AgentProfileRuleListProps) {
  const [draft, setDraft] = useState('');

  function add() {
    const clean = draft.trim();
    if (!clean || items.includes(clean)) return;
    onChange([...items, clean]);
    setDraft('');
  }

  return (
    <div className="space-y-2 rounded-2xl border border-slate-800 bg-slate-900 p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
        <span className="font-mono text-xs tabular-nums text-slate-400">{items.length} rules</span>
      </div>
      <div className="space-y-1.5">
        {items.map((rule, idx) => (
          <div key={`${rule}-${idx}`} className="flex items-start justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-200">
            <span className="leading-relaxed">{rule}</span>
            <button
              type="button"
              aria-label={`Remove rule ${rule}`}
              onClick={() => onChange(items.filter((_, i) => i !== idx))}
              className="mt-0.5 text-slate-400 hover:text-red-300 shrink-0 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          className="min-h-[40px] flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={add}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs font-medium text-slate-200 hover:border-slate-700 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Add</span>
        </button>
      </div>
    </div>
  );
}
