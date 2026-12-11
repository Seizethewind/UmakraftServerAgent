import type {ModelRouter} from '../ModelRouter/index.ts';
import {splitTextIntoChunks} from './docChunker.ts';
import {
  buildRewriteContext,
  formatDeterministicSection,
  REWRITE_SYSTEM_PROMPT,
} from './docRewriteHelpers.ts';
import type {RewriteProgress} from './types.ts';
import type {UnverifiedDocsStore} from './unverifiedDocsStore.ts';

export interface RewriteDocumentParams {
  title: string;
  rawText: string;
  modelRouter?: ModelRouter;
  maxChunkChars?: number;
  onProgress?: (progress: RewriteProgress) => void;
}

export interface RewriteDocumentResult {
  rewrittenText: string;
  chunkCount: number;
  usedLlm: boolean;
  llmChunks: number;
  fallbackChunks: number;
}

const activeRewrites = new Map<string, Promise<void>>();

export async function rewriteDocumentSectionBySection(
  params: RewriteDocumentParams,
): Promise<RewriteDocumentResult> {
  const chunks = splitTextIntoChunks(params.rawText, params.maxChunkChars ?? 4500);
  if (chunks.length === 0) {
    return {rewrittenText: '', chunkCount: 0, usedLlm: false, llmChunks: 0, fallbackChunks: 0};
  }

  const total = chunks.length;
  params.onProgress?.({completed: 0, total});

  const router = params.modelRouter;
  const canUseLlm = Boolean(router) && router!.getActiveProviderId() !== 'deterministic';
  const context = buildRewriteContext(params.title);
  const rewrittenParts: string[] = [];
  let llmChunks = 0;
  let fallbackChunks = 0;

  for (let i = 0; i < total; i += 1) {
    const chunk = chunks[i]!;
    const fallback = formatDeterministicSection(params.title, chunk, i);

    if (!canUseLlm || !router) {
      rewrittenParts.push(fallback);
      fallbackChunks += 1;
      params.onProgress?.({completed: i + 1, total});
      continue;
    }

    const prevTail = rewrittenParts.length > 0 ? rewrittenParts[rewrittenParts.length - 1]!.slice(-300) : '';
    const continuity = prevTail
      ? `Previous rewritten section tail for continuity (do not repeat it):\n"""\n${prevTail}\n"""\n\n`
      : '';
    const prompt = [
      `Document Title: ${params.title}`,
      `Section ${i + 1} of ${total}.`,
      continuity + 'Rewrite the raw text below into clean, structured Markdown for humans and AI retrieval.',
      'Raw Section Text:',
      '"""',
      chunk,
      '"""',
    ].join('\n\n');

    try {
      const output = await router.generate({
        context,
        fallbackText: fallback,
        systemPromptOverride: REWRITE_SYSTEM_PROMPT,
        bypassCharacterLock: true,
        temperature: 0.2,
        timeoutMs: 45_000,
        messagesOverride: [{role: 'user', content: prompt}],
      });
      const text = output.text.trim();
      if (text && output.providerId !== 'deterministic') {
        rewrittenParts.push(text);
        llmChunks += 1;
      } else {
        rewrittenParts.push(fallback);
        fallbackChunks += 1;
      }
    } catch {
      rewrittenParts.push(fallback);
      fallbackChunks += 1;
    }
    params.onProgress?.({completed: i + 1, total});
  }

  return {
    rewrittenText: rewrittenParts.join('\n\n').trim(),
    chunkCount: total,
    usedLlm: llmChunks > 0,
    llmChunks,
    fallbackChunks,
  };
}

export function runUnverifiedDocRewrite(params: {
  docId: string;
  unverifiedDocs: UnverifiedDocsStore;
  modelRouter?: ModelRouter;
}): Promise<void> {
  const existingJob = activeRewrites.get(params.docId);
  if (existingJob) return existingJob;

  const job = (async () => {
    const {docId, unverifiedDocs, modelRouter} = params;
    const doc = unverifiedDocs.getDoc(docId);
    if (!doc) return;

    const llmAttempted = Boolean(modelRouter) && modelRouter!.getActiveProviderId() !== 'deterministic';
    unverifiedDocs.setProgress(docId, {completed: 0, total: 1});
    unverifiedDocs.updateDoc(docId, {status: 'rewriting', errorMessage: null});

    try {
      const result = await rewriteDocumentSectionBySection({
        title: doc.title,
        rawText: doc.rawText,
        modelRouter,
        onProgress: (progress) => unverifiedDocs.setProgress(docId, progress),
      });
      if (!unverifiedDocs.getDoc(docId)) return;
      unverifiedDocs.setProgress(docId, null);

      if (llmAttempted && result.fallbackChunks > 0) {
        const allFailed = result.llmChunks === 0;
        unverifiedDocs.updateDoc(docId, {
          rewrittenText: result.rewrittenText,
          status: allFailed ? 'failed' : 'ready',
          errorMessage: allFailed
            ? 'AI provider failed or timed out on all sections; showing deterministic cleanup. Click Re-run AI Rewrite to retry.'
            : `${result.fallbackChunks} of ${result.chunkCount} sections fell back to local formatting after an AI error.`,
        });
        return;
      }

      unverifiedDocs.updateDoc(docId, {
        rewrittenText: result.rewrittenText,
        status: 'ready',
        errorMessage: null,
      });
    } catch (error) {
      unverifiedDocs.setProgress(docId, null);
      unverifiedDocs.updateDoc(docId, {
        status: 'failed',
        errorMessage: error instanceof Error ? error.message : 'Document rewrite failed.',
      });
    } finally {
      activeRewrites.delete(docId);
    }
  })();

  activeRewrites.set(params.docId, job);
  return job;
}
