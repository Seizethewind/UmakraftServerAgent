import {useRef} from 'react';
import {Circle, RotateCcw, Sparkles, Square, Upload} from 'lucide-react';
import type {AvatarFrame, AvatarMode} from '../types/agentProfile.ts';

interface AgentProfileAnchorCardProps {
  name: string;
  avatarUrl: string | null;
  avatarMode: AvatarMode;
  avatarFrame: AvatarFrame;
  uploading: boolean;
  onUploadAvatar: (file: File) => Promise<boolean>;
  onUseDefaultAvatar: () => Promise<boolean>;
  onClearAvatar: () => Promise<boolean>;
  onFrameChange: (frame: AvatarFrame) => void;
}

export function AgentProfileAnchorCard({
  name,
  avatarUrl,
  avatarMode,
  avatarFrame,
  uploading,
  onUploadAvatar,
  onUseDefaultAvatar,
  onClearAvatar,
  onFrameChange,
}: AgentProfileAnchorCardProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const frameClass =
    avatarFrame === 'circle'
      ? 'rounded-full ring-2 ring-pink-300/45 border-pink-300/30'
      : 'rounded-2xl border-slate-800';

  const modeLabel =
    avatarMode === 'custom'
      ? 'Custom anchor'
      : avatarMode === 'default'
        ? 'Default Lily anchor'
        : 'SVG portrait';

  return (
    <div className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900 p-5">
      <div className="space-y-2 text-center">
        <div
          className={`flex h-44 w-44 items-center justify-center overflow-hidden border bg-slate-950 transition-all ${frameClass}`}
          style={
            avatarFrame === 'circle' && avatarUrl
              ? {backgroundImage: 'radial-gradient(circle at 50% 45%, rgba(244,114,182,0.16), transparent 72%)'}
              : undefined
          }
        >
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={`${name} profile anchor`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="px-4 text-center text-xs text-slate-400">
              Animated SVG portrait active · Default Lily anchor used for AI emotes
            </div>
          )}
        </div>
        <p className="text-[11px] font-medium text-slate-400">{modeLabel}</p>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void onUploadAvatar(file);
          e.target.value = '';
        }}
      />

      <div className="flex w-full flex-col gap-2">
        <button
          type="button"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
          className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{uploading ? 'Updating...' : 'Upload Custom Anchor'}</span>
        </button>

        {avatarMode !== 'default' && (
          <button
            type="button"
            disabled={uploading}
            onClick={() => void onUseDefaultAvatar()}
            className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs font-medium text-slate-200 hover:border-slate-700 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-pink-300" aria-hidden="true" />
            <span>Use Default Lily</span>
          </button>
        )}

        {avatarMode !== 'svg' && (
          <button
            type="button"
            disabled={uploading}
            onClick={() => void onClearAvatar()}
            className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs font-medium text-slate-400 hover:border-slate-700 hover:bg-slate-800 hover:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Use SVG Only</span>
          </button>
        )}
      </div>

      <div className="w-full space-y-1.5 border-t border-slate-800 pt-3">
        <span className="block text-[11px] font-medium text-slate-400">Portrait Frame Style</span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            aria-pressed={avatarFrame === 'circle'}
            onClick={() => onFrameChange('circle')}
            className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              avatarFrame === 'circle'
                ? 'border-blue-500 bg-blue-600/20 text-blue-200'
                : 'border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Circle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Circle</span>
          </button>
          <button
            type="button"
            aria-pressed={avatarFrame === 'square'}
            onClick={() => onFrameChange('square')}
            className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              avatarFrame === 'square'
                ? 'border-blue-500 bg-blue-600/20 text-blue-200'
                : 'border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Square className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Square</span>
          </button>
        </div>
      </div>

      <p className="text-center text-[11px] text-slate-400">PNG, JPEG, WebP, or GIF up to 2 MB</p>
    </div>
  );
}
