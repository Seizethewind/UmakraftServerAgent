import {MAX_IMAGE_BYTES, type AllowedImageMime, type ValidatedImagePayload} from './types.ts';

export class InvalidImageError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'InvalidImageError';
    this.statusCode = statusCode;
  }
}

export function detectImageMimeFromMagicBytes(buf: Buffer): AllowedImageMime | null {
  if (buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // GIF87a / GIF89a: 47 49 46 38 (37|39) 61
  if (
    buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 &&
    buf[3] === 0x38 && (buf[4] === 0x37 || buf[4] === 0x39) && buf[5] === 0x61
  ) {
    return 'image/gif';
  }
  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

export function stripDataUrlPrefix(raw: string): {declaredMime: string | null; base64: string} {
  const trimmed = raw.trim();
  const match = /^data:([^;]+);base64,(.+)$/is.exec(trimmed);
  if (match) {
    return {
      declaredMime: match[1].trim().toLowerCase(),
      base64: match[2].replace(/\s+/g, ''),
    };
  }
  return {declaredMime: null, base64: trimmed.replace(/\s+/g, '')};
}

export function parseAndValidateImageUpload(input: {
  dataBase64?: unknown;
  dataUrl?: unknown;
  mimeType?: unknown;
}): ValidatedImagePayload {
  const rawString =
    typeof input.dataUrl === 'string' && input.dataUrl.trim()
      ? input.dataUrl
      : typeof input.dataBase64 === 'string'
        ? input.dataBase64
        : '';
  if (!rawString.trim()) {
    throw new InvalidImageError('Missing image payload (dataBase64 or dataUrl).');
  }

  const {declaredMime, base64} = stripDataUrlPrefix(rawString);
  const hintMime =
    typeof input.mimeType === 'string' && input.mimeType.trim()
      ? input.mimeType.trim().toLowerCase()
      : declaredMime;

  if (hintMime && hintMime.includes('svg')) {
    throw new InvalidImageError('SVG images are not allowed for security reasons. Use PNG, JPEG, WebP, or GIF.', 415);
  }

  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    throw new InvalidImageError('Invalid base64 image encoding.');
  }

  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length === 0) {
    throw new InvalidImageError('Uploaded image is empty.');
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new InvalidImageError(
      `Image exceeds the 2 MB limit (${(buffer.length / (1024 * 1024)).toFixed(2)} MB uploaded).`,
      413,
    );
  }

  const detectedMime = detectImageMimeFromMagicBytes(buffer);
  if (!detectedMime) {
    throw new InvalidImageError(
      'Unsupported image file. Only valid PNG, JPEG, WebP, or animated GIF images are allowed.',
      415,
    );
  }

  return {
    mimeType: detectedMime,
    dataBase64: buffer.toString('base64'),
    byteSize: buffer.length,
  };
}
