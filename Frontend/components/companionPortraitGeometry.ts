import type {ProfileId} from '../types/conversation.ts';

export interface CompanionTheme {
  hair: string;
  hairShade: string;
  eye: string;
  accent: string;
  outfit: string;
  glow: string;
}

export const COMPANION_THEMES: Record<string, CompanionTheme> = {
  lily: {
    hair: '#4f46e5',
    hairShade: '#312e81',
    eye: '#38bdf8',
    accent: '#f472b6',
    outfit: '#1e293b',
    glow: 'rgba(56, 189, 248, 0.16)',
  },
  coder: {
    hair: '#1e3a8a',
    hairShade: '#0f172a',
    eye: '#22d3ee',
    accent: '#34d399',
    outfit: '#0f172a',
    glow: 'rgba(34, 211, 238, 0.18)',
  },
  researcher: {
    hair: '#0f766e',
    hairShade: '#134e4a',
    eye: '#34d399',
    accent: '#fbbf24',
    outfit: '#1e293b',
    glow: 'rgba(52, 211, 153, 0.16)',
  },
  operator: {
    hair: '#334155',
    hairShade: '#0f172a',
    eye: '#60a5fa',
    accent: '#22d3ee',
    outfit: '#0f172a',
    glow: 'rgba(34, 211, 238, 0.16)',
  },
};

export function getCompanionTheme(profileId: ProfileId): CompanionTheme {
  return COMPANION_THEMES[profileId] ?? COMPANION_THEMES.lily;
}

export function getMouthPath(emotion: string, speaking: boolean, mouthOpen: boolean): string {
  if (speaking && mouthOpen) return 'M 109 157 Q 120 169 131 157 Q 120 152 109 157 Z';
  if (speaking) return 'M 111 158 Q 120 162 129 158';
  if (emotion === 'excited' || emotion === 'happy') return 'M 108 155 Q 120 167 132 155';
  if (emotion === 'playful') return 'M 109 157 Q 121 165 132 154';
  if (emotion === 'surprised') return 'M 115 159 Q 120 167 125 159 Q 120 153 115 159 Z';
  if (emotion === 'sad' || emotion === 'frustrated' || emotion === 'stressed') return 'M 112 162 Q 120 155 128 162';
  if (emotion === 'tired') return 'M 113 159 L 127 159';
  if (emotion === 'curious') return 'M 113 158 Q 121 163 128 156';
  return 'M 111 157 Q 120 163 129 157';
}

export function getBrowOffsets(emotion: string): {left: number; right: number; lift: number} {
  if (emotion === 'curious' || emotion === 'surprised') return {left: -7, right: 4, lift: -4};
  if (emotion === 'excited' || emotion === 'happy' || emotion === 'playful') return {left: -5, right: 5, lift: -3};
  if (emotion === 'sad') return {left: -6, right: 6, lift: 3};
  if (emotion === 'frustrated' || emotion === 'stressed') return {left: 8, right: -8, lift: 2};
  if (emotion === 'tired') return {left: -6, right: 6, lift: 2};
  return {left: 0, right: 0, lift: 0};
}

export function formatCompanionStateLabel(
  thinking: boolean,
  speaking: boolean,
  listening: boolean,
  emotion: string,
): string {
  if (speaking) return 'Speaking';
  if (thinking) return 'Thinking';
  if (listening) return 'Listening';
  if (!emotion || emotion === 'neutral') return 'Ready';
  return emotion.charAt(0).toUpperCase() + emotion.slice(1);
}
