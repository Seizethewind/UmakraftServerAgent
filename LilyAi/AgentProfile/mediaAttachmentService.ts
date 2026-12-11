import crypto from 'node:crypto';
import net from 'node:net';
import type {MessageAttachment, MessageEmbed, MessageEmbedField} from '../types.ts';
import type {AgentProfileStore} from './agentProfileStore.ts';
import {generateAnchoredEmoteDraft} from './openAiImageAdapter.ts';
import {buildMediaUrl, isValidEmoteCategory, type EmoteCategory, type StoredMediaRecord} from './types.ts';

const MAX_EPHEMERAL_MEDIA = 40;

export interface ResolvedMediaBuffer {
  buffer: Buffer;
  mimeType: string;
  filename: string;
}

export interface AttachImageInput {
  source?: unknown;
  emotion?: unknown;
  emoteId?: unknown;
  prompt?: unknown;
  url?: unknown;
  caption?: unknown;
  alt?: unknown;
  embedTitle?: unknown;
  embedDescription?: unknown;
  embedFields?: unknown;
}

function isPrivateOrLocalHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!lower || lower === 'localhost' || lower.endsWith('.local') || lower.endsWith('.internal')) return true;
  const ipVer = net.isIP(lower);
  if (ipVer === 4) {
    const [a = 0, b = 0] = lower.split('.').map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    return false;
  }
  if (ipVer === 6) {
    return lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80');
  }
  return false;
}

export function validateSafeHttpsImageUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) throw new Error('Image URL is required when source is "url".');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid image URL.');
  }
  if (parsed.protocol !== 'https:') throw new Error('Only public https:// image URLs are allowed.');
  if (parsed.username || parsed.password) throw new Error('Image URLs must not contain embedded credentials.');
  if (isPrivateOrLocalHost(parsed.hostname)) throw new Error('Local or private network image URLs are not permitted.');
  return parsed.toString();
}

function inferMimeFromUrl(url: string): string {
  const pathLower = new URL(url).pathname.toLowerCase();
  if (pathLower.endsWith('.gif')) return 'image/gif';
  if (pathLower.endsWith('.webp')) return 'image/webp';
  if (pathLower.endsWith('.jpg') || pathLower.endsWith('.jpeg')) return 'image/jpeg';
  return 'image/png';
}

function extFromMime(mimeType: string): string {
  if (mimeType === 'image/gif') return 'gif';
  if (mimeType === 'image/webp') return 'webp';
  if (mimeType === 'image/jpeg') return 'jpg';
  return 'png';
}

function normalizeEmbedFields(raw: unknown): MessageEmbedField[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const fields = raw
    .filter((f): f is {label?: unknown; value?: unknown; inline?: unknown} => Boolean(f && typeof f === 'object'))
    .map((f) => ({
      label: typeof f.label === 'string' ? f.label.trim() : '',
      value: typeof f.value === 'string' ? f.value.trim() : '',
      inline: typeof f.inline === 'boolean' ? f.inline : undefined,
    }))
    .filter((f) => f.label && f.value)
    .slice(0, 8);
  return fields.length > 0 ? fields : undefined;
}

