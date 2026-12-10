import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import {
  createLilyAiExpressRouter,
  createLilyAiSystem,
  extractDocumentText,
  rewriteDocumentSectionBySection,
  splitTextIntoChunks,
} from '../LilyAi/index.ts';
import type {ModelProvider} from '../LilyAi/ModelRouter/index.ts';

function buildMinimalPdfBuffer(text: string): Buffer {
  const safe = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const stream = `BT /F1 12 Tf 72 720 Td (${safe}) Tj ET`;
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

test('extractDocumentText parses PDF bytes in memory and rejects invalid inputs', async () => {
  const pdfBytes = buildMinimalPdfBuffer('Umakraft Club Rule 1: Maintain 500k fans weekly.');
  const extracted = await extractDocumentText({
    filename: 'club_rules-v2.pdf',
    mimeType: 'application/pdf',
    fileBase64: pdfBytes.toString('base64'),
  });
  assert.equal(extracted.sourceType, 'pdf');
  assert.equal(extracted.pageCount, 1);
  assert.equal(extracted.title, 'club rules v2');
  assert.match(extracted.rawText, /Maintain 500k fans weekly/);

  await assert.rejects(
    () => extractDocumentText({filename: 'image.png', fileBase64: 'AAAA'}),
    /Unsupported file type/,
  );
});

test('rewriteDocumentSectionBySection chunks long text and rewrites via active provider', async () => {
  const rawText = [
    'Section Alpha defines weekly fan quotas of 500,000 per trainer.',
    'Section Beta specifies Team Trials scoring tips and stamina thresholds.',
    'Section Gamma outlines Discord /link registration for new members.',
  ].join('\n\n');

  const chunks = splitTextIntoChunks(rawText, 90);
  assert.equal(chunks.length >= 2, true);

  const sys = createLilyAiSystem();
  const mockProvider: ModelProvider = {
    id: 'mock-rewriter',
    kind: 'external',
    modelName: 'mock-clean-md',
    isAvailable: () => true,
    generate: async ({messagesOverride}) => {
      const userPrompt = messagesOverride?.[0]?.content ?? '';
      return {
        text: `## Rewritten\n\n${userPrompt.split('Raw Section Text:')[1]?.trim() ?? userPrompt}`,
        providerId: 'mock-rewriter',
        modelName: 'mock-clean-md',
        usage: {promptTokens: 20, completionTokens: 20},
      };
    },
  };
  sys.modelRouter.registerProvider(mockProvider);
  sys.modelRouter.setActiveProvider('mock-rewriter');

  const seenProgress: Array<{completed: number; total: number}> = [];
  const res = await rewriteDocumentSectionBySection({
    title: 'Club Guide',
    rawText,
    modelRouter: sys.modelRouter,
    maxChunkChars: 90,
    onProgress: (p) => seenProgress.push(p),
  });
  assert.equal(res.usedLlm, true);
  assert.equal(res.chunkCount, chunks.length);
  assert.equal(seenProgress[0]?.completed, 0);
  assert.equal(seenProgress[seenProgress.length - 1]?.completed, chunks.length);
  assert.match(res.rewrittenText, /500,000/);
  assert.match(res.rewrittenText, /Discord \/link/);
});

test('Docs HTTP pipeline extracts PDF without storing PDF binary, edits, verifies into Knowledge, and discards', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lilyai-docs-'));
  const sys = createLilyAiSystem({persistDir: tmpDir});
  const app = express();
  app.use(express.json({limit: '5mb'}));
  app.use('/api/lilyai', createLilyAiExpressRouter(sys));

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as {port: number}).port;
  const baseUrl = `http://127.0.0.1:${port}/api/lilyai`;

  try {
    const pdfBase64 = buildMinimalPdfBuffer('Official Uma Cup Schedule: Finals start Sunday 18:00 UTC.').toString('base64');
    const uploadRes = await fetch(`${baseUrl}/docs/upload`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        filename: 'uma-cup.pdf',
        fileBase64: pdfBase64,
        tags: ['events', 'cup'],
        syncRewrite: true,
      }),
    });
    assert.equal(uploadRes.status, 201);
    const uploaded = (await uploadRes.json()) as {
      ok: boolean;
      data: {id: string; status: string; rawText: string; rewrittenText: string};
    };
    assert.equal(uploaded.ok, true);
    assert.equal(uploaded.data.status, 'ready');
    assert.match(uploaded.data.rawText, /Finals start Sunday 18:00 UTC/);
    assert.match(uploaded.data.rewrittenText, /Finals start Sunday 18:00 UTC/);

    const filesInDir = fs.readdirSync(tmpDir);
    assert.equal(filesInDir.some((f) => f.endsWith('.pdf')), false);
    assert.equal(sys.knowledge.listDocuments().length, 0);

    const patchRes = await fetch(`${baseUrl}/docs/unverified/${uploaded.data.id}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        title: 'Uma Cup Official Schedule',
        rewrittenText: '# Uma Cup Official Schedule\n\n- Finals start Sunday 18:00 UTC.',
      }),
    });
    assert.equal(patchRes.status, 200);

    const verifyRes = await fetch(`${baseUrl}/docs/unverified/${uploaded.data.id}/verify`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: '{}',
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(sys.unverifiedDocs.listDocs().length, 0);
    assert.equal(sys.knowledge.listDocuments().length, 1);
    assert.equal(sys.knowledge.listDocuments()[0]?.title, 'Uma Cup Official Schedule');

    const txtUpload = await fetch(`${baseUrl}/docs/upload`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        filename: 'temp-notes.txt',
        textContent: 'Draft note to discard.',
        autoRewrite: false,
      }),
    });
    const txtJson = (await txtUpload.json()) as {data: {id: string}};
    const delRes = await fetch(`${baseUrl}/docs/unverified/${txtJson.data.id}`, {
      method: 'DELETE',
    });
    assert.equal(delRes.status, 200);
    assert.equal(sys.unverifiedDocs.listDocs().length, 0);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
});
