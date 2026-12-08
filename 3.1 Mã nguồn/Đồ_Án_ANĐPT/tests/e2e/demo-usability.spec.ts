import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { authenticator } from 'otplib';
import { db } from '../../packages/database/client';
import { seal } from '../../packages/config/security';
import { adminClient, Client } from '../helpers';

test('Admin password login, isolated user login, separate portal cookies and visible DRM proof', async ({
  page,
  context,
}) => {
  const secret = authenticator.generateSecret();
  const account = await db.user.create({
    data: {
      email: randomUUID() + '@example.test',
      name: 'Browser MFA fixture',
      roleName: 'ADMIN',
      passwordHash: await bcrypt.hash('Fixture-password-2026', 12),
      totpPendingSecret: seal(secret),
    },
  });
  try {
    await page.goto('http://localhost:3001');
    await expect(page.locator('.auth-features')).toHaveCount(0);
    await expect(page.getByAltText('QR thiết lập Google Authenticator')).toHaveCount(0);
    await page.getByLabel('Email', { exact: true }).fill(account.email);
    await page.getByLabel('Mật khẩu', { exact: true }).fill('Fixture-password-2026');
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page.locator('.auth-card')).toHaveCount(0, { timeout: 20000 });
    await expect(page.getByLabel('Mã xác thực TOTP')).toHaveCount(0);
    await page.reload();
    await expect(page.locator('.admin-shell')).toBeVisible();
    await expect(page.getByLabel('Mã xác thực TOTP')).toHaveCount(0);
    const viewerEmail = randomUUID() + '@example.test';
    const viewerPassword = randomUUID();
    await new Client().ok('/auth/register', {
      email: viewerEmail,
      password: viewerPassword,
      name: 'Portal isolation fixture',
    });
    const viewer = await context.newPage();
    await viewer.goto('http://localhost:3000/login');
    await viewer.getByLabel('Email', { exact: true }).fill(viewerEmail);
    await viewer.getByLabel('Mật khẩu', { exact: true }).fill(viewerPassword);
    await viewer.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(viewer.locator('.auth-card')).toHaveCount(0, { timeout: 20000 });
    await page.goto('http://localhost:3001/drm');
    await expect(page.getByRole('heading', { name: 'Kiểm chứng mã hóa DRM' })).toBeVisible();
    await page.getByRole('button', { name: 'Chạy kiểm chứng' }).click();
    await expect(page.getByText('Đạt 3/3 phép thử')).toBeVisible({ timeout: 30000 });
    await page.locator('.drm-proof').screenshot({ path: 'docs/evidence/drm-proof-screen.png' });
    const identities = await Promise.all([
      page.evaluate(() => fetch('/api/v1/auth/me').then((r) => r.json())),
      viewer.evaluate(() => fetch('/api/v1/auth/me').then((r) => r.json())),
    ]);
    expect(identities[0].user.role).toBe('ADMIN');
    expect(identities[1].user.role).toBe('USER');
    await viewer.close();
  } finally {
    await db.user.update({ where: { id: account.id }, data: { blocked: true } });
  }
});

test('A locked single movie has an inline code form and plays only after redemption', async ({
  page,
}) => {
  const admin = await adminClient();
  const movies = await admin.ok('/admin/movies');
  const movie = movies.find((m: any) => m.slug === 'bi-mat-duoi-bien');
  const client = new Client(),
    email = randomUUID() + '@example.test',
    password = 'Fixture-password-2026';
  await client.ok('/auth/register', { email, password, name: 'Inline unlock fixture' });
  await client.ok('/auth/login', { email, password });
  await page.context().addCookies([
    {
      name: client.cookie.split('=')[0],
      value: client.cookie.split('=')[1],
      domain: 'localhost',
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
  await page.goto('/movies/' + movie.id);
  await expect(page.getByRole('heading', { name: 'Phim đang khóa' })).toBeVisible();
  await expect(page.locator('video')).toHaveCount(0);
  await expect(page.locator('.episode-list button')).toBeDisabled();
  await page.screenshot({ path: 'docs/evidence/locked-movie.png', fullPage: true });
  const code = await admin.ok('/admin/activation-codes', { movieId: movie.id });
  await page.locator('#unlock-movie').getByLabel('Mã kích hoạt').fill(code.code);
  await page
    .locator('#unlock-movie')
    .getByRole('button', { name: 'Kích hoạt', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Phim đang khóa' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Xem ngay', exact: true }).click();
  const video = page.locator('video');
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState), { timeout: 30000 })
    .toBeGreaterThanOrEqual(2);
});
