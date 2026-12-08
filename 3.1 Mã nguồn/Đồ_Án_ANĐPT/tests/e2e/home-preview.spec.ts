import { test, expect } from '@playwright/test';
import { randomUUID, createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { db } from '../../packages/database/client';
import { getObject, localPath } from '../../packages/config/storage';
import { run } from '../../apps/video-worker/src/pipeline';
import { adminClient, Client } from '../helpers';

test('Uploaded video persists, generates a bounded silent preview and refreshes the homepage after publication', async ({
  page,
  browser,
}) => {
  test.setTimeout(240000);
  const admin = await adminClient();
  const guest = new Client();
  const title = 'Kiểm thử banner tự động ' + randomUUID().slice(0, 8);
  const results: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const movie = await admin.ok('/admin/movies', {
    title,
    slug: 'preview-' + randomUUID(),
    description: 'Video kiểm thử tự tạo, không phải phim thương mại.',
    year: 2026,
    kind: 'MOVIE',
    poster: '/art/mountain.jpg',
    backdrop: '/art/mountain.jpg',
    genres: ['Tài liệu'],
  });
  await db.movie.update({ where: { id: movie.id }, data: { demo: true } });
  try {
    const season = await db.season.findFirstOrThrow({ where: { movieId: movie.id } });
    const episode = await admin.ok(`/admin/movies/${movie.id}/episodes`, {
      seasonId: season.id,
      number: 1,
      title: 'Video kiểm thử upload',
    });
    const source = await readFile('.runtime/demo/comngon-12s.mp4');
    const form = new FormData();
    form.append(
      'video',
      new Blob([new Uint8Array(source)], { type: 'video/mp4' }),
      'preview-fixture.mp4',
    );
    const upload = await fetch(`http://localhost:3001/api/v1/admin/episodes/${episode.id}/upload`, {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:3001',
        Cookie: admin.cookie,
        'X-CSRF-Token': admin.csrf,
      },
      body: form,
    });
    expect(upload.status).toBe(201);
    const uploaded = await upload.json();
    await expect
      .poll(
        async () => (await db.videoAsset.findUniqueOrThrow({ where: { id: uploaded.id } })).status,
        { timeout: 120000 },
      )
      .toBe('READY');
    const asset = await db.videoAsset.findUniqueOrThrow({ where: { id: uploaded.id } });
    const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
    expect(hash(await getObject(asset.sourcePath))).toBe(hash(source));
    expect(asset.previewPath).toBe(`previews/${asset.id}/preview.mp4`);
    expect(asset.previewDuration).toBeGreaterThan(0);
    expect(asset.previewDuration).toBeLessThanOrEqual(8);
    expect(asset.duration).toBeGreaterThan(asset.previewDuration!);
    const probe = JSON.parse(
      await run(process.env.FFPROBE_PATH || 'ffprobe', [
        '-v',
        'error',
        '-show_streams',
        '-show_format',
        '-of',
        'json',
        localPath(asset.previewPath!),
      ]),
    );
    expect(probe.streams.every((stream: any) => stream.codec_type === 'video')).toBe(true);
    expect(Number(probe.format.duration)).toBeLessThanOrEqual(8);
    expect((await getObject(asset.previewImagePath!)).length).toBeGreaterThan(100);
    expect((await getObject(asset.posterPath!)).length).toBeGreaterThan(100);
    await db.$disconnect();
    expect((await db.videoAsset.findUniqueOrThrow({ where: { id: asset.id } })).previewPath).toBe(
      asset.previewPath,
    );
    results.push(
      'Source SHA-256 unchanged; preview <=8s, no audio; JPG derivatives and metadata persist after database reconnection',
    );
    const media = `/catalog-media/${asset.id}`;
    expect((await guest.request(`${media}/preview.mp4`)).status).toBe(404);
    expect(
      (await admin.request(`/admin/movies/${movie.id}/publish`, { published: true })).status,
    ).toBe(400);
    results.push('Draft preview and unverified publication denied');

    const session = await admin.ok('/playback', { episodeId: episode.id, preview: true });
    const drm = await db.drmKey.findUniqueOrThrow({
      where: { assetId: asset.id },
      select: { kid: true },
    });
    expect(
      (
        await admin.request(
          '/drm/clearkey/license',
          { kids: [Buffer.from(drm.kid, 'hex').toString('base64url')] },
          { 'X-Playback-Session': session.id },
        )
      ).status,
    ).toBe(201);
    await admin.ok(`/admin/assets/${asset.id}/verify`, {});
    await admin.ok(`/playback/${session.id}/close`, {});
    await page.goto('/');
    await expect(page.locator('.hero h1')).not.toHaveText(title);
    await admin.ok(`/admin/movies/${movie.id}/publish`, { published: true });
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(page.locator('.hero h1')).toHaveText(title);
    const featured = await guest.ok('/home/featured');
    expect(featured[0].id).toBe(movie.id);
    expect(featured[0].heroPreview.url).toBe('/api/v1' + media + '/preview.mp4');
    expect(featured[0].poster).toBe('/api/v1' + media + '/poster.jpg');
    expect(JSON.stringify(featured)).not.toMatch(
      /sourcePath|encryptedKey|mediaPrefix|previewPath|previews\//,
    );
    results.push(
      'Latest non-featured upload leads the homepage automatically after verified publication; public DTO contains no private paths',
    );

    const clip = await guest.request(`${media}/preview.mp4`);
    expect(clip.status).toBe(200);
    expect(clip.headers.get('cache-control')).toContain('no-store');
    expect(hash(clip.data)).toBe(hash(await getObject(asset.previewPath!)));
    const partial = await guest.request(`${media}/preview.mp4`, undefined, { Range: 'bytes=0-63' });
    expect(partial.status).toBe(206);
    expect(partial.data.length).toBe(64);
    expect(
      (await guest.request(`${media}/preview.mp4`, undefined, { Range: 'bytes=-32' })).data.length,
    ).toBe(32);
    expect(
      (await guest.request(`${media}/preview.mp4`, undefined, { Range: 'bytes=0-1,4-8' })).status,
    ).toBe(416);
    for (const file of ['source.mp4', 'manifest.mpd', 'v480_1.m4s'])
      expect((await guest.request(`${media}/${file}`)).status).toBe(404);
    expect((await guest.request('/playback', { episodeId: episode.id })).status).toBe(401);
    await db.videoAsset.update({
      where: { id: asset.id },
      data: { previewPath: asset.sourcePath },
    });
    expect((await guest.request(`${media}/preview.mp4`)).status).toBe(404);
    await db.videoAsset.update({
      where: { id: asset.id },
      data: { previewPath: asset.previewPath },
    });
    results.push(
      'Public route serves only fixed teaser files; range requests work; source substitution, unknown files and anonymous full playback denied',
    );

    const video = page.locator('.hero-preview');
    await expect
      .poll(() => video.evaluate((el: HTMLVideoElement) => !el.paused && el.currentTime > 0))
      .toBe(true);
    expect(await video.evaluate((el: HTMLVideoElement) => el.muted)).toBe(true);
    await page.getByRole('button', { name: 'Tạm dừng xem trước', exact: true }).click();
    await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.paused)).toBe(true);
    await page.getByRole('button', { name: 'Phát xem trước', exact: true }).click();
    await expect.poll(() => video.evaluate((el: HTMLVideoElement) => !el.paused)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 1000));
    await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.paused)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => video.evaluate((el: HTMLVideoElement) => !el.paused)).toBe(true);
    await page.screenshot({ path: 'docs/evidence/home-video-preview-desktop.png' });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await expect(
      page.getByRole('button', { name: 'Tạm dừng xem trước', exact: true }),
    ).toBeVisible();
    await page.screenshot({ path: 'docs/evidence/home-video-preview-mobile.png' });
    results.push('Real muted autoplay, pause/resume and offscreen pause work on desktop/mobile');

    const reduced = await browser.newContext({ reducedMotion: 'reduce' });
    try {
      const quiet = await reduced.newPage();
      await quiet.goto('http://localhost:3000');
      await expect(quiet.locator('.hero h1')).toHaveText(title);
      await expect(quiet.locator('.hero-preview')).not.toHaveAttribute('src', /.+/);
      await quiet.getByRole('button', { name: 'Phát xem trước', exact: true }).click();
      await expect
        .poll(() => quiet.locator('.hero-preview').evaluate((el: HTMLVideoElement) => !el.paused))
        .toBe(true);
    } finally {
      await reduced.close();
    }
    await page.route('**/catalog-media/*/preview.mp4', (route) => route.abort());
    await page.reload();
    await expect(page.locator('.hero h1')).toHaveText(title);
    await expect(page.locator('.hero-preview-control')).toHaveCount(0);
    await expect(page.locator('.hero-preview')).not.toHaveClass(/is-loaded/);
    results.push(
      'Reduced motion defers the download until a gesture; failed media keeps the image fallback',
    );
    await page.unroute('**/catalog-media/*/preview.mp4');

    for (const state of ['unverified', 'failed', 'episode-unpublished', 'deleted']) {
      if (state === 'unverified')
        await db.videoAsset.update({ where: { id: asset.id }, data: { verifiedAt: null } });
      if (state === 'failed')
        await db.videoAsset.update({ where: { id: asset.id }, data: { status: 'FAILED' } });
      if (state === 'episode-unpublished')
        await db.episode.update({ where: { id: episode.id }, data: { published: false } });
      if (state === 'deleted')
        await db.movie.update({ where: { id: movie.id }, data: { deletedAt: new Date() } });
      expect(
        (await guest.request(`${media}/preview.mp4`, undefined, { Range: 'bytes=0-63' })).status,
      ).toBe(404);
      await db.videoAsset.update({
        where: { id: asset.id },
        data: { verifiedAt: new Date(), status: 'READY' },
      });
      await db.episode.update({ where: { id: episode.id }, data: { published: true } });
      await db.movie.update({ where: { id: movie.id }, data: { deletedAt: null } });
    }
    await admin.ok(`/admin/movies/${movie.id}/publish`, { published: false });
    expect((await guest.request(`${media}/preview.mp4`)).status).toBe(404);
    expect((await guest.request(`${media}/backdrop.jpg`)).status).toBe(404);
    expect((await guest.ok('/home/featured')).some((entry: any) => entry.id === movie.id)).toBe(
      false,
    );
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(page.locator('.hero h1')).not.toHaveText(title);
    results.push(
      'Unverified/failed/unpublished/deleted assets are denied on each media request; unpublishing removes the home banner',
    );
    expect(errors).toEqual([]);
    await writeFile(
      'docs/evidence/home-video-preview.json',
      JSON.stringify(
        {
          executedAt: new Date(),
          movieId: movie.id,
          assetId: asset.id,
          previewDuration: asset.previewDuration,
          sourceDuration: asset.duration,
          results,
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
