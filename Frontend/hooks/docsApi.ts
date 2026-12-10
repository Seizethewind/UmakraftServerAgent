import type {
  KnowledgeDocItem,
  UnverifiedDoc,
  UnverifiedDocSummary,
  UnverifiedDocsStats,
} from '../types/docs.ts';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunk = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function parseApiJson<T>(res: Response, fallbackMsg: string): Promise<T> {
  const raw = await res.text();
  let parsed: {ok?: boolean; data?: T; error?: string} | null = null;
  if (raw) {
    try {
      parsed = JSON.parse(raw) as {ok?: boolean; data?: T; error?: string};
    } catch {
      throw new Error(`${fallbackMsg} (HTTP ${res.status})`);
    }
  }
  if (!res.ok || !parsed?.ok) {
    throw new Error(parsed?.error ?? `${fallbackMsg} (HTTP ${res.status})`);
  }
  return parsed.data as T;
}

export interface DocsQueuePayload {
  docs: UnverifiedDoc[];
  stats: UnverifiedDocsStats;
  knowledge: KnowledgeDocItem[];
}

export interface DocsQueueSummaryPayload {
  docs: UnverifiedDocSummary[];
  stats: UnverifiedDocsStats;
}

export async function fetchDocsQueue(): Promise<DocsQueuePayload> {
  const res = await fetch('/api/lilyai/docs/unverified');
  return parseApiJson<DocsQueuePayload>(res, 'Failed to load unverified documents');
}

export async function fetchDocsQueueSummary(): Promise<DocsQueueSummaryPayload> {
  const res = await fetch('/api/lilyai/docs/unverified?view=queue');
  return parseApiJson<DocsQueueSummaryPayload>(res, 'Failed to poll document queue');
}

export async function fetchDocDetail(id: string): Promise<UnverifiedDoc> {
  const res = await fetch(`/api/lilyai/docs/unverified/${encodeURIComponent(id)}`);
  return parseApiJson<UnverifiedDoc>(res, 'Failed to load document details');
}

export async function uploadDocFile(params: {
  file: File;
  title?: string;
  tags?: string[];
}): Promise<UnverifiedDoc> {
  const buffer = await params.file.arrayBuffer();
  const res = await fetch('/api/lilyai/docs/upload', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      filename: params.file.name,
      mimeType: params.file.type || undefined,
      fileBase64: arrayBufferToBase64(buffer),
      title: params.title?.trim() || undefined,
      tags: params.tags ?? [],
    }),
  });
  return parseApiJson<UnverifiedDoc>(res, 'Upload failed');
}

export async function patchUnverifiedDoc(
  id: string,
  patch: {title?: string; rewrittenText?: string; tags?: string[]},
): Promise<UnverifiedDoc> {
  const res = await fetch(`/api/lilyai/docs/unverified/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(patch),
  });
  return parseApiJson<UnverifiedDoc>(res, 'Save failed');
}

export async function triggerDocRewrite(id: string): Promise<UnverifiedDoc> {
  const res = await fetch(
    `/api/lilyai/docs/unverified/${encodeURIComponent(id)}/rewrite`,
    {method: 'POST', headers: {'Content-Type': 'application/json'}, body: '{}'},
  );
  return parseApiJson<UnverifiedDoc>(res, 'Rewrite request failed');
}

export async function verifyAndPublishDoc(
  id: string,
  override?: {title?: string; rewrittenText?: string; tags?: string[]},
): Promise<void> {
  const res = await fetch(
    `/api/lilyai/docs/unverified/${encodeURIComponent(id)}/verify`,
    {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(override ?? {}),
    },
  );
  await parseApiJson<unknown>(res, 'Verify failed');
}

export async function deleteUnverifiedDoc(id: string): Promise<void> {
  const res = await fetch(`/api/lilyai/docs/unverified/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await parseApiJson<unknown>(res, 'Discard failed');
}

export async function patchKnowledgeDoc(
  id: string,
  patch: {title?: string; content?: string; tags?: string[]},
): Promise<KnowledgeDocItem> {
  const res = await fetch(`/api/lilyai/knowledge/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(patch),
  });
  return parseApiJson<KnowledgeDocItem>(res, 'Failed to update published document');
}

export async function deleteKnowledgeDoc(id: string): Promise<void> {
  const res = await fetch(`/api/lilyai/knowledge/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await parseApiJson<unknown>(res, 'Failed to delete published document');
}
