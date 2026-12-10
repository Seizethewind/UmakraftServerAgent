export interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: {results: ArrayLike<{0: {transcript: string}}>}) => void) | null;
  onerror: ((event: {error?: string}) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

export const VOICE_STORAGE_KEYS = {
  autoSpeak: 'lilyai.companion.autoSpeak',
  voiceUri: 'lilyai.companion.voiceUri',
  rate: 'lilyai.companion.speechRate',
} as const;

export function readBoolPref(key: string): boolean {
  return typeof window !== 'undefined' && window.localStorage.getItem(key) === 'true';
}

export function readRatePref(): number {
  if (typeof window === 'undefined') return 1.02;
  const raw = Number(window.localStorage.getItem(VOICE_STORAGE_KEYS.rate));
  return Number.isFinite(raw) && raw >= 0.7 && raw <= 1.4 ? raw : 1.02;
}

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function stripMarkdownForSpeech(input: string): string {
  return input
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_~#>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function loadSortedBrowserVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const seen = new Set<string>();
  const unique = window.speechSynthesis.getVoices().filter((v) => {
    const id = `${v.voiceURI}::${v.lang}`;
    if (!v.voiceURI || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  unique.sort((a, b) => {
    const score = (v: SpeechSynthesisVoice) =>
      (v.default ? 0 : 2) + (v.lang.toLowerCase().startsWith('en') ? 0 : 1);
    return score(a) - score(b);
  });
  return unique;
}
