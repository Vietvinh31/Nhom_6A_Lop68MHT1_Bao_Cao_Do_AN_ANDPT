import { createHmac } from 'node:crypto';
import { db } from '../../../packages/database/client';
import type { AuthRequest } from './context';

export function networkHash(req: AuthRequest) {
  // Do not trust forwarded headers without an explicitly configured trusted proxy.
  return createHmac('sha256', process.env.MEDIA_SIGNING_KEY!)
    .update(req.ip || 'unknown')
    .digest('hex');
}
export async function securityEvent(
  kind: string,
  severity: string,
  detail: string,
  req?: AuthRequest,
  userId?: string,
) {
  await db.securityEvent.create({
    data: {
      kind,
      severity,
      detail,
      userId: userId || req?.account?.id,
      ipHash: req ? networkHash(req) : null,
    },
  });
}
export async function loginFailure(req: AuthRequest) {
  await securityEvent(
    'LOGIN_FAILED',
    'LOW',
    'Thông tin đăng nhập bị từ chối; không lưu mật khẩu/email đã nhập.',
    req,
  );
  const since = new Date(Date.now() - 10 * 60000);
  const count = await db.securityEvent.count({
    where: { kind: 'LOGIN_FAILED', ipHash: networkHash(req), createdAt: { gt: since } },
  });
  if (count === 5)
    await securityEvent(
      'LOGIN_BURST',
      'MEDIUM',
      'Ít nhất 5 lần đăng nhập thất bại trong 10 phút từ cùng dấu mạng. Đây là tín hiệu, không kết luận xâm nhập.',
      req,
    );
}
export function redactEvidence(text: string) {
  return text
    .replace(/(?:Bearer\s+)[\w.+/=-]+/gi, 'Bearer [REDACTED]')
    .replace(
      /\b(?:cn_session|cn_admin_session|cn_device|password|passwordHash|token|tokenHash|mediaToken|labCsrf|totpSecret|totpPendingSecret|x-drm-lab|x-media-token|x-csrf-token|secret|encryptedKey|master_key|csrf|authorization|cookie|key|k)\b["']?\s*[:=]\s*["']?[^\s,"';}]+/gi,
      '[REDACTED]',
    )
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL]')
    .replace(/\b[0-9a-f]{32,}\b/gi, '[HEX]')
    .replace(/COMNGON-[A-Za-z0-9_-]+/g, '[ACTIVATION]')
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[IP]');
}
