import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { db } from '../../packages/database/client';
import { getObject } from '../../packages/config/storage';
import { adminClient, Client } from '../helpers';
test('Clear movie form, real unencrypted DASH, protected playback and no license', async ({
  page,
}) => {
  test.setTimeout(180000);
  const admin = await adminClient();
  const [name, ...v] = admin.cookie.split('=');
  await page
    .context()
    .addCookies([
      { name, value: v.join('='), domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' },
    ]);
  await page.goto('http://localhost:3001/movies');
  await page.getByRole('button', { name: 'Thêm phim', exact: true }).click();
  const title = 'Đối chứng không DRM ' + randomUUID().slice(0, 8);
  await page.getByLabel('Tên phim', { exact: true }).fill(title);
  await page
    .getByLabel('Nội dung giới thiệu', { exact: true })
    .fill('Video tự tạo dùng kiểm thử chế độ không mã hóa.');
  await page.getByRole('radio', { name: /Không DRM/ }).check();
  await expect(
    page.getByText('Tự lấy ảnh bìa và ảnh nền từ video sau khi xử lý.', { exact: false }),
  ).toBeVisible();
  await page.locator('.modal').screenshot({ path: 'docs/evidence/movie-form-clear.png' });
  const created = page.waitForResponse(
    (r) => r.url().endsWith('/admin/movies') && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Tạo phim', exact: true }).click();
  const movie = await (await created).json();
  expect(movie.drmEnabled).toBe(false);
  await db.movie.update({ where: { id: movie.id }, data: { demo: true } });
  let client: Client | undefined;
  try {
    const season = await db.season.findFirstOrThrow({ where: { movieId: movie.id } });
    const ep = await admin.ok('/admin/movies/' + movie.id + '/episodes', {
      seasonId: season.id,
      number: 1,
      title: 'Video mẫu không DRM',
    });
    const form = new FormData();
    form.append(
      'video',
      new Blob([new Uint8Array(await readFile('.runtime/demo/comngon-12s.mp4'))], {
        type: 'video/mp4',
      }),
      'clear-fixture.mp4',
    );
    const upload = await fetch('http://localhost:3001/api/v1/admin/episodes/' + ep.id + '/upload', {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:3001',
        Cookie: admin.cookie,
        'X-CSRF-Token': admin.csrf,
      },
      body: form,
    });
    expect(upload.status).toBe(201);
    const asset = await upload.json();
    await expect
      .poll(
        async () => (await db.videoAsset.findUniqueOrThrow({ where: { id: asset.id } })).status,
        { timeout: 120000 },
      )
      .toBe('READY');
    const saved = await db.videoAsset.findUniqueOrThrow({
      where: { id: asset.id },
      include: { key: true },
    });
    expect(saved.drmEnabled).toBe(false);
    expect(saved.key).toBeNull();
    expect(saved.mediaPrefix).toBe('clear/' + asset.id);
    const manifest = (await getObject(saved.mediaPrefix + '/manifest.mpd')).toString();
    expect(manifest).not.toMatch(/ContentProtection|default_KID/);
    const update = {
      title: movie.title,
      slug: movie.slug,
      description: movie.description,
      year: movie.year,
      poster: movie.poster,
      backdrop: movie.backdrop,
      drmEnabled: true,
    };
    expect((await admin.request('/admin/movies/' + movie.id, update)).status).toBe(400);
    expect(
      (await admin.request('/admin/movies/' + movie.id + '/publish', { published: true })).status,
    ).toBe(400);
    const preview = await admin.ok('/playback', { episodeId: ep.id, preview: true });
    expect(preview.license).toBeNull();
    expect(preview.drmEnabled).toBe(false);
    expect((await admin.request('/admin/assets/' + asset.id + '/verify', {})).status).toBe(400);
    await admin.ok('/playback/' + preview.id + '/heartbeat', { position: 1, duration: 12 });
    await admin.ok('/admin/assets/' + asset.id + '/verify', {});
    await admin.ok('/playback/' + preview.id + '/close', {});
    await admin.ok('/admin/movies/' + movie.id + '/publish', { published: true });
    client = new Client();
    const email = randomUUID() + '@example.test',
      password = randomUUID();
    const user = (
      await client.ok('/auth/register', { email, password, name: 'Clear playback fixture' })
    ).user;
    await client.ok('/auth/login', { email, password });
    expect((await client.request('/playback', { episodeId: ep.id })).status).toBe(403);
    const code = await admin.ok('/admin/activation-codes', { movieId: movie.id });
    const right = await client.ok('/activation-codes/redeem', { code: code.code });
    await page.context().addCookies([
      {
        name: 'cn_session',
        value: client.cookie.split('=')[1],
        domain: 'localhost',
        path: '/',
        httpOnly: true,
        sameSite: 'Lax',
      },
    ]);
    const licenses: string[] = [];
    page.on('request', (r) => {
      if (r.url().includes('/drm/clearkey/license')) licenses.push(r.url());
    });
    await page.goto('http://localhost:3000/movies/' + movie.id);
    await page.getByRole('button', { name: 'Xem ngay', exact: true }).click();
    await expect
      .poll(() => page.locator('video').evaluate((e: HTMLVideoElement) => e.readyState), {
        timeout: 30000,
      })
      .toBeGreaterThanOrEqual(2);
    await page.locator('video').evaluate((e: HTMLVideoElement) => e.play());
    await expect
      .poll(() => page.locator('video').evaluate((e: HTMLVideoElement) => e.currentTime))
      .toBeGreaterThan(0.2);
    expect(
      await page.locator('video').evaluate((e: HTMLVideoElement) => e.mediaKeys === null),
    ).toBe(true);
    expect(licenses).toHaveLength(0);
    await expect(page.locator('.player-caption')).toContainText('Không DRM');
    await page.locator('.video-wrap').screenshot({ path: 'docs/evidence/clear-video-playing.png' });
    const sessions = await db.playbackSession.findMany({
      where: { userId: user.id, episodeId: ep.id, revokedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    const session = sessions[0];
    expect(session).toBeTruthy();
    const { signMedia } = await import('../../packages/config/security');
    const headers = { 'X-Media-Token': signMedia(session.id, Date.now() + 60000) };
    expect(
      (await client.request('/media/' + session.id + '/manifest.mpd', undefined, headers)).status,
    ).toBe(200);
    expect(
      (await new Client().request('/media/' + session.id + '/manifest.mpd', undefined, headers))
        .status,
    ).toBe(401);
    expect(
      (
        await client.request(
          '/drm/clearkey/license',
          { kids: ['AAAAAAAAAAAAAAAAAAAAAA'] },
          { 'X-Playback-Session': session.id },
        )
      ).status,
    ).toBe(403);
    await admin.ok('/admin/entitlements/' + right.id + '/revoke', {});
    expect(
      (await client.request('/media/' + session.id + '/manifest.mpd', undefined, headers)).status,
    ).toBe(403);
    await writeFile(
      'docs/evidence/clear-video.json',
      JSON.stringify(
        {
          passed: true,
          mode: 'CLEAR',
          noStoredKey: true,
          noContentProtection: true,
          actualPlayback: true,
          noLicenseRequest: true,
          noMediaKeys: true,
          revocationEnforced: true,
        },
        null,
        2,
      ),
    );
  } finally {
    await db.episode.updateMany({ where: { movieId: movie.id }, data: { published: false } });
    await db.movie.update({
      where: { id: movie.id },
      data: { published: false, deletedAt: new Date() },
    });
  }
});

test('Movie form explains automatic artwork and fits mobile with local image inputs', async ({
  page,
}) => {
  const admin = await adminClient();
  const [name, ...v] = admin.cookie.split('=');
  await page.context().addCookies([{ name, value: v.join('='), domain: 'localhost', path: '/' }]);
  await page.goto('http://localhost:3001/movies');
  await page.getByRole('button', { name: 'Thêm phim', exact: true }).click();
  await expect(page.getByRole('radio', { name: /Có DRM/ })).toBeChecked();
  await page.getByLabel('Dùng ảnh riêng', { exact: true }).check();
  await expect(page.getByLabel('Chọn Ảnh bìa dọc (poster)', { exact: true })).toHaveCount(1);
  await expect(page.getByLabel('Chọn Ảnh nền ngang (banner)', { exact: true })).toHaveCount(1);
  await page.getByLabel('Dùng ảnh riêng', { exact: true }).uncheck();
  await page.locator('.modal').evaluate((e) => {
    e.scrollTop = 0;
  });
  await page.locator('.modal').screenshot({ path: 'docs/evidence/movie-form-desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => page.locator('.modal').evaluate((e) => e.scrollWidth <= e.clientWidth))
    .toBe(true);
  await page.getByRole('radio', { name: /Không DRM/ }).scrollIntoViewIfNeeded();
  await page.locator('.modal').screenshot({ path: 'docs/evidence/movie-form-mobile.png' });
});
