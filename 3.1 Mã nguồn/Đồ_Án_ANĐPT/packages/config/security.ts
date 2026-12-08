import 'dotenv/config';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
export const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
export const opaque = (bytes = 32) => randomBytes(bytes).toString('base64url');
function master() {
  const value = process.env.MASTER_KEY ?? '';
  if (!/^[a-f0-9]{64}$/i.test(value)) throw new Error('MASTER_KEY must be 32 random bytes in hex');
  return Buffer.from(value, 'hex');
}
export function seal(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', master(), iv);
  return Buffer.concat([
    iv,
    cipher.update(value, 'utf8'),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString('base64url');
}
export function unseal(value: string) {
  const data = Buffer.from(value, 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', master(), data.subarray(0, 12));
  decipher.setAuthTag(data.subarray(-16));
  return Buffer.concat([decipher.update(data.subarray(12, -16)), decipher.final()]).toString(
    'utf8',
  );
}
function signingKey() {
  const key = process.env.MEDIA_SIGNING_KEY ?? '';
  if (key.length < 64) throw new Error('MEDIA_SIGNING_KEY missing');
  return key;
}
export function signMedia(session: string, expiry: number) {
  const payload = Buffer.from(JSON.stringify({ session, expiry })).toString('base64url');
  return payload + '.' + createHmac('sha256', signingKey()).update(payload).digest('base64url');
}
export function verifyMedia(token: string, session: string) {
  try {
    if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(token)) return false;
    const [payload, sig] = token.split('.');
    const expected = createHmac('sha256', signingKey()).update(payload).digest();
    const provided = Buffer.from(sig, 'base64url');
    if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) return false;
    const body = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return body.session === session && Number.isFinite(body.expiry) && body.expiry > Date.now();
  } catch {
    return false;
  }
}
export function entitlementActive(
  e: { startsAt: Date; expiresAt: Date | null; revokedAt: Date | null } | null,
  now = new Date(),
) {
  return !!e && !e.revokedAt && e.startsAt <= now && (e.expiresAt === null || e.expiresAt > now);
}
export function accessState(e: Parameters<typeof entitlementActive>[0], request?: string) {
  if (entitlementActive(e)) return 'ACTIVE';
  if (request === 'PENDING') return 'PENDING';
  if (e?.revokedAt) return 'REVOKED';
  if (e?.expiresAt && e.expiresAt <= new Date()) return 'EXPIRED';
  if (request === 'REJECTED') return 'REJECTED';
  return 'LOCKED';
}
