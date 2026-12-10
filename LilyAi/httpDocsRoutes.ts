import type {Router} from 'express';
import {syncKnowledgeUpsertNow, type PersistenceTracker} from './Database/index.ts';
import {
  extractDocumentText,
  runUnverifiedDocRewrite,
  type UnverifiedDocsStore,
} from './Docs/index.ts';
import {getBodyObject} from './httpStateRoutes.ts';
import type {KnowledgeStore} from './Knowledge/index.ts';
import type {ModelRouter} from './ModelRouter/index.ts';

export interface LilyAiDocsRouteDeps {
  unverifiedDocs?: UnverifiedDocsStore;
  knowledge: KnowledgeStore;
  modelRouter?: ModelRouter;
  persistence?: PersistenceTracker;
}

export function mountLilyAiDocsRoutes(
  http: Router,
  deps: LilyAiDocsRouteDeps,
): void {
  const {unverifiedDocs, knowledge, modelRouter, persistence} = deps;
  if (!unverifiedDocs) return;

  http.get('/docs/unverified', (req, res) => {
    if (req.query.view === 'queue') {
      const docs = unverifiedDocs.listDocs().map(({rawText: _r, rewrittenText: _w, ...meta}) => meta);
      res.json({ok: true, data: {docs, stats: unverifiedDocs.getStats()}});
      return;
    }
    res.json({
      ok: true,
      data: {
        docs: unverifiedDocs.listDocs(),
        stats: unverifiedDocs.getStats(),
        knowledge: knowledge.listDocuments(),
      },
    });
  });

  http.get('/docs/unverified/:id', (req, res) => {
    const doc = unverifiedDocs.getDoc(req.params.id);
    if (!doc) {
      res.status(404).json({ok: false, error: 'Unverified document not found.'});
      return;
    }
    res.json({ok: true, data: doc});
  });

  http.post('/docs/upload', async (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    const filename = typeof body.filename === 'string' ? body.filename : '';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType : undefined;
    const fileBase64 = typeof body.fileBase64 === 'string' ? body.fileBase64 : undefined;
    const textContent = typeof body.textContent === 'string' ? body.textContent : undefined;
    const tags = Array.isArray(body.tags)
      ? body.tags.filter((t): t is string => typeof t === 'string')
      : [];
    try {
      const extracted = await extractDocumentText({filename, mimeType, fileBase64, textContent});
      const customTitle = typeof body.title === 'string' && body.title.trim() ? body.title.trim() : extracted.title;
      const autoRewrite = body.autoRewrite !== false;
      const draft = unverifiedDocs.createDoc({
        title: customTitle,
        originalFilename: extracted.originalFilename,
        sourceType: extracted.sourceType,
        pageCount: extracted.pageCount,
        rawText: extracted.rawText,
        tags,
        status: autoRewrite ? 'rewriting' : 'pending',
      });
      if (autoRewrite) {
        const job = runUnverifiedDocRewrite({docId: draft.id, unverifiedDocs, modelRouter});
        if (body.syncRewrite === true) await job;
        else void job;
      }
      res.status(201).json({ok: true, data: unverifiedDocs.getDoc(draft.id) ?? draft});
    } catch (error) {
      res.status(400).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Unable to extract document text.',
      });
    }
  });

  http.patch('/docs/unverified/:id', (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    const existing = unverifiedDocs.getDoc(req.params.id);
    if (!existing) {
      res.status(404).json({ok: false, error: 'Unverified document not found.'});
      return;
    }
    if (existing.status === 'rewriting') {
      res.status(409).json({ok: false, error: 'Cannot edit a draft while AI rewrite is in progress.'});
      return;
    }
    const rewrittenText = typeof body.rewrittenText === 'string' ? body.rewrittenText : undefined;
    const title = typeof body.title === 'string' ? body.title : undefined;
    const tags = Array.isArray(body.tags)
      ? body.tags.filter((t): t is string => typeof t === 'string')
      : undefined;
    const updated = unverifiedDocs.updateDoc(existing.id, {
      title,
      rewrittenText,
      tags,
      status: rewrittenText !== undefined && rewrittenText.trim() ? 'ready' : undefined,
      errorMessage: rewrittenText !== undefined && rewrittenText.trim() ? null : undefined,
    });
    res.json({ok: true, data: updated});
  });

  http.post('/docs/unverified/:id/rewrite', async (req, res) => {
    const existing = unverifiedDocs.getDoc(req.params.id);
    if (!existing) {
      res.status(404).json({ok: false, error: 'Unverified document not found.'});
      return;
    }
    const syncRewrite = Boolean(req.body && typeof req.body === 'object' && req.body.syncRewrite === true);
    const job = runUnverifiedDocRewrite({docId: existing.id, unverifiedDocs, modelRouter});
    if (syncRewrite) await job;
    else void job;
    res.json({ok: true, data: unverifiedDocs.getDoc(existing.id) ?? existing});
  });

  http.post('/docs/unverified/:id/verify', async (req, res) => {
    const existing = unverifiedDocs.getDoc(req.params.id);
    if (!existing) {
      res.status(404).json({ok: false, error: 'Unverified document not found.'});
      return;
    }
    if (existing.status === 'rewriting') {
      res.status(409).json({ok: false, error: 'Wait for the active AI rewrite to finish before verifying.'});
      return;
    }
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
      ? (req.body as Record<string, unknown>)
      : {};
    const finalTitle = typeof body.title === 'string' && body.title.trim() ? body.title.trim() : existing.title;
    const overrideContent = typeof body.rewrittenText === 'string'
      ? body.rewrittenText
      : typeof body.content === 'string'
        ? body.content
        : undefined;
    const finalContent = (overrideContent ?? existing.rewrittenText).trim() || existing.rawText.trim();
    const finalTags = Array.isArray(body.tags)
      ? body.tags.filter((t): t is string => typeof t === 'string')
      : existing.tags;

    const useSyncNeon = Boolean(persistence?.bundle);
    const verifiedDoc = knowledge.addDocument(
      {title: finalTitle, content: finalContent, tags: finalTags, source: existing.originalFilename},
      {skipHook: useSyncNeon},
    );
    if (useSyncNeon) {
      try {
        await syncKnowledgeUpsertNow(persistence, verifiedDoc);
      } catch (error) {
        knowledge.removeDocument(verifiedDoc.id, {skipHook: true});
        res.status(502).json({
          ok: false,
          error: error instanceof Error ? error.message : 'Failed to save verified document to Neon.',
        });
        return;
      }
    }
    unverifiedDocs.removeDoc(existing.id);
    res.json({ok: true, data: {verifiedDoc, removedDraftId: existing.id}});
  });

  http.delete('/docs/unverified/:id', (req, res) => {
    const removed = unverifiedDocs.removeDoc(req.params.id);
    res
      .status(removed ? 200 : 404)
      .json({ok: removed, data: {removed}, ...(removed ? {} : {error: 'Draft not found.'})});
  });
}
