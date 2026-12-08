import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { Client, adminClient } from '../helpers';
import { db } from '../../packages/database/client';

test('Theme persists across navigation, reload and tabs; guest bell stays on the page', async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('.hero h1')).toBeVisible();
  await page.getByRole('button', { name: 'Chuyển sang chế độ sáng', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Chuyển sang chế độ tối', exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: 'docs/evidence/theme-light-user.png', fullPage: true });
  const other = await context.newPage();
  await other.goto('/explore');
  await expect(
    other.getByRole('button', { name: 'Chuyển sang chế độ tối', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Chuyển sang chế độ tối', exact: true }).click();
  await expect(other.locator('html')).toHaveAttribute('data-theme', 'dark');
  await other.close();
  await page.getByRole('button', { name: 'Chuyển sang chế độ sáng', exact: true }).click();
  for (const width of [360, 390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(
      page.getByRole('button', { name: 'Chuyển sang chế độ tối', exact: true }),
    ).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
    await page.getByRole('button', { name: 'Thông báo', exact: true }).click();
    const popup = page.getByRole('dialog', { name: 'Thông báo' });
    await expect(popup.getByText('Đăng nhập để xem thông báo của bạn.')).toBeVisible();
    await expect(page).toHaveURL('http://localhost:3000/');
    await page.keyboard.press('Escape');
    await expect(popup).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Thông báo', exact: true })).toBeFocused();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'docs/evidence/theme-light-mobile.png', fullPage: true });
  await page.goto('/login');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(
    page.getByRole('button', { name: 'Chuyển sang chế độ tối', exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  await page.screenshot({ path: 'docs/evidence/theme-light-login.png', fullPage: true });
  expect(errors).toEqual([]);
});

test('Notification popup loads real account data, filters, marks read and handles errors without navigating', async ({
  page,
  context,
}) => {
  const client = new Client();
  const email = `notice-${randomUUID()}@example.test`,
    password = randomUUID();
  const account = await client.ok('/auth/register', {
    email,
    password,
    name: 'Kiểm thử thông báo',
  });
  await client.ok('/auth/login', { email, password });
  await db.notification.createMany({
    data: Array.from({ length: 8 }, (_, i) => ({
      userId: account.user.id,
      title: `Thông báo kiểm thử ${i + 1}`,
      message: 'Nội dung kiểm thử chức năng thông báo, không phải hoạt động của tài khoản thật.',
      readAt: i === 7 ? new Date() : null,
      createdAt: new Date(Date.now() - i * 60000),
    })),
  });
  await context.addCookies([
    {
      name: 'cn_session',
      value: client.cookie.split('=')[1],
      domain: 'localhost',
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
  await page.goto('/');
  await expect(page.locator('.hero h1')).toBeVisible();
  const bell = page.getByRole('button', { name: 'Thông báo', exact: true });
  await bell.click();
  const popup = page.getByRole('dialog', { name: 'Thông báo' });
  await expect(popup.getByText('Thông báo kiểm thử 1', { exact: true })).toBeVisible();
  expect(await db.notification.count({ where: { userId: account.user.id, readAt: null } })).toBe(7);
  await popup.getByRole('button', { name: 'Xem thêm thông báo' }).click();
  await expect(popup.getByText('Thông báo kiểm thử 8', { exact: true })).toBeVisible();
  await popup.getByRole('button', { name: /Chưa đọc/ }).click();
  await expect(popup.getByText('Thông báo kiểm thử 8', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: 'docs/evidence/notifications-dark.png' });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Chuyển sang chế độ sáng', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await bell.click();
  await expect(popup.getByText('Thông báo kiểm thử 1', { exact: true })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  await page.screenshot({ path: 'docs/evidence/notifications-light-mobile.png' });
  await popup.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }).click();
  await expect(popup.getByText('Bạn đã đọc hết thông báo.')).toBeVisible();
  expect(await db.notification.count({ where: { userId: account.user.id, readAt: null } })).toBe(0);
  await expect(bell.locator('i')).toHaveCount(0);
  await expect(page).toHaveURL('http://localhost:3000/');
  // Click the page margin, not a heading covered by the open mobile popover.
  await page.mouse.click(4, 400);
  await expect(popup).not.toBeVisible();
  await page.route('**/api/v1/notifications', (route) =>
    route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Kiểm thử lỗi tải thông báo' }),
    }),
  );
  await bell.click();
  await expect(popup.getByRole('alert')).toContainText('Kiểm thử lỗi tải thông báo');
  await page.keyboard.press('Escape');
  await page.unrouteAll();
  await bell.click();
  await expect(popup.getByText('Bạn đã đọc hết thông báo.')).toBeVisible();
  await expect(popup.getByRole('alert')).toHaveCount(0);
});

test('Admin light theme covers dashboard and DRM and keeps mobile controls accessible', async ({
  page,
  context,
}) => {
  const admin = await adminClient();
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
  await page.goto('http://localhost:3001');
  await expect(page.getByRole('heading', { name: 'Tổng quan', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Chuyển sang chế độ sáng', exact: true }).click();
  await page.screenshot({ path: 'docs/evidence/theme-light-admin.png', fullPage: true });
  await page.goto('http://localhost:3001/drm');
  await expect(page.getByRole('heading', { name: 'Kiểm chứng mã hóa DRM' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.screenshot({ path: 'docs/evidence/theme-light-drm.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole('button', { name: 'Chuyển sang chế độ tối', exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  await page.getByRole('button', { name: 'Chuyển sang chế độ tối', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
