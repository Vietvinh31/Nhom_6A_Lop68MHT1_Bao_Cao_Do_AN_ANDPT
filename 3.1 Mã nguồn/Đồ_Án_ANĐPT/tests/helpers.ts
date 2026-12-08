import 'dotenv/config';
import { authenticator } from 'otplib';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { db } from '../packages/database/client';
import { seal } from '../packages/config/security';
export class Client {
  cookie = '';
  deviceCookie = '';
  csrf = '';
  constructor(public origin = 'http://localhost:3000') {}
  async request(path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch('http://127.0.0.1:4000/api/v1' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        Origin: this.origin,
        ...(this.cookie || this.deviceCookie
          ? { Cookie: [this.cookie, this.deviceCookie].filter(Boolean).join('; ') }
          : {}),
        ...(this.csrf ? { 'X-CSRF-Token': this.csrf } : {}),
        'Content-Type': 'application/json',
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const cookie of res.headers.getSetCookie()) {
      if (/^cn_(admin_)?session=/.test(cookie)) this.cookie = cookie.split(';')[0];
      if (cookie.startsWith('cn_device=')) this.deviceCookie = cookie.split(';')[0];
    }
    let data: any;
    const type = res.headers.get('content-type') || '';
    if (type.includes('json')) data = await res.json();
    else data = Buffer.from(await res.arrayBuffer());
    if (data.csrf) this.csrf = data.csrf;
    return { status: res.status, data, headers: res.headers };
  }
  async ok(path: string, body?: unknown, headers?: Record<string, string>) {
    const r = await this.request(path, body, headers);
    if (r.status >= 400) throw new Error(`${path}: ${r.status}: ${JSON.stringify(r.data)}`);
    return r.data;
  }
}
export async function adminClient() {
  await mkdir('.runtime', { recursive: true });
  const admin = new Client('http://localhost:3001');
  try {
    const cache = JSON.parse(await readFile('.runtime/test-admin.json', 'utf8'));
    admin.cookie = cache.cookie;
    const me = await admin.request('/auth/me');
    if (me.status === 200 && !me.data.mfaRequired && me.data.user.email.startsWith('test-admin-'))
      return admin;
  } catch {}
  // Test authentication must never enroll or reset the owner's demo Authenticator.
  const email = `test-admin-${randomBytes(8).toString('hex')}@example.test`;
  const password = randomBytes(24).toString('base64url');
  const secret = authenticator.generateSecret();
  await db.user.create({
    data: {
      email,
      name: 'Kiểm thử tự động · Admin',
      roleName: 'ADMIN',
      passwordHash: await bcrypt.hash(password, 12),
      totpSecret: seal(secret),
    },
  });
  await admin.ok('/auth/login', { email, password });
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await admin.request('/auth/mfa', {
      code: authenticator.generate(secret),
    });
    if (r.status === 201) break;
    if (attempt === 1) throw new Error('Admin MFA failed');
    await new Promise((r) => setTimeout(r, 31000 - (Date.now() % 30000)));
  }
  await writeFile('.runtime/test-admin.json', JSON.stringify({ cookie: admin.cookie }), {
    mode: 0o600,
  });
  return admin;
}
