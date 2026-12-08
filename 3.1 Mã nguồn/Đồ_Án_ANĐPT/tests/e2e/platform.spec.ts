import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { adminClient, Client } from '../helpers';
test('user signs up, requests access, admin approves, encrypted video plays and revocation blocks it', async ({
  page,
  browser,
}) => {
  const admin = await adminClient();
  const movies = await admin.ok('/admin/movies');
  const movie = movies.find((m: any) => m.slug === 'hanh-trinh-binh-minh');
  const email = `browser-${randomBytes(4).toString('hex')}@example.test`;
  const password = randomBytes(18).toString('hex');
  await page.goto('/register');
  await page.getByLabel('Họ và tên', { exact: true }).fill('Bạn xem phim');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
  await expect(page.locator('.hero h1')).toBeVisible();
  await page.goto('/movies/' + movie.id);
  await page.getByRole('button', { name: 'Yêu cầu mở khóa', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Đang chờ phê duyệt' })).toBeVisible();
  const requests = await admin.ok('/admin/access-requests');
  const request = requests.find((r: any) => r.user.email === email);
  expect(request).toBeTruthy();
  const adminContext = await browser.newContext({ viewport: { width: 1512, height: 982 } });
  await adminContext.addCookies([
    {
      name: admin.cookie.split('=')[0],
      value: admin.cookie.split('=')[1],
      domain: 'localhost',
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
  const adminPage = await adminContext.newPage();
  await adminPage.goto('http://localhost:3001/requests');
  const row = adminPage.getByRole('row').filter({ hasText: email });
  await row.getByRole('button', { name: 'Duyệt', exact: true }).click();
  await adminPage.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await expect(row.getByText('Đã duyệt', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Xem ngay', exact: true }).click();
  const video = page.locator('video');
  await expect(video).toBeVisible();
  await expect
    .poll(async () => video.evaluate((v: HTMLVideoElement) => v.readyState), { timeout: 45000 })
    .toBeGreaterThanOrEqual(2);
  await video.evaluate((v: HTMLVideoElement) => v.play());
  await expect
    .poll(async () => video.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 20000 })
    .toBeGreaterThan(2);
  await expect(page.locator('.watermark')).toContainText('CN-');
  await mkdir('docs/evidence', { recursive: true });
  await page.screenshot({ path: 'docs/evidence/player-desktop.png', fullPage: true });
  const rights = await admin.ok('/admin/entitlements');
  const right = rights.find((r: any) => r.user.email === email);
  await admin.ok('/admin/entitlements/' + right.id + '/revoke', {});
  await expect(page.locator('.error[role=alert]')).toContainText(/thu hồi|hết hạn|không hợp lệ/, {
    timeout: 25000,
  });
  await adminContext.close();
});
test('catalog, auth and admin layouts render at desktop and mobile widths', async ({
  page,
  browser,
}) => {
  await mkdir('docs/evidence', { recursive: true });
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Mừng bạn trở lại' })).toBeVisible();
  await page.screenshot({ path: 'docs/evidence/login-desktop.png', fullPage: true });
  await page.goto('/');
  await expect(page.locator('.hero h1')).toBeVisible();
  await page.screenshot({ path: 'docs/evidence/user-desktop.png', fullPage: true });
  await page.goto('/explore');
  await page.getByLabel('Tìm kiếm phim', { exact: true }).fill('bình minh');
  await expect(page.locator('.explore-grid .movie-card')).toHaveCount(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('.hero')).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await page.getByRole('button', { name: 'Mở menu' }).click();
  await expect(page.locator('.sidebar')).toHaveClass(/open/);
  await page.getByRole('button', { name: 'Đóng menu', exact: true }).click();
  await page.screenshot({ path: 'docs/evidence/user-mobile.png', fullPage: true });
  await page.goto('/login');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await page.screenshot({ path: 'docs/evidence/login-mobile.png', fullPage: true });
  const admin = await adminClient();
  const context = await browser.newContext({ viewport: { width: 1512, height: 982 } });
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
  const p = await context.newPage();
  await p.goto('http://localhost:3001');
  await expect(p.getByRole('heading', { name: 'Tổng quan', exact: true })).toBeVisible();
  await expect(p.locator('.stat-card')).toHaveCount(4);
  await p.screenshot({ path: 'docs/evidence/admin-desktop.png', fullPage: true });
  await p.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() =>
      p.locator('.admin-sidebar').evaluate((element) => element.getBoundingClientRect().right),
    )
    .toBeLessThanOrEqual(0);
  await p.screenshot({
    path: 'docs/evidence/admin-mobile.png',
    fullPage: true,
    animations: 'disabled',
  });
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await context.close();
});
test('activation UI grants access and rejects a replay', async ({ page }) => {
  const admin = await adminClient();
  const movies = await admin.ok('/admin/movies');
  const code = await admin.ok('/admin/activation-codes', { movieId: movies[1].id });
  const client = new Client();
  const email = `qr-${randomBytes(4).toString('hex')}@example.test`,
    password = randomBytes(16).toString('hex');
  await client.ok('/auth/register', { email, password, name: 'QR viewer' });
  await client.ok('/auth/login', { email, password });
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
  await page.goto('/activate#code=' + encodeURIComponent(code.code));
  await expect(page.getByLabel('Mã kích hoạt', { exact: true })).toHaveValue(code.code);
  await page.getByRole('button', { name: 'Kích hoạt', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Mở khóa thành công');
  await page.getByLabel('Mã kích hoạt', { exact: true }).fill(code.code);
  await page.getByRole('button', { name: 'Kích hoạt', exact: true }).click();
  await expect(page.locator('.error[role=alert]')).toContainText(
    /hết lượt|đã sử dụng|không hợp lệ/,
  );
});
