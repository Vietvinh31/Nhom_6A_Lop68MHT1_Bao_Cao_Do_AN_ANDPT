import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFile, unlink } from 'node:fs/promises';
import { db } from '../../packages/database/client';
import { hash, opaque } from '../../packages/config/security';
import { Client } from '../helpers';

test('local password reset hides tokens, is single-use and revokes old sessions', async () => {
  test.skip(!!process.env.SMTP_HOST, 'This test checks the local mail sandbox, not external SMTP.');
  const client = new Client();
  const email = `reset-${randomUUID()}@example.test`;
  const oldPassword = 'Before-reset-' + randomUUID();
  const password = 'After-reset-' + randomUUID();
  const { user } = await client.ok('/auth/register', {
    email,
    password: oldPassword,
    name: 'Kiểm thử đặt lại mật khẩu',
  });
  const mail = `.runtime/mail/${user.id}.txt`;
  try {
    await client.ok('/auth/login', { email, password: oldPassword });
    const anonymous = new Client();
    const known = await anonymous.ok('/auth/forgot', { email });
    const unknown = await anonymous.ok('/auth/forgot', {
      email: `missing-${randomUUID()}@example.test`,
    });
    expect(known).toEqual(unknown);
    const token = new URL(await readFile(mail, 'utf8')).searchParams.get('token')!;
    expect(JSON.stringify(known)).not.toContain(token);
    expect(await db.passwordReset.findUnique({ where: { tokenHash: hash(token) } })).not.toBeNull();
    expect((await anonymous.request('/auth/reset', { token, password: 'short' })).status).toBe(400);
    const expired = opaque();
    await db.passwordReset.create({
      data: { userId: user.id, tokenHash: hash(expired), expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await anonymous.request('/auth/reset', { token: expired, password })).status).toBe(400);
    const results = await Promise.all([
      anonymous.request('/auth/reset', { token, password }),
      anonymous.request('/auth/reset', { token, password }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 400]);
    expect((await client.request('/auth/me')).status).toBe(401);
    expect((await anonymous.request('/auth/login', { email, password: oldPassword })).status).toBe(
      401,
    );
    expect((await anonymous.request('/auth/login', { email, password })).status).toBe(201);
    expect((await anonymous.request('/auth/reset', { token, password })).status).toBe(400);
  } finally {
    await db.userSession.deleteMany({ where: { userId: user.id } });
    await db.userDevice.deleteMany({ where: { userId: user.id } });
    await db.user.delete({ where: { id: user.id } });
    await unlink(mail).catch(() => {});
  }
});
