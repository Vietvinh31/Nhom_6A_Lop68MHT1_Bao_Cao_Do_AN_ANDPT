import { test, expect } from '@playwright/test';
import { adminClient, Client } from '../helpers';
import { db } from '../../packages/database/client';

test('isolated USER proves entitlement, server license denial, playback and revocation inside Admin', async ({
  page,
  context,
}) => {
  const admin = await adminClient();
  const episode = await db.episode.findFirstOrThrow({
    where: {
      published: true,
      movie: { published: true, deletedAt: null },
      asset: { status: 'READY', drmEnabled: true },
    },
  });
  await context.addCookies([
    {
      name: admin.cookie.split('=')[0],
      value: admin.cookie.split('=')[1],
      domain: 'localhost',
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
  await page.goto('http://localhost:3001/drm');
  await page.getByLabel('Tập phim trình diễn DRM').selectOption(episode.id);
  await expect(page.getByText('ContentProtection: Có khai báo')).not.toBeVisible();
  await page.getByText('Xem cách đóng gói và thông tin kỹ thuật', { exact: true }).click();
  await expect(page.getByText('ContentProtection: Có khai báo')).toBeVisible();
  await page.getByText('Xem cách đóng gói và thông tin kỹ thuật', { exact: true }).click();
  await page.getByText('Xem nhật ký và tải bằng chứng', { exact: true }).click();
  await page.getByRole('button', { name: 'Tạo phiên USER thử nghiệm', exact: true }).click();
  await expect(
    page.getByText('Đã tạo phiên USER thử nghiệm riêng', { exact: false }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Phát phiên mới', exact: true }).click();
  await expect(page.locator('#drm-events [role=alert]')).toContainText('chưa có quyền');
  await page.getByRole('button', { name: 'Cấp quyền', exact: true }).click();
  await expect(page.getByText('Đã cấp quyền xem', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cấp quyền', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Cho phép license', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Phát phiên mới', exact: true }).click();
  await expect(
    page.getByText('Hệ thống khóa thực tế · org.w3.clearkey', { exact: false }),
  ).toBeVisible({ timeout: 45000 });
  await page.locator('#drm-events video').evaluate((v: HTMLVideoElement) => v.play());
  await expect
    .poll(() => page.locator('#drm-events video').evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(0);
  await expect(page.getByText('License · HTTP 201', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Từ chối license', exact: true }).click();
  const denied = page.waitForResponse(
    (r) => r.url().includes('/drm/clearkey/license') && r.status() === 403,
  );
  await page.getByRole('button', { name: 'Phát phiên mới', exact: true }).click();
  await denied;
  await expect(page.locator('#drm-events [role=alert]')).toBeVisible({ timeout: 45000 });
  expect(
    await page.locator('#drm-events video').evaluate((v: HTMLVideoElement) => v.currentTime),
  ).toBe(0);
  await page.getByRole('button', { name: 'Thu hồi quyền', exact: true }).click();
  await page.getByRole('button', { name: 'Phát phiên mới', exact: true }).click();
  await expect(page.locator('#drm-events [role=alert]')).toContainText('chưa có quyền');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: 'docs/evidence/drm-workflow-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await page.screenshot({ path: 'docs/evidence/drm-workflow-mobile.png', fullPage: true });
  await page.getByRole('button', { name: 'Kết thúc', exact: true }).click();
});

test('lab scope cannot elevate role, change episode, bypass CSRF or survive closure; evidence is sanitized', async () => {
  const admin = await adminClient();
  const episode = await db.episode.findFirstOrThrow({
    where: {
      published: true,
      movie: { published: true, deletedAt: null },
      asset: { status: 'READY', drmEnabled: true },
    },
  });
  const anonymous = new Client();
  expect(
    (
      await anonymous.request('/auth/register', {
        email: 'drm-lab-reserved@example.test',
        password: 'Controlled-test-password',
        name: 'Reserved lab fixture',
      })
    ).status,
  ).toBe(400);
  expect((await anonymous.request('/admin/drm/lab', { episodeId: episode.id })).status).toBe(401);
  const evidence = await admin.ok('/admin/drm/dossier/' + episode.id);
  expect(JSON.stringify(evidence)).not.toMatch(/encryptedKey|passwordHash|token|sourcePath/);
  expect(evidence.files.every((f: any) => f.bytes > 0 && /^[a-f0-9]{64}$/.test(f.sha256))).toBe(
    true,
  );
  const lab = await admin.ok('/admin/drm/lab', { episodeId: episode.id });
  const user = new Client('http://localhost:3001');
  user.csrf = lab.labCsrf;
  const headers = { 'X-DRM-Lab': lab.token };
  try {
    expect((await user.request('/admin/drm', undefined, headers)).status).toBe(403);
    expect(
      (await user.request('/playback', { episodeId: episode.id, preview: true }, headers)).status,
    ).toBe(403);
    expect(
      (
        await user.request(
          '/playback',
          { episodeId: '00000000-0000-4000-8000-000000000000' },
          headers,
        )
      ).status,
    ).toBe(403);
    await admin.ok('/admin/drm/lab/' + lab.id, { action: 'grant' });
    expect(
      (
        await user.request(
          '/playback',
          { episodeId: episode.id },
          { ...headers, 'X-CSRF-Token': 'wrong' },
        )
      ).status,
    ).toBe(403);
    const p = await user.ok('/playback', { episodeId: episode.id }, headers);
    expect(p.preview).toBe(false);
    const kid = Buffer.from(evidence.kid, 'hex').toString('base64url');
    const licenseHeaders = { ...headers, 'X-Playback-Session': p.id };
    expect(
      (
        await user.request(
          '/drm/clearkey/license',
          { kids: ['AAAAAAAAAAAAAAAAAAAAAA'] },
          licenseHeaders,
        )
      ).status,
    ).toBe(403);
    expect(
      (await user.request('/drm/clearkey/license', { kids: [kid] }, licenseHeaders)).status,
    ).toBe(201);
    await admin.ok('/admin/drm/lab/' + lab.id, { action: 'deny-license' });
    expect(
      (await user.request('/drm/clearkey/license', { kids: [kid] }, licenseHeaders)).status,
    ).toBe(403);
    await admin.ok('/admin/drm/lab/' + lab.id, { action: 'allow-license' });
    expect(
      (await user.request('/drm/clearkey/license', { kids: [kid] }, licenseHeaders)).status,
    ).toBe(201);
    // Moving the bearer into a normal cookie must not remove its lab scope.
    user.cookie = 'cn_admin_session=' + lab.token;
    expect((await user.request('/auth/me')).status).toBe(403);
    await admin.ok('/admin/drm/lab/' + lab.id, { action: 'revoke' });
    expect(
      (
        await user.request('/media/' + p.id + '/manifest.mpd', undefined, {
          ...headers,
          'X-Media-Token': p.mediaToken,
        })
      ).status,
    ).toBe(403);
  } finally {
    await admin.ok('/admin/drm/lab/' + lab.id, { action: 'close' });
  }
  expect((await user.request('/playback', { episodeId: episode.id }, headers)).status).toBe(401);
});
