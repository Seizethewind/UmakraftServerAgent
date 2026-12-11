import crypto from 'node:crypto';
import {parseAndValidateImageUpload} from './imageValidation.ts';
import {DEFAULT_VISUAL_APPEARANCE_LOCK, EMOTION_EXPRESSION_CUES} from './profileDefaults.ts';
import type {AiEmoteDraft, AnchorImagePayload, EmoteCategory} from './types.ts';

const DEFAULT_IMAGE_MODEL = 'gpt-image-1';

interface OpenAiImageResponse {
  data?: Array<{b64_json?: string; url?: string}>;
  error?: {message?: string};
}

export interface ImageEndpointTargets {
  editsUrl: string;
  generationsUrl: string;
}

export function resolveImageEndpoints(rawBaseUrl: string): ImageEndpointTargets | null {
  const trimmed = rawBaseUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const isLocal = parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (parsed.protocol !== 'https:' && !isLocal) return null;
    let clean = parsed.pathname.replace(/\/+$/, '');
    for (const suffix of ['/chat/completions', '/embeddings', '/images/edits', '/images/generations']) {
      if (clean.endsWith(suffix)) clean = clean.slice(0, -suffix.length);
    }
    const base = new URL(parsed.toString());
    base.pathname = `${clean}/images/edits`;
    const gen = new URL(parsed.toString());
    gen.pathname = `${clean}/images/generations`;
    return {editsUrl: base.toString(), generationsUrl: gen.toString()};
  } catch {
    return null;
  }
}

export function getImageGeneratorConfigStatus() {
  const targets = resolveImageEndpoints(process.env.LLM_BASE_URL ?? '');
  const hasKey = Boolean((process.env.LLM_API_KEY ?? '').trim());
  const defaultModel = (process.env.LLM_IMAGE_MODEL ?? DEFAULT_IMAGE_MODEL).trim() || DEFAULT_IMAGE_MODEL;
  return {configured: Boolean(targets && hasKey), baseUrlConfigured: Boolean(targets), defaultModel};
}

export function buildAnchoredEmotionPrompt(params: {
  emotion: EmoteCategory;
  appearanceLock?: string;
  customCue?: string;
}): string {
  const lock = params.appearanceLock?.trim() || DEFAULT_VISUAL_APPEARANCE_LOCK;
  const cue = params.customCue?.trim() || EMOTION_EXPRESSION_CUES[params.emotion];
  return [
    `Visual Appearance Lock: ${lock}`,
    `Target Emotion (${params.emotion}): ${cue}`,
    `Direction: Keep the exact same chibi character identity, hair, twin-tails, white lily hairpin, bar clips, eyes, idol outfit, and soft pastel circular lily emblem framing from the reference image. Change only facial expression, subtle pose gesture, and mood lighting to clearly express "${params.emotion}". Clean high-craft anime chibi illustration, no text or watermarks.`,
  ].join('\n');
}

function isAllowedImageDownloadUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    const isLocal = u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1');
    return u.protocol === 'https:' || isLocal;
  } catch {
    return false;
  }
}

async function decodeImagePayload(
  payload: OpenAiImageResponse,
  fetchImpl: typeof fetch,
): Promise<{b64: string; mimeHint?: string}> {
  const entry = payload.data?.[0];
  if (entry?.b64_json?.trim()) return {b64: entry.b64_json.trim()};
  if (entry?.url?.trim() && isAllowedImageDownloadUrl(entry.url.trim())) {
    const dl = await fetchImpl(entry.url.trim(), {signal: AbortSignal.timeout(25_000)});
    if (!dl.ok) throw new Error(`Failed to fetch generated image URL (HTTP ${dl.status}).`);
    const buf = Buffer.from(await dl.arrayBuffer());
    return {b64: buf.toString('base64'), mimeHint: dl.headers.get('content-type') ?? undefined};
  }
  throw new Error(payload.error?.message ?? 'Image endpoint returned no image payload.');
}

