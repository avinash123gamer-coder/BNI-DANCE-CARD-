import crypto from 'node:crypto';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function verifyHmacSha256(payload: string | Buffer, signature: string, secret: string): boolean {
  if (!signature || !secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export function detectImageMime(buffer: Buffer): 'image/png' | 'image/jpeg' | null {
  if (buffer.length < 8) return null;
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG signature: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  return null;
}

export function sanitizeExternalUrl(url?: string | null): string | undefined {
  if (!url || !url.trim()) return undefined;
  const trimmed = url.trim();
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function generateReferenceCode(prefix: string): string {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${y}${m}${d}-${rand}`;
}

// Ephemeral in-memory fallback avoids hardcoding secrets while keeping draft image links valid per process
const RUNTIME_ASSET_SECRET = process.env['ASSET_SIGNING_SECRET'] || crypto.randomBytes(32).toString('hex');
const ASSET_SIG_TTL_SECONDS = 60 * 60 * 6; // 6 hours

export function signAssetUrl(assetId: string, ownerUserId: string): string {
  const exp = Math.floor(Date.now() / 1000) + ASSET_SIG_TTL_SECONDS;
  const sig = crypto
    .createHmac('sha256', RUNTIME_ASSET_SECRET)
    .update(`${assetId}:${ownerUserId}:${exp}`)
    .digest('hex');
  return `/api/assets/${assetId}?exp=${exp}&sig=${sig}`;
}

export function verifyAssetSignature(
  assetId: string,
  ownerUserId: string,
  expRaw: unknown,
  sigRaw: unknown,
): boolean {
  const exp = Number(expRaw);
  const sig = typeof sigRaw === 'string' ? sigRaw : '';
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000) || !sig) {
    return false;
  }
  return verifyHmacSha256(`${assetId}:${ownerUserId}:${exp}`, sig, RUNTIME_ASSET_SECRET);
}
