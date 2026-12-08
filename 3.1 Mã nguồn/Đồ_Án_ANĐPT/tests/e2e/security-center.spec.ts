import { test, expect } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { adminClient, Client } from '../helpers';
import { db } from '../../packages/database/client';
import { getObject } from '../../packages/config/storage';

test('Stored investigation titles are rendered as text, not executable HTML', async ({ page }) => {
  const admin = await adminClient();
  const title =
    'XSS control <img src=x onerror="window.__cnXss=1"> ' + randomBytes(3).toString('hex');
  const investigation = await admin.ok('/admin/security/investigations', {
    title,
    notes: 'Controlled stored-XSS assertion, no real incident.',
  });
  await page.context().addCookies([
    {
      name: admin.cookie.split('=')[0],
      value: admin.cookie.split('=')[1],
      domain: 'localhost',
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
  try {
    await page.goto('http://localhost:3001/security/tracing');
    await expect(page.getByText(title, { exact: true })).toBeVisible();
    expect(await page.locator('img[src="x"]').count()).toBe(0);
    expect(await page.evaluate(() => (window as any).__cnXss)).toBeUndefined();
  } finally {
    await admin.ok('/admin/security/investigations/' + investigation.id + '/close', {
      notes: 'Stored HTML payload rendered as text; controlled test completed.',
    });
  }
});

test('Security Center navigates five modules, imports real evidence and runs watermark lab', async ({
  page,
}) => {
  test.setTimeout(120000);
  const admin = await adminClient();
  await page.context().addCookies([
    {
      name: admin.cookie.split('=')[0],
      value: admin.cookie.split('=')[1],
      domain: 'localhost',
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
  await page.goto('http://localhost:3001/security/identity');
  await expect(page.getByRole('heading', { name: 'Chính sách phiên và watermark' })).toBeVisible();
  const previousPolicy = (await admin.ok('/admin/security/identity')).policy;
  try {
    await page.getByLabel('Số phiên xem đồng thời (1–5)').fill('2');
    await page.getByRole('button', { name: 'Lưu chính sách' }).click();
    await expect(page.getByRole('status')).toContainText('Đã lưu thay đổi');
  } finally {
    await admin.ok('/admin/security/policy', {
      maxPlaybackSessions: previousPolicy.maxPlaybackSessions,
      watermarkOpacity: previousPolicy.watermarkOpacity,
    });
  }
  await page.screenshot({ path: 'docs/evidence/security-identity-desktop.png', fullPage: true });
  await page.getByRole('link', { name: 'Security Assessment', exact: true }).click();
  const report = JSON.parse(
    await readFile('docs/evidence/reports/advanced-security.normalized.json', 'utf8'),
  );
  report.title = 'Browser import of actual assertions ' + randomBytes(4).toString('hex');
  await page.getByLabel('Nhập báo cáo bảo mật').setInputFiles({
    name: 'actual-report.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(report)),
  });
  await expect(page.getByText(report.title, { exact: true })).toBeVisible();
  await page.screenshot({ path: 'docs/evidence/security-assessment-desktop.png', fullPage: true });
  await page.getByRole('link', { name: 'Watermark Lab', exact: true }).click();
  await page.getByRole('button', { name: 'Chạy thí nghiệm DCT' }).click();
  const owner = 'Browser lab ' + randomBytes(4).toString('hex');
  await page.getByRole('dialog').getByLabel('Chủ sở hữu nội dung').fill(owner);
  await page.getByRole('dialog').getByRole('button', { name: 'Xác nhận', exact: true }).click();
  const row = page.getByRole('row').filter({ hasText: owner });
  await expect(row).toContainText('Hoàn tất', { timeout: 30000 });
  await row.getByRole('button', { name: 'Xem từng phép thử' }).click();
  await expect(page.getByRole('dialog')).toContainText('crop_10_percent');
  await page.getByRole('dialog').getByRole('button', { name: 'Đóng', exact: true }).click();
  await page.screenshot({ path: 'docs/evidence/security-watermark-desktop.png', fullPage: true });
  await page.getByRole('link', { name: 'Content Tracing', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Hồ sơ điều tra' })).toBeVisible();
  await page.getByRole('link', { name: 'Security Monitoring', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Security Monitoring', exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => page.locator('.admin-sidebar').evaluate((e) => e.getBoundingClientRect().right))
    .toBeLessThanOrEqual(0);
  await page.screenshot({
    path: 'docs/evidence/security-mobile.png',
    fullPage: true,
    animations: 'disabled',
  });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  ).toBeTruthy();
});

test('Personalized encrypted copy plays in Shaka; investigation upload matches its embedded code', async ({
  page,
  browser,
}) => {
  test.setTimeout(240000);
  const admin = await adminClient(),
    user = new Client();
  const suffix = randomBytes(4).toString('hex'),
    password = randomBytes(16).toString('hex'),
    email = `variant-ui-${suffix}@example.test`;
  const account = (
    await user.ok('/auth/register', { name: 'Variant Browser Test', email, password })
  ).user;
  await user.ok('/auth/login', { email, password });
  const movie = (await admin.ok('/admin/movies')).find(
    (m: any) => m.slug === 'hanh-trinh-binh-minh',
  );
  const episode = movie.episodes[0];
  await admin.ok('/admin/entitlements', { userId: account.id, movieId: movie.id, days: 1 });
  const variant = await admin.ok('/admin/security/fingerprints', {
    userId: account.id,
    episodeId: episode.id,
  });
  await expect
    .poll(
      async () => {
        const d = await admin.ok('/admin/security/tracing?q=' + variant.code);
        return d.fingerprints[0]?.status;
      },
      { timeout: 150000, intervals: [2000] },
    )
    .toBe('READY');
  await page.context().addCookies([
    {
      name: 'cn_session',
      value: user.cookie.split('=')[1],
      domain: 'localhost',
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
  await page.goto('/movies/' + movie.id);
  await page
    .getByRole('button', { name: /Xem ngay/ })
    .first()
    .click();
  const video = page.locator('video');
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState), { timeout: 30000 })
    .toBeGreaterThanOrEqual(2);
  await video.evaluate((v: HTMLVideoElement) => v.play());
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 15000 })
    .toBeGreaterThan(2);
  await expect(page.locator('.watermark')).toContainText('ComNgon · CN-');
  await page.screenshot({ path: 'docs/evidence/fingerprint-player.png', fullPage: true });
  const session = await db.playbackSession.findFirstOrThrow({
    where: { userId: account.id },
    orderBy: { createdAt: 'desc' },
  });
  expect(session.fingerprintId).toBe(variant.id);
  const ctx = await browser.newContext();
  await ctx.addCookies([
    {
      name: admin.cookie.split('=')[0],
      value: admin.cookie.split('=')[1],
      domain: 'localhost',
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
  const panel = await ctx.newPage();
  await panel.goto('http://localhost:3001/security/tracing');
  await panel.getByRole('button', { name: 'Mở điều tra', exact: true }).click();
  const title = 'Controlled browser evidence ' + suffix;
  await panel.getByRole('dialog').getByLabel('Tên hồ sơ').fill(title);
  await panel
    .getByRole('dialog')
    .getByLabel('Ghi chú')
    .fill('Mẫu thí nghiệm có chủ đích, không phải vụ phát tán thực.');
  await panel.getByRole('dialog').getByRole('button', { name: 'Xác nhận', exact: true }).click();
  const row = panel.getByRole('row').filter({ hasText: title });
  await row.locator('input[type=file]').setInputFiles({
    name: 'sample.mp4',
    mimeType: 'video/mp4',
    buffer: await getObject(`research/${variant.id}/sample.mp4`),
  });
  await expect(row).toContainText('Đã phân tích', { timeout: 40000 });
  await expect(row).toContainText(email);
  await row.getByRole('button', { name: 'Xem phân tích' }).click();
  await expect(panel.getByRole('dialog')).toContainText(variant.code);
  await panel.screenshot({ path: 'docs/evidence/tracing-match.png', fullPage: false });
  await ctx.close();
});
