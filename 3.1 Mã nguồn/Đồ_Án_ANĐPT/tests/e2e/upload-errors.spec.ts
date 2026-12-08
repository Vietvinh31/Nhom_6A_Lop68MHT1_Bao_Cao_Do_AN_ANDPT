import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { db } from '../../packages/database/client';
import { adminClient } from '../helpers';
import { largeVideoFixture } from '../upload-fixture';
test('Plain text, HTML and malformed success cannot crash upload; same large file can retry', async ({
  page,
}) => {
  test.setTimeout(120000);
  const admin = await adminClient();
  const movie = await db.movie.create({
    data: {
      title: 'Kiểm thử lỗi upload ' + randomUUID().slice(0, 8),
      slug: 'upload-errors-' + randomUUID(),
      description: 'Controlled upload response fixture',
      year: 2026,
      poster: '/art/mountain.jpg',
      backdrop: '/art/mountain.jpg',
      seasons: { create: { number: 1, title: 'Fixture' } },
    },
    include: { seasons: true },
  });
  const ep = await db.episode.create({
    data: { movieId: movie.id, seasonId: movie.seasons[0].id, number: 1, title: 'Tập upload thử' },
  });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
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
    await page.goto('http://localhost:3001/movies');
    await page
      .locator('.admin-movie')
      .filter({ hasText: movie.title })
      .getByRole('button', { name: 'Các tập & upload' })
      .click();
    const input = page.locator('.upload-label input');
    const file = {
      name: 'large-demo.mp4',
      mimeType: 'video/mp4',
      buffer: await largeVideoFixture(),
    };
    const url = '**/api/v1/admin/episodes/' + ep.id + '/upload';
    for (const response of [
      {
        status: 500,
        contentType: 'text/plain',
        body: 'Internal Server Error',
        message: 'HTTP 500',
      },
      {
        status: 502,
        contentType: 'text/html',
        body: '<html>Bad Gateway</html>',
        message: 'HTTP 502',
      },
      {
        status: 413,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Tối đa 500 MB' }),
        message: 'Tối đa 500 MB',
      },
      {
        status: 200,
        contentType: 'text/plain',
        body: 'not-json',
        message: 'phản hồi không hợp lệ',
      },
    ]) {
      await page.route(url, (route) =>
        route.fulfill({
          status: response.status,
          contentType: response.contentType,
          body: response.body,
        }),
      );
      await input.setInputFiles(file);
      await expect(page.getByRole('dialog').getByRole('alert')).toContainText(response.message, {
        timeout: 20000,
      });
      if (response.status === 500)
        await page
          .getByRole('dialog')
          .screenshot({ path: 'docs/evidence/upload-error-handled.png' });
      await expect(input).toBeEnabled();
      await expect(page.locator('.progress-cell')).toHaveCount(0);
      expect(errors).toEqual([]);
      await page.unroute(url);
    }
    await input.setInputFiles(file);
    await expect(page.getByRole('status')).toContainText('Đã lưu video và thông tin', {
      timeout: 45000,
    });
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(errors).toEqual([]);
    expect(
      Number((await db.videoAsset.findUniqueOrThrow({ where: { episodeId: ep.id } })).bytes),
    ).toBe(file.buffer.length);
  } finally {
    await db.movie.update({ where: { id: movie.id }, data: { deletedAt: new Date() } });
  }
});
