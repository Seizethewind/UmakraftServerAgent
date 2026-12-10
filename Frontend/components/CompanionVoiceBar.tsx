import {Square, Volume2, VolumeX} from 'lucide-react';

interface CompanionVoiceBarProps {
  ttsSupported: boolean;
  autoSpeak: boolean;
  speaking: boolean;
  speechRate: number;
  voices: SpeechSynthesisVoice[];
  selectedVoiceUri: string;
  latestReplyText?: string;
  voiceError: string;
  onToggleAutoSpeak: () => void;
  onRateChange: (rate: number) => void;
  onVoiceChange: (uri: string) => void;
  onSpeakLatest: () => void;
  onStopSpeaking: () => void;
}

export function CompanionVoiceBar({
  ttsSupported,
  autoSpeak,
  speaking,
  speechRate,
  voices,
  selectedVoiceUri,
  latestReplyText,
  voiceError,
  onToggleAutoSpeak,
  onRateChange,
  onVoiceChange,
  onSpeakLatest,
  onStopSpeaking,
}: CompanionVoiceBarProps) {
  if (!ttsSupported) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-950 p-3 text-xs text-slate-400">
        Browser speech synthesis is unavailable in this browser.
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950 p-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-pressed={autoSpeak}
          onClick={onToggleAutoSpeak}
          className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            autoSpeak
              ? 'border-blue-500 bg-blue-600/20 text-blue-200'
              : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:bg-slate-800'
          }`}
        >
          {autoSpeak ? (
            <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <VolumeX className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{autoSpeak ? 'Auto-Speak On' : 'Auto-Speak Off'}</span>
        </button>

        {speaking ? (
          <button
            type="button"
            onClick={onStopSpeaking}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-700/70 bg-amber-950/60 px-3 text-xs font-medium text-amber-200 hover:bg-amber-900/60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Square className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Stop</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={!latestReplyText}
            onClick={onSpeakLatest}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 text-xs font-medium text-slate-200 hover:border-slate-700 hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Replay</span>
          </button>
        )}
      </div>

      {voices.length > 0 && (
        <select
          aria-label="Companion voice"
          value={selectedVoiceUri}
          onChange={(e) => onVoiceChange(e.target.value)}
          className="min-h-[38px] w-full rounded-xl border border-slate-800 bg-slate-900 px-3 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
        >
          <option value="">System Default Voice</option>
          {voices.slice(0, 30).map((voice, idx) => (
            <option key={`${voice.voiceURI}::${voice.lang}::${idx}`} value={voice.voiceURI}>
              {voice.name} ({voice.lang})
            </option>
          ))}
        </select>
      )}

      <label className="flex items-center justify-between gap-3 text-xs text-slate-400 tabular-nums">
        <span>Speed {speechRate.toFixed(2)}x</span>
        <input
          type="range"
          min="0.8"
          max="1.3"
          step="0.05"
          value={speechRate}
          onChange={(e) => onRateChange(Number(e.target.value))}
          className="w-28 accent-blue-500 cursor-pointer"
        />
      </label>

      {voiceError && <p className="text-xs text-amber-300">{voiceError}</p>}
    </div>
  );
}