async function requestEditEndpoint(params: {
  editsUrl: string;
  apiKey: string;
  model: string;
  prompt: string;
  anchor: AnchorImagePayload;
  fetchImpl: typeof fetch;
}): Promise<{response: Response; json: OpenAiImageResponse}> {
  const run = async (includeResponseFormat: boolean) => {
    const form = new FormData();
    const ext = params.anchor.mimeType.split('/')[1] || 'png';
    form.append('image', new Blob([new Uint8Array(params.anchor.buffer)], {type: params.anchor.mimeType}), `lily-anchor.${ext}`);
    form.append('prompt', params.prompt);
    form.append('model', params.model);
    form.append('n', '1');
    form.append('size', '1024x1024');
    if (includeResponseFormat) form.append('response_format', 'b64_json');
    const response = await params.fetchImpl(params.editsUrl, {
      method: 'POST',
      headers: {Authorization: `Bearer ${params.apiKey}`},
      body: form,
      signal: AbortSignal.timeout(60_000),
    });
    const json = (await response.json().catch(() => ({}))) as OpenAiImageResponse;
    return {response, json};
  };

  const first = await run(true);
  if (first.response.status === 400 && /response_format/i.test(first.json.error?.message ?? '')) {
    return run(false);
  }
  return first;
}

export async function generateAnchoredEmoteDraft(params: {
  emotion: EmoteCategory;
  appearanceLock?: string;
  customCue?: string;
  modelOverride?: string;
  anchor: AnchorImagePayload | null;
  fetchImpl?: typeof fetch;
}): Promise<AiEmoteDraft> {
  const targets = resolveImageEndpoints(process.env.LLM_BASE_URL ?? '');
  const apiKey = (process.env.LLM_API_KEY ?? '').trim();
  if (!targets || !apiKey) {
    throw new Error('Image generation requires LLM_BASE_URL and LLM_API_KEY to be configured.');
  }
  const fetchImpl = params.fetchImpl ?? fetch;
  const model = params.modelOverride?.trim() || getImageGeneratorConfigStatus().defaultModel;
  const prompt = buildAnchoredEmotionPrompt({
    emotion: params.emotion,
    appearanceLock: params.appearanceLock,
    customCue: params.customCue,
  });

  let payload: OpenAiImageResponse | null = null;
  let lastError = 'Image endpoint failed.';

  if (params.anchor) {
    const editRes = await requestEditEndpoint({editsUrl: targets.editsUrl, apiKey, model, prompt, anchor: params.anchor, fetchImpl});
    if (editRes.response.ok && editRes.json.data?.[0]) {
      payload = editRes.json;
    } else {
      lastError = editRes.json.error?.message || `HTTP ${editRes.response.status} from /images/edits`;
      const canFallback = editRes.response.status === 404 || editRes.response.status === 405;
      if (!canFallback) throw new Error(lastError);
    }
  }

  if (!payload) {
    const genRes = await fetchImpl(targets.generationsUrl, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}`},
      body: JSON.stringify({model, prompt, n: 1, size: '1024x1024'}),
      signal: AbortSignal.timeout(60_000),
    });
    const genJson = (await genRes.json().catch(() => ({}))) as OpenAiImageResponse;
    if (!genRes.ok) {
      throw new Error(genJson.error?.message || `${lastError} (fallback HTTP ${genRes.status})`);
    }
    payload = genJson;
  }

  const raw = await decodeImagePayload(payload, fetchImpl);
  const validated = parseAndValidateImageUpload({dataBase64: raw.b64, mimeType: raw.mimeHint});
  return {
    draftId: `draft_${params.emotion}_${crypto.randomBytes(4).toString('hex')}`,
    emotion: params.emotion,
    label: `Lily ${params.emotion}`,
    mimeType: validated.mimeType,
    byteSize: validated.byteSize,
    dataBase64: validated.dataBase64,
    dataUrl: `data:${validated.mimeType};base64,${validated.dataBase64}`,
    modelUsed: model,
  };
}
