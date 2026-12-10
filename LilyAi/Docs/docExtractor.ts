import path from 'node:path';
import {extractText, getDocumentProxy} from 'unpdf';
import type {DocSourceType} from './types.ts';

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

export interface ExtractDocInput {
  filename: string;
  mimeType?: string;
  fileBase64?: string;
  textContent?: string;
}

export interface ExtractedDocument {
  title: string;
  originalFilename: string;
  sourceType: DocSourceType;
  pageCount: number | null;
  rawText: string;
}

export function resolveDocSourceType(
  filename: string,
  mimeType?: string,
): DocSourceType {
  const ext = path.extname(filename.trim()).toLowerCase();
  if (ext === '.pdf') return 'pdf';
  if (ext === '.md' || ext === '.markdown') return 'md';
  if (ext === '.txt') return 'txt';

  const mime = (mimeType ?? '').toLowerCase();
  if (mime === 'application/pdf') return 'pdf';
  if (mime === 'text/markdown') return 'md';
  if (mime === 'text/plain') return 'txt';

  throw new Error(
    `Unsupported file type for "${filename}". Allowed formats: .pdf, .txt, .md.`,
  );
}

export function deriveTitleFromFilename(filename: string): string {
  const base = path.basename(filename.trim());
  const stem = base.replace(/\.[^.]+$/, '');
  const cleaned = stem.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned || 'Untitled Document';
}

export function normalizeExtractedText(input: string): string {
  return input
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/([A-Za-z]{2,})-\n([A-Za-z]{2,})/g, '$1$2')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function decodeBase64Buffer(fileBase64: string): Buffer {
  const stripped = fileBase64.includes(',')
    ? fileBase64.slice(fileBase64.indexOf(',') + 1)
    : fileBase64;
  const compact = stripped.replace(/\s+/g, '');
  if (!compact) {
    throw new Error('Uploaded file payload is empty.');
  }
  if (compact.length % 4 !== 0 || !BASE64_PATTERN.test(compact)) {
    throw new Error('Uploaded file contains invalid base64 encoding.');
  }
  const buffer = Buffer.from(compact, 'base64');
  if (buffer.byteLength === 0) {
    throw new Error('Uploaded file could not be decoded from base64.');
  }
  if (buffer.byteLength > MAX_UPLOAD_BYTES) {
    throw new Error('File exceeds the 15 MB upload limit.');
  }
  return buffer;
}

export async function extractDocumentText(
  input: ExtractDocInput,
): Promise<ExtractedDocument> {
  const filename = input.filename?.trim() || '';
  if (!filename) {
    throw new Error('Field "filename" is required.');
  }

  const sourceType = resolveDocSourceType(filename, input.mimeType);
  const title = deriveTitleFromFilename(filename);

  if (sourceType === 'pdf') {
    if (!input.fileBase64?.trim()) {
      throw new Error('PDF uploads require "fileBase64" content.');
    }
    const pdfBuffer = decodeBase64Buffer(input.fileBase64);
    const pdf = await getDocumentProxy(new Uint8Array(pdfBuffer));
    try {
      const result = await extractText(pdf, {mergePages: true});
      const rawText = normalizeExtractedText(
        Array.isArray(result.text) ? result.text.join('\n\n') : result.text,
      );
      if (!rawText) {
        throw new Error(
          'No extractable text found in PDF (it may contain only scanned images).',
        );
      }
      return {
        title,
        originalFilename: path.basename(filename),
        sourceType,
        pageCount: result.totalPages ?? null,
        rawText,
      };
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.includes('No extractable text found')
      ) {
        throw error;
      }
      throw new Error(
        error instanceof Error
          ? `Failed to extract PDF text: ${error.message}`
          : 'Failed to extract PDF text.',
      );
    } finally {
      await pdf.loadingTask.destroy();
    }
  }

  let rawUtf8 = '';
  if (typeof input.textContent === 'string') {
    if (Buffer.byteLength(input.textContent, 'utf8') > MAX_UPLOAD_BYTES) {
      throw new Error('Text document exceeds the 15 MB upload limit.');
    }
    rawUtf8 = input.textContent;
  } else if (input.fileBase64?.trim()) {
    rawUtf8 = decodeBase64Buffer(input.fileBase64).toString('utf8');
  } else {
    throw new Error('Text/Markdown upload requires "textContent" or "fileBase64".');
  }

  const rawText = normalizeExtractedText(rawUtf8);
  if (!rawText) {
    throw new Error('Uploaded document contains no readable text.');
  }

  return {
    title,
    originalFilename: path.basename(filename),
    sourceType,
    pageCount: null,
    rawText,
  };
}
