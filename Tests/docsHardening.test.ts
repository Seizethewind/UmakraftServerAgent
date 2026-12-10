import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express, {type NextFunction, type Request, type Response} from 'express';
import {runUnverifiedDocRewrite} from '../LilyAi/Docs/index.ts';
import {
  createLilyAiExpressRouter,
  createLilyAiSystem,
  createUnverifiedDocsStore,
  extractDocumentText,
  rewriteDocumentSectionBySection,
  splitTextIntoChunks,
} from '../LilyAi/index.ts';
import type {ModelProvider, ModelProviderInput} from '../LilyAi/ModelRouter/index.ts';

test('chunker keeps !/? terminators and extractor validates base64, whitespace, and hyphenation', async () => {
  const chunks = splitTextIntoChunks('First sentence! Second sentence? Third sentence.', 18);
  assert.equal(chunks.every((c) => !/^[!?]/.test(c)), true);

  await assert.rejects(() => extractDocumentText({filename: 'blank.txt', textContent: '   \n\t  '}), /no readable text/i);
  await assert.rejects(() => extractDocumentText({filename: 'bad.txt', fileBase64: 'not!valid'}), /Invalid base64/i);
  const extracted = await extractDocumentText({
    filename: 'rules.md',
    textContent: 'Weekly communi-\ncation and score-\nboard updates.',
  });
  assert.equal(extracted.rawText, 'Weekly communication and scoreboard updates.');
});

test('rewriter preserves Markdown fallback lists, sends overrides, deduplicates runs, and surfaces failures', async () => {
  const mdInput = '# Rules\n\n- Rule one\n- Rule two\n\n1. Step A\n2. Step B';
  const fallback = await rewriteDocumentSectionBySection({title: 'Rules', rawText: mdInput});
  assert.equal(fallback.rewrittenText.includes('- Rule one\n- Rule two'), true);

  const sys = createLilyAiSystem();
  const seenInputs: ModelProviderInput[] = [];
  let calls = 0;
  const mockProvider: ModelProvider = {
    id: 'mock-edit',
    kind: 'external',
    modelName: 'mock-md',
    isAvailable: () => true,
    generate: async (input) => {
      calls += 1;
      seenInputs.push(input);
      if (calls === 2) throw new Error('simulated chunk error');
      await new Promise((r) => setTimeout(r, 15));
      return {text: '# Cleaned\n\n- Preserved detail.', providerId: 'mock-edit', modelName: 'mock-md', usage: {promptTokens: 10, completionTokens: 10}};
    },
  };
  sys.modelRouter.registerProvider(mockProvider);
  sys.modelRouter.setActiveProvider('mock-edit');

  const doc = sys.unverifiedDocs.createDoc({
    title: 'Guide',
    originalFilename: 'guide.txt',
    sourceType: 'txt',
    pageCount: null,
    rawText: 'Paragraph alpha.\n\nParagraph beta.',
  });
  await Promise.all([
    runUnverifiedDocRewrite({docId: doc.id, unverifiedDocs: sys.unverifiedDocs, modelRouter: sys.modelRouter}),
    runUnverifiedDocRewrite({docId: doc.id, unverifiedDocs: sys.unverifiedDocs, modelRouter: sys.modelRouter}),
  ]);
  assert.equal(calls, 1);
  assert.equal(Boolean(seenInputs[0]?.systemPromptOverride?.includes('technical knowledge editor')), true);
  assert.equal(seenInputs[0]?.temperature, 0.2);
  assert.equal(seenInputs[0]?.timeoutMs, 45_000);

  const failDoc = sys.unverifiedDocs.createDoc({
    title: 'Fail Guide',
    originalFilename: 'fail.txt',
    sourceType: 'txt',
    pageCount: null,
    rawText: 'Only chunk fails.',
  });
  await runUnverifiedDocRewrite({docId: failDoc.id, unverifiedDocs: sys.unverifiedDocs, modelRouter: sys.modelRouter});
  const afterFail = sys.unverifiedDocs.getDoc(failDoc.id);
  assert.equal(afterFail?.status, 'failed');
  assert.match(afterFail?.errorMessage ?? '', /AI provider failed/i);
});

