import {useEffect, useState} from 'react';
import {Circle, Square} from 'lucide-react';
import {motion, useReducedMotion} from 'motion/react';
import type {AvatarFrame} from '../types/agentProfile.ts';
import type {ProfileId} from '../types/conversation.ts';
import {
  formatCompanionStateLabel,
  getBrowOffsets,
  getCompanionTheme,
  getMouthPath,
} from './companionPortraitGeometry.ts';

interface CompanionAvatarProps {
  profileId: ProfileId;
  emotion: string;
  thinking: boolean;
  speaking: boolean;
  listening: boolean;
  companionName?: string;
  portraitUrl?: string | null;
  avatarFrame?: AvatarFrame;
  onToggleAvatarFrame?: () => void;
}

export function CompanionAvatar({
  profileId,
  emotion,
  thinking,
  speaking,
  listening,
  companionName,
  portraitUrl,
  avatarFrame = 'circle',
  onToggleAvatarFrame,
}: CompanionAvatarProps) {
  const reducedMotion = useReducedMotion();
  const [blinking, setBlinking] = useState(false);
  const [mouthOpen, setMouthOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [portraitUrl]);

  useEffect(() => {
    if (reducedMotion) return;
    let blinkTimeout: number | undefined;
    const interval = window.setInterval(() => {
      setBlinking(true);
      blinkTimeout = window.setTimeout(() => setBlinking(false), 140);
    }, 3900);
    return () => {
      window.clearInterval(interval);
      if (blinkTimeout !== undefined) window.clearTimeout(blinkTimeout);
    };
  }, [reducedMotion]);

  useEffect(() => {
    if (!speaking || reducedMotion) {
      setMouthOpen(false);
      return;
    }
    const interval = window.setInterval(() => setMouthOpen((prev) => !prev), 155);
    return () => window.clearInterval(interval);
  }, [speaking, reducedMotion]);

  const theme = getCompanionTheme(profileId);
  const brow = getBrowOffsets(emotion);
  const mouthPath = getMouthPath(emotion, speaking, mouthOpen);
  const blushOpacity = emotion === 'excited' || emotion === 'curious' ? 0.55 : 0.25;
  const displayName =
    companionName?.trim() ||
    (profileId === 'coder'
      ? 'Coder'
      : profileId === 'researcher'
        ? 'Researcher'
        : profileId === 'operator'
          ? 'Operator'
          : 'Lily');
  const statusLabel = formatCompanionStateLabel(thinking, speaking, listening, emotion);

  return (
    <div className="flex flex-col items-center rounded-2xl border border-slate-800 bg-slate-950 p-4">
      <div
        className="relative flex w-full items-center justify-center overflow-hidden rounded-xl border border-slate-800/80 bg-slate-900/70 py-3"
        style={{
          backgroundImage:
            avatarFrame === 'circle' && portraitUrl && !imgFailed
              ? 'radial-gradient(circle at 50% 45%, rgba(244, 114, 182, 0.22), transparent 68%)'
              : `radial-gradient(circle at 50% 42%, ${theme.glow}, transparent 68%)`,
        }}
      >
        {portraitUrl && !imgFailed ? (
          <img
            src={portraitUrl}
            alt={`${displayName} portrait (${statusLabel})`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={`h-56 w-56 sm:h-60 sm:w-60 object-cover select-none transition-all ${
              avatarFrame === 'circle'
                ? 'rounded-full ring-2 ring-pink-300/50 shadow-sm'
                : 'rounded-xl'
            }`}
          />
        ) : (
          <svg viewBox="0 0 240 240" className="h-56 w-56 sm:h-60 sm:w-60 select-none" role="img" aria-label={`${displayName} animated portrait (${statusLabel})`}>
          <motion.g
            animate={
              reducedMotion
                ? undefined
                : {
                    y: speaking ? [0, -2.5, 0] : listening ? [0, -1.5, 0] : [0, -3, 0],
                    rotate: thinking ? -2.2 : listening ? 1.5 : 0,
                  }
            }
            transition={{
              y: {duration: speaking ? 0.48 : 3.2, repeat: Infinity, ease: 'easeInOut'},
              rotate: {duration: 0.4, ease: 'easeOut'},
            }}
            style={{transformOrigin: '120px 150px'}}
          >
            <path d="M 58 96 C 54 152 60 205 74 224 L 166 224 C 180 205 186 152 182 96 C 178 46 152 30 120 30 C 88 30 62 46 58 96 Z" fill={theme.hairShade} />
            <path d="M 66 232 C 70 198 92 186 120 186 C 148 186 170 198 174 232 Z" fill={theme.outfit} />
            <path d="M 96 188 L 120 212 L 144 188 Z" fill="#e2e8f0" />
            <path d="M 111 201 L 120 212 L 129 201 L 123 224 L 117 224 Z" fill={theme.accent} />
            <rect x="109" y="165" width="22" height="26" rx="10" fill="#fde2d4" />
            <path d="M 78 108 C 78 72 96 58 120 58 C 144 58 162 72 162 108 C 162 145 143 172 120 174 C 97 172 78 145 78 108 Z" fill="#ffece1" />
            <ellipse cx="93" cy="141" rx="8" ry="4" fill="#fb7185" opacity={blushOpacity} />
            <ellipse cx="147" cy="141" rx="8" ry="4" fill="#fb7185" opacity={blushOpacity} />

            <motion.g
              animate={{scaleY: blinking ? 0.1 : emotion === 'tired' ? 0.72 : 1}}
              transition={{duration: 0.09}}
              style={{transformOrigin: '120px 124px'}}
            >
              {[98, 142].map((cx) => (
                <g key={cx}>
                  <ellipse cx={cx} cy="124" rx="11" ry="13" fill="#ffffff" />
                  <ellipse cx={cx} cy="125" rx="8" ry="10.5" fill={theme.eye} />
                  <circle cx={cx} cy="126" r="4.5" fill="#0f172a" />
                  <circle cx={cx - 3} cy="120" r="2.7" fill="#ffffff" />
                  <circle cx={cx + 3} cy="129" r="1.4" fill="#ffffff" opacity="0.85" />
                  <path d={`M ${cx - 12} 115 Q ${cx} 109 ${cx + 12} 115`} fill="none" stroke="#1e293b" strokeWidth="2.8" strokeLinecap="round" />
                </g>
              ))}
            </motion.g>

            <path d={`M 86 ${105 + brow.lift} Q 98 ${101 + brow.lift + brow.left} 109 ${105 + brow.lift}`} fill="none" stroke={theme.hairShade} strokeWidth="2.4" strokeLinecap="round" />
            <path d={`M 131 ${105 + brow.lift} Q 142 ${101 + brow.lift + brow.right} 154 ${105 + brow.lift}`} fill="none" stroke={theme.hairShade} strokeWidth="2.4" strokeLinecap="round" />
            <path d="M 119 140 L 118 144 L 121 144" fill="none" stroke="#e2a898" strokeWidth="1.6" strokeLinecap="round" />
            <path d={mouthPath} fill={speaking && mouthOpen ? '#fb7185' : 'none'} stroke="#be6a6c" strokeWidth="2.2" strokeLinecap="round" />

            {profileId === 'researcher' && (
              <g fill="none" stroke="#fbbf24" strokeWidth="1.8" opacity="0.9">
                <rect x="83" y="114" width="30" height="20" rx="6" />
                <rect x="127" y="114" width="30" height="20" rx="6" />
                <line x1="113" y1="123" x2="127" y2="123" />
              </g>
            )}

            <path d="M 68 112 C 66 64 90 40 120 40 C 150 40 174 64 172 112 C 165 86 154 78 146 98 C 138 74 128 72 120 96 C 112 72 102 74 94 98 C 86 78 75 86 68 112 Z" fill={theme.hair} />
            <path d="M 70 98 C 62 128 65 162 76 184 C 78 156 80 126 78 102 Z" fill={theme.hair} />
            <path d="M 170 98 C 178 128 175 162 164 184 C 162 156 160 126 162 102 Z" fill={theme.hair} />
            <path d="M 148 70 L 164 62 L 160 76 Z" fill={theme.accent} />
            <circle cx="151" cy="70" r="3.5" fill="#fef08a" />
          </motion.g>
        </svg>
        )}
      </div>

      <div className="mt-3 flex w-full items-center justify-between gap-2 px-1 text-xs">
        <span className="font-semibold text-slate-100">{displayName}</span>
        <div className="flex items-center gap-2">
          <span className="font-medium text-slate-400">{statusLabel}</span>
          {onToggleAvatarFrame && portraitUrl && !imgFailed && (
            <button
              type="button"
              onClick={onToggleAvatarFrame}
              aria-pressed={avatarFrame === 'circle'}
              title={avatarFrame === 'circle' ? 'Switch to rounded square frame' : 'Switch to circular lily badge frame'}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2 text-[11px] font-medium text-slate-300 hover:border-slate-700 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {avatarFrame === 'circle' ? <Circle className="h-3 w-3 text-pink-300" aria-hidden="true" /> : <Square className="h-3 w-3" aria-hidden="true" />}
              <span>{avatarFrame === 'circle' ? 'Badge' : 'Square'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
