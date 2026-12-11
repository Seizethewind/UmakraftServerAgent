import {MAX_IMAGE_BYTES} from '../types/agentProfile.ts';

export interface PreparedImageUpload {
  dataBase64: string;
  mimeType: string;
  fileName: string;
  byteSize: number;
}

const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to decode image file.'));
    img.src = src;
  });
}

async function compressStaticToWebp(file: File): Promise<Blob | null> {
  const dataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(dataUrl);
  const maxEdge = 1024;
  const scale = Math.min(1, maxEdge / Math.max(img.width, img.height, 1));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/webp', 0.86);
  });
}

export async function prepareImageUpload(file: File): Promise<PreparedImageUpload> {
  const mime = file.type.toLowerCase();
  if (mime === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')) {
    throw new Error('SVG files are not supported. Upload PNG, JPEG, WebP, or GIF.');
  }
  if (!ALLOWED_TYPES.has(mime)) {
    throw new Error('Unsupported format. Upload PNG, JPEG, WebP, or animated GIF.');
  }

  let targetBlob: Blob = file;
  let targetMime = mime;

  // Preserve GIF and WebP animations untouched; auto-compress large static PNG/JPEG > 1.4 MB
  if ((mime === 'image/png' || mime === 'image/jpeg') && file.size > 1.4 * 1024 * 1024) {
    const compressed = await compressStaticToWebp(file);
    if (compressed && compressed.size < file.size) {
      targetBlob = compressed;
      targetMime = 'image/webp';
    }
  }

  if (targetBlob.size > MAX_IMAGE_BYTES) {
    throw new Error(
      `File is ${(targetBlob.size / (1024 * 1024)).toFixed(2)} MB, which exceeds the 2 MB limit.`,
    );
  }

  const dataUrl = await readFileAsDataUrl(targetBlob);
  const commaIdx = dataUrl.indexOf(',');
  const dataBase64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return {
    dataBase64,
    mimeType: targetMime,
    fileName: file.name,
    byteSize: targetBlob.size,
  };
}