test('unverified store recovers stale rewriting drafts to failed on boot and hydrate', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lilyai-recover-'));
  try {
    const stale = [{
      id: 'udoc-stale-1',
      title: 'Interrupted',
      originalFilename: 'interrupted.txt',
      sourceType: 'txt' as const,
      pageCount: null,
      rawText: 'Draft text.',
      rewrittenText: '',
      tags: [],
      status: 'rewriting' as const,
      errorMessage: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    }];
    fs.writeFileSync(path.join(tmpDir, 'unverified-docs.json'), JSON.stringify(stale));

    const store = createUnverifiedDocsStore({persistDir: tmpDir});
    assert.equal(store.getDoc('udoc-stale-1')?.status, 'failed');
    const changed = store.hydrate(stale);
    assert.equal(changed.length, 1);
    assert.equal(store.getDoc('udoc-stale-1')?.status, 'failed');
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
});

test('Docs queue summary, 409 rewriting guard, Knowledge PATCH/DELETE, 413 JSON, and 1200-char recall', async () => {
  const sys = createLilyAiSystem();
  const app = express();
  app.use(express.json({limit: '1kb'}));
  app.use('/api/lilyai', createLilyAiExpressRouter(sys));
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const info = err as {type?: string; status?: number};
    res.status(info?.type === 'entity.too.large' ? 413 : (info?.status ?? 400)).json({ok: false, error: 'Too large'});
  });

  const server = await new Promise<ReturnType<typeof app.listen>>((r) => {
    const s = app.listen(0, '127.0.0.1', () => r(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as {port: number}).port}/api/lilyai`;

  try {
    const busy = sys.unverifiedDocs.createDoc({
      title: 'Busy Draft',
      originalFilename: 'busy.txt',
      sourceType: 'txt',
      pageCount: null,
      rawText: 'Secret long content here.',
      status: 'rewriting',
    });
    const queueRes = await (await fetch(`${baseUrl}/docs/unverified?view=queue`)).json() as {data: {docs: Array<Record<string, unknown>>}};
    assert.equal('rawText' in queueRes.data.docs[0]!, false);
    const detailRes = await (await fetch(`${baseUrl}/docs/unverified/${busy.id}`)).json() as {data: {rawText: string}};
    assert.equal(detailRes.data.rawText, 'Secret long content here.');

    const patchBusy = await fetch(`${baseUrl}/docs/unverified/${busy.id}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({title: 'Blocked'}),
    });
    assert.equal(patchBusy.status, 409);
    assert.equal((await fetch(`${baseUrl}/docs/unverified/${busy.id}/verify`, {method: 'POST'})).status, 409);

    const bigUpload = await fetch(`${baseUrl}/docs/upload`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({filename: 'big.txt', textContent: 'x'.repeat(2500)}),
    });
    assert.equal(bigUpload.status, 413);

    const created = sys.knowledge.addDocument({title: 'Long Doc', content: 'Important schedule detail. '.repeat(30), tags: ['ops']});
    const patchKnow = await fetch(`${baseUrl}/knowledge/${created.id}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({title: 'Updated Doc', tags: ['events']}),
    });
    assert.equal(patchKnow.status, 200);
    assert.equal(sys.knowledge.getDocument(created.id)?.title, 'Updated Doc');

    let capturedPrompt = '';
    sys.modelRouter.registerProvider({
      id: 'recall-probe',
      kind: 'external',
      modelName: 'probe',
      isAvailable: () => true,
      generate: async (input) => {
        capturedPrompt = input.conversationPlan?.systemPrompt ?? '';
        return {text: 'Checked.', providerId: 'recall-probe', modelName: 'probe', usage: {promptTokens: 5, completionTokens: 5}};
      },
    });
    sys.modelRouter.setActiveProvider('recall-probe');
    await sys.agent.processMessage({
      id: 'm1',
      channel: 'http',
      senderId: 'u1',
      conversationId: 'c1',
      text: 'Important schedule detail from Updated Doc?',
      timestamp: new Date().toISOString(),
    });
    assert.equal(capturedPrompt.includes('Important schedule detail. '.repeat(25)), true);

    assert.equal((await fetch(`${baseUrl}/knowledge/${created.id}`, {method: 'DELETE'})).status, 200);
    assert.equal(sys.knowledge.listDocuments().length, 0);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
  }
});
