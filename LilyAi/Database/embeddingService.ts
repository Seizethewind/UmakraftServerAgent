import {GoogleGenAI} from '@google/genai';
import {
  EMBEDDING_DIMENSIONS,
  fitEmbeddingDimensions,
  toVectorLiteral,
} from './vectorMath.ts';

export {EMBEDDING_DIMENSIONS, toVectorLiteral};

const DEFAULT_ROUTER_EMBEDDING_MODEL = 'text-embedding-3-small';
const GEMINI_EMBEDDING_MODEL = 'gemini-embedding-2';

let cachedKey = '';
let cachedClient: GoogleGenAI | null = null;

interface OpenAiEmbeddingPayload {
  data?: Array<{embedding?: number[]}>;
  error?: {message?: string};
}

export interface EmbeddingProbeReport {
  ok: boolean;
  provider: 'router' | 'gemini' | 'none';
  model: string;
  dimensions: number;
  rawDimensions?: number;
  latencyMs: number;
  error?: string;
}

export function resolveRouterEmbeddingEndpoint(rawBaseUrl: string): string | null {
  const trimmed = rawBaseUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (parsed.protocol !== 'https:' && !isLocalHttp) {
      return null;
    }
    let cleanPath = parsed.pathname.replace(/\/+$/, '');
    if (cleanPath.endsWith('/chat/completions')) {
      cleanPath = cleanPath.slice(0, -'/chat/completions'.length);
    }
    parsed.pathname = cleanPath.endsWith('/embeddings')
      ? cleanPath
      : `${cleanPath}/embeddings`;
    return parsed.toString();
  } catch {
    return null;
  }
}

function getRouterEmbeddingConfig() {
  const endpoint = resolveRouterEmbeddingEndpoint(process.env.LLM_BASE_URL ?? '');
  const apiKey = (process.env.LLM_API_KEY ?? '').trim();
  const model =
    (process.env.LLM_EMBEDDING_MODEL ?? DEFAULT_ROUTER_EMBEDDING_MODEL).trim() ||
    DEFAULT_ROUTER_EMBEDDING_MODEL;
  return {endpoint, apiKey, model};
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!cachedClient || cachedKey !== apiKey) {
    cachedKey = apiKey;
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
    });
  }
  return cachedClient;
}

export function isEmbeddingsAvailable(): boolean {
  const router = getRouterEmbeddingConfig();
  if (router.endpoint && router.apiKey) return true;
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

async function requestRouterEmbedding(text: string): Promise<{
  vector: number[] | null;
  rawDimensions?: number;
  model: string;
  error?: string;
}> {
  const {endpoint, apiKey, model} = getRouterEmbeddingConfig();
  if (!endpoint || !apiKey) {
    return {vector: null, model, error: 'Router LLM_BASE_URL or LLM_API_KEY missing.'};
  }

  const attempt = async (includeDimensions: boolean) => {
    const payload: Record<string, unknown> = {model, input: text};
    if (includeDimensions) payload.dimensions = EMBEDDING_DIMENSIONS;
    return fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
  };

  try {
    let res = await attempt(true);
    if (res.status === 400) res = await attempt(false);
    const json = (await res.json().catch(() => ({}))) as OpenAiEmbeddingPayload;
    if (!res.ok) {
      const detail = json.error?.message ? `: ${json.error.message}` : '';
      return {vector: null, model, error: `HTTP ${res.status}${detail}`};
    }
    const raw = json.data?.[0]?.embedding;
    const fitted = fitEmbeddingDimensions(raw);
    if (!fitted) {
      return {vector: null, model, error: 'Router returned empty or invalid vector.'};
    }
    return {vector: fitted, rawDimensions: raw?.length, model};
  } catch (err) {
    return {
      vector: null,
      model,
      error: err instanceof Error ? err.message : 'Router embedding request failed.',
    };
  }
}

async function requestGeminiEmbedding(text: string): Promise<{
  vector: number[] | null;
  rawDimensions?: number;
  error?: string;
}> {
  const ai = getGeminiClient();
  if (!ai) return {vector: null, error: 'GEMINI_API_KEY not configured.'};
  try {
    const result = await ai.models.embedContent({
      model: GEMINI_EMBEDDING_MODEL,
      contents: text,
      config: {outputDimensionality: EMBEDDING_DIMENSIONS},
    });
    const raw = result.embeddings?.[0]?.values;
    const fitted = fitEmbeddingDimensions(raw);
    if (!fitted) return {vector: null, error: 'Gemini returned invalid vector.'};
    return {vector: fitted, rawDimensions: raw?.length};
  } catch (err) {
    return {vector: null, error: err instanceof Error ? err.message : 'Gemini request failed.'};
  }
}

export async function embedText(text: string): Promise<number[] | null> {
  const clean = text.trim().slice(0, 8000);
  if (!clean) return null;
  const router = getRouterEmbeddingConfig();
  if (router.endpoint && router.apiKey) {
    const res = await requestRouterEmbedding(clean);
    if (res.vector) return res.vector;
  }
  const gem = await requestGeminiEmbedding(clean);
  return gem.vector;
}

export async function probeEmbeddingStatus(): Promise<EmbeddingProbeReport> {
  const startedAt = Date.now();
  const router = getRouterEmbeddingConfig();
  if (router.endpoint && router.apiKey) {
    const res = await requestRouterEmbedding('umakraft embedding health probe');
    return {
      ok: Boolean(res.vector),
      provider: 'router',
      model: res.model,
      dimensions: res.vector?.length ?? 0,
      rawDimensions: res.rawDimensions,
      latencyMs: Date.now() - startedAt,
      error: res.error,
    };
  }
  if (process.env.GEMINI_API_KEY?.trim()) {
    const res = await requestGeminiEmbedding('umakraft embedding health probe');
    return {
      ok: Boolean(res.vector),
      provider: 'gemini',
      model: GEMINI_EMBEDDING_MODEL,
      dimensions: res.vector?.length ?? 0,
      rawDimensions: res.rawDimensions,
      latencyMs: Date.now() - startedAt,
      error: res.error,
    };
  }
  return {ok: false, provider: 'none', model: 'unconfigured', dimensions: 0, latencyMs: Date.now() - startedAt, error: 'No LLM router or Gemini API key configured.'};
}
