import { test, expect } from '@playwright/test';
import { adminClient } from '../helpers';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
test('Admin creates a movie, uploads video, worker encrypts, previews and publishes', async ({
  page,
}) => {
  test.setTimeout(150000);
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
  const suffix = randomBytes(4).toString('hex');
  const title = 'Kiểm thử upload ' + suffix;
  await page.goto('http://localhost:3001/movies');
  await page.getByRole('button', { name: 'Thêm phim', exact: true }).click();
  const modal = page.getByRole('dialog');
  await modal.getByLabel('Tên phim', { exact: true }).fill(title);
  await modal.getByText('Thông tin bổ sung', { exact: true }).click();
  await modal.getByLabel('Đường dẫn phim (slug)').fill('upload-' + suffix);
  await modal
    .getByLabel('Nội dung giới thiệu', { exact: true })
    .fill('Video tự tạo dùng kiểm thử upload và mã hóa CENC end-to-end.');
  await modal.getByRole('button', { name: 'Tạo phim', exact: true }).click();
  const card = page.locator('.admin-movie').filter({ hasText: title });
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Các tập & upload' }).click();
  await page.getByRole('dialog').getByLabel('Tên tập', { exact: true }).fill('Tập thử nghiệm');
  await page.getByRole('dialog').getByRole('button', { name: 'Thêm tập', exact: true }).click();
  await expect(page.locator('.episode-admin')).toContainText('Tập thử nghiệm');
  await page.locator('.upload-label input').setInputFiles(resolve('.runtime/demo/comngon-12s.mp4'));
  await expect(page.getByRole('status')).toContainText('Đã lưu video và thông tin', {
    timeout: 30000,
  });
  await page.goto('http://localhost:3001/processing');
  const row = page.getByRole('row').filter({ hasText: title });
  await expect(row).toContainText('Hoàn thành', { timeout: 70000 });
  await row.getByRole('button', { name: 'Preview video' }).click();
  const video = page.locator('video');
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState), { timeout: 30000 })
    .toBeGreaterThanOrEqual(2);
  await video.evaluate((v: HTMLVideoElement) => v.play());
  await expect(page.locator('.player-caption')).not.toContainText('demo');
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(1);
  await page.getByRole('button', { name: 'Xác nhận đạt kiểm tra' }).click();
  await expect(row).toContainText('Đã kiểm tra');
  await page.goto('http://localhost:3001/movies');
  await page
    .locator('.admin-movie')
    .filter({ hasText: title })
    .getByRole('button', { name: 'Kiểm tra & phát hành' })
    .click();
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await expect(page.locator('.admin-movie').filter({ hasText: title })).toContainText(
    'Đã phát hành',
  );
  const movies = await admin.ok('/admin/movies');
  const movie = movies.find((m: any) => m.title === title);
  expect(movie.published).toBe(true);
  await admin.ok('/admin/movies/' + movie.id + '/delete', {});
});
