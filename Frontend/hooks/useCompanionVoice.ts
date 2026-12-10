import {useCallback, useEffect, useRef, useState} from 'react';
import {
  getSpeechRecognitionCtor,
  loadSortedBrowserVoices,
  readBoolPref,
  readRatePref,
  stripMarkdownForSpeech,
  VOICE_STORAGE_KEYS,
  type SpeechRecognitionInstanceLike,
} from './companionVoiceUtils.ts';

export function useCompanionVoice() {
  const ttsSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    'SpeechSynthesisUtterance' in window;
  const sttSupported = Boolean(getSpeechRecognitionCtor());

  const [autoSpeak, setAutoSpeakState] = useState<boolean>(() =>
    readBoolPref(VOICE_STORAGE_KEYS.autoSpeak),
  );
  const [speechRate, setSpeechRateState] = useState<number>(readRatePref);
  const [selectedVoiceUri, setSelectedVoiceUriState] = useState<string>(() =>
    typeof window !== 'undefined'
      ? window.localStorage.getItem(VOICE_STORAGE_KEYS.voiceUri) ?? ''
      : '',
  );
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);

  const stopSpeaking = useCallback(() => {
    if (!ttsSupported) return;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [ttsSupported]);

  useEffect(() => {
    if (!ttsSupported) return;
    const load = () => setVoices(loadSortedBrowserVoices());
    load();
    window.speechSynthesis.addEventListener?.('voiceschanged', load);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', load);
      window.speechSynthesis.cancel();
    };
  }, [ttsSupported]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const setAutoSpeak = useCallback(
    (next: boolean) => {
      setAutoSpeakState(next);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(VOICE_STORAGE_KEYS.autoSpeak, String(next));
      }
      if (!next) stopSpeaking();
    },
    [stopSpeaking],
  );

  const setSpeechRate = useCallback((rate: number) => {
    const clamped = Math.min(1.35, Math.max(0.75, rate));
    setSpeechRateState(clamped);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(VOICE_STORAGE_KEYS.rate, String(clamped));
    }
  }, []);

  const setSelectedVoiceUri = useCallback((uri: string) => {
    setSelectedVoiceUriState(uri);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(VOICE_STORAGE_KEYS.voiceUri, uri);
    }
  }, []);

  const speak = useCallback(
    (rawText: string) => {
      if (!ttsSupported) return;
      const clean = stripMarkdownForSpeech(rawText);
      if (!clean) return;
      setVoiceError('');
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(clean);
      const chosen = voices.find((v) => v.voiceURI === selectedVoiceUri);
      if (chosen) utterance.voice = chosen;
      utterance.rate = speechRate;
      utterance.onstart = () => setSpeaking(true);
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utterance);
    },
    [ttsSupported, voices, selectedVoiceUri, speechRate],
  );

  const toggleListening = useCallback(
    (onTranscript: (text: string) => void) => {
      setVoiceError('');
      if (listening && recognitionRef.current) {
        recognitionRef.current.stop();
        setListening(false);
        return;
      }
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setVoiceError('Speech recognition is not supported in this browser.');
        return;
      }
      const recognition = new Ctor();
      recognition.lang = 'en-US';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) onTranscript(transcript);
      };
      recognition.onerror = (event) => {
        setVoiceError(event.error ? `Mic error: ${event.error}` : 'Microphone unavailable.');
        setListening(false);
      };
      recognition.onend = () => setListening(false);
      recognitionRef.current = recognition;
      setListening(true);
      recognition.start();
    },
    [listening],
  );

  return {
    ttsSupported,
    sttSupported,
    autoSpeak,
    setAutoSpeak,
    speechRate,
    setSpeechRate,
    voices,
    selectedVoiceUri,
    setSelectedVoiceUri,
    speaking,
    listening,
    voiceError,
    speak,
    stopSpeaking,
    toggleListening,
  };
}
