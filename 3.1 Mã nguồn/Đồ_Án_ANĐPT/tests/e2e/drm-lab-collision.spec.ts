import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { db } from '../../packages/database/client';
import { Client } from '../helpers';

test('DRM lab never adopts an existing user or permits ordinary password login', async () => {
  const password = 'Controlled-lab-fixture-' + randomUUID();
  const passwordHash = await bcrypt.hash(password, 12);
  const owner = await db.user.create({
    data: {
      email: `lab-owner-${randomUUID()}@example.test`,
      name: 'Kiểm thử cách ly lab',
      roleName: 'ADMIN',
      passwordHash,
    },
  });
  const existing = await db.user.create({
    data: {
      email: `drm-lab-${owner.id}@example.test`,
      name: 'Tài khoản trùng địa chỉ kiểm thử',
      passwordHash,
    },
  });
  try {
    const episode = await db.episode.findFirstOrThrow({
      where: {
        published: true,
        movie: { published: true, deletedAt: null },
        asset: { status: 'READY', drmEnabled: true },
      },
    });
    const admin = new Client('http://localhost:3001');
    await admin.ok('/auth/login', { email: owner.email, password });
    const response = await admin.request('/admin/drm/lab', { episodeId: episode.id });
    expect(response.status).toBe(400);
    expect(response.data.message).toContain('trùng tài khoản');
    expect(await db.entitlement.count({ where: { userId: existing.id } })).toBe(0);
    expect(await db.userSession.count({ where: { userId: existing.id } })).toBe(0);
    const ordinary = new Client();
    expect(
      (await ordinary.request('/auth/login', { email: existing.email, password })).status,
    ).toBe(401);
  } finally {
    // Only fixture users created by this test; no movies or owner data are touched.
    await db.user.delete({ where: { id: existing.id } });
    await db.userSession.deleteMany({ where: { userId: owner.id } });
    await db.userDevice.deleteMany({ where: { userId: owner.id } });
    await db.user.delete({ where: { id: owner.id } });
  }
});
