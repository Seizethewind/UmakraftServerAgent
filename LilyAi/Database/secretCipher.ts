import crypto from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
let ephemeralKey: Buffer | null = null;

function resolveEncryptionKey(): {key: Buffer; configured: boolean} {
  const raw = process.env.LILYAI_CRYPTO_KEY?.trim();
  if (raw) {
    return {
      key: crypto.createHash('sha256').update(raw, 'utf8').digest(),
      configured: true,
    };
  }
  if (!ephemeralKey) {
    ephemeralKey = crypto.randomBytes(32);
  }
  return {key: ephemeralKey, configured: false};
}

export function isCryptoKeyConfigured(): boolean {
  return Boolean(process.env.LILYAI_CRYPTO_KEY?.trim());
}

export function encryptJsonPayload(payload: unknown): string {
  const {key} = resolveEncryptionKey();
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const plaintext = JSON.stringify(payload);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptJsonPayload<T>(encoded: string): T | null {
  try {
    const parts = encoded.split(':');
    if (parts.length !== 4 || parts[0] !== 'v1') {
      return null;
    }
    const {key} = resolveEncryptionKey();
    const iv = Buffer.from(parts[1], 'base64');
    const tag = Buffer.from(parts[2], 'base64');
    const ciphertext = Buffer.from(parts[3], 'base64');
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    return JSON.parse(decrypted.toString('utf8')) as T;
  } catch {
    return null;
  }
}