export function createMediaAttachmentService(agentProfile: AgentProfileStore) {
  const ephemeral = new Map<string, StoredMediaRecord>();

  function putEphemeral(record: StoredMediaRecord): void {
    if (ephemeral.size >= MAX_EPHEMERAL_MEDIA) {
      const oldest = ephemeral.keys().next().value;
      if (oldest) ephemeral.delete(oldest);
    }
    ephemeral.set(record.id, record);
  }

  function getMedia(id: string): StoredMediaRecord | undefined {
    return agentProfile.getMedia(id) ?? ephemeral.get(id);
  }

  async function resolveAttachmentBuffer(attachment: MessageAttachment): Promise<ResolvedMediaBuffer | null> {
    if (!attachment.mediaId) return null;
    const record = getMedia(attachment.mediaId);
    if (!record) return null;
    const ext = extFromMime(record.mimeType);
    return {
      buffer: Buffer.from(record.dataBase64, 'base64'),
      mimeType: record.mimeType,
      filename: `${attachment.id}.${ext}`,
    };
  }

  async function attachImage(input: AttachImageInput): Promise<{
    attachment: MessageAttachment;
    embed?: MessageEmbed;
    summary: string;
  }> {
    const rawSource = typeof input.source === 'string' ? input.source.trim().toLowerCase() : 'emote';
    const caption = typeof input.caption === 'string' && input.caption.trim() ? input.caption.trim() : undefined;
    const rawEmotion = typeof input.emotion === 'string' ? input.emotion.trim().toLowerCase() : 'happy';
    const emotion: EmoteCategory = isValidEmoteCategory(rawEmotion) ? rawEmotion : 'happy';

    let attachment: MessageAttachment;

    if (rawSource === 'url') {
      const safeUrl = validateSafeHttpsImageUrl(typeof input.url === 'string' ? input.url : '');
      const mimeType = inferMimeFromUrl(safeUrl);
      const alt = typeof input.alt === 'string' && input.alt.trim() ? input.alt.trim() : caption ?? 'Attached image';
      attachment = {id: `att_url_${crypto.randomBytes(4).toString('hex')}`, source: 'url', mimeType, url: safeUrl, alt, caption};
    } else if (rawSource === 'generate') {
      const prompt = typeof input.prompt === 'string' && input.prompt.trim() ? input.prompt.trim() : `Cute Lily expression (${emotion})`;
      const profile = agentProfile.getProfile();
      const draft = await generateAnchoredEmoteDraft({
        emotion,
        appearanceLock: profile.appearanceLock,
        customCue: prompt,
        anchor: agentProfile.getAnchorImage(),
      });
      const id = `gen_${crypto.randomBytes(6).toString('hex')}`;
      putEphemeral({id, mimeType: draft.mimeType, byteSize: draft.byteSize, dataBase64: draft.dataBase64});
      const alt = typeof input.alt === 'string' && input.alt.trim() ? input.alt.trim() : caption ?? `${profile.name} generated image`;
      attachment = {id, source: 'generated', mimeType: draft.mimeType, url: buildMediaUrl(id), alt, caption, emotion, mediaId: id};
    } else {
      const emoteId = typeof input.emoteId === 'string' ? input.emoteId.trim() : '';
      const explicit = emoteId ? agentProfile.listEmotes().find((e) => e.id === emoteId) : undefined;
      if (explicit) {
        const alt = typeof input.alt === 'string' && input.alt.trim() ? input.alt.trim() : caption ?? explicit.label;
        attachment = {
          id: explicit.id, source: 'emote', mimeType: explicit.mimeType,
          url: buildMediaUrl(explicit.id), alt, caption, emotion: explicit.emotion, mediaId: explicit.id,
        };
      } else {
        const resolved = agentProfile.resolvePortraitForEmotion(emotion);
        if (resolved?.emoteId) {
          const item = agentProfile.listEmotes().find((e) => e.id === resolved.emoteId);
          const mimeType = item?.mimeType ?? 'image/png';
          const alt = typeof input.alt === 'string' && input.alt.trim() ? input.alt.trim() : caption ?? item?.label ?? `Lily (${resolved.matchedEmotion})`;
          attachment = {
            id: resolved.emoteId, source: 'emote', mimeType,
            url: resolved.mediaUrl, alt, caption, emotion: resolved.matchedEmotion, mediaId: resolved.emoteId,
          };
        } else {
          const anchor = agentProfile.getAnchorImage();
          if (!anchor) {
            throw new Error('No EmotePool images or portrait anchor are configured yet.');
          }
          const id = `anchor_${crypto.randomBytes(4).toString('hex')}`;
          putEphemeral({id, mimeType: anchor.mimeType, byteSize: anchor.buffer.length, dataBase64: anchor.buffer.toString('base64')});
          const alt = typeof input.alt === 'string' && input.alt.trim() ? input.alt.trim() : caption ?? `Lily (${emotion})`;
          attachment = {id, source: 'emote', mimeType: anchor.mimeType, url: buildMediaUrl(id), alt, caption, emotion, mediaId: id};
        }
      }
    }

    const title = typeof input.embedTitle === 'string' && input.embedTitle.trim() ? input.embedTitle.trim() : undefined;
    const description = typeof input.embedDescription === 'string' && input.embedDescription.trim() ? input.embedDescription.trim() : undefined;
    const fields = normalizeEmbedFields(input.embedFields);
    const embed: MessageEmbed | undefined = title || description || fields ? {title, description, fields} : undefined;

    return {
      attachment,
      embed,
      summary: `Attached ${attachment.source} image (${attachment.alt}${attachment.emotion ? ` · ${attachment.emotion}` : ''}) to the current reply.`,
    };
  }

  return {getMedia, resolveAttachmentBuffer, attachImage};
}

export type MediaAttachmentService = ReturnType<typeof createMediaAttachmentService>;
