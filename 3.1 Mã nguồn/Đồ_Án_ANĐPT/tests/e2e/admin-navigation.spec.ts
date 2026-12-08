import { test, expect } from '@playwright/test';
import { adminClient } from '../helpers';

test('Admin can navigate while a previous response is delayed and close the mobile menu', async ({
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
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  let release!: () => void;
  const held = new Promise<void>((done) => {
    release = done;
  });
  let started!: () => void;
  const requested = new Promise<void>((done) => {
    started = done;
  });
  await page.route('**/api/v1/admin/access-requests', async (route) => {
    const response = await route.fetch();
    started();
    await held;
    await route.fulfill({ response }).catch(() => {});
  });
  try {
    await page.goto('http://localhost:3001/requests');
    await requested;
    await page
      .locator('.admin-sidebar')
      .getByRole('link', { name: 'DRM & License', exact: true })
      .click();
    await expect(page.getByRole('heading', { name: 'Kiểm chứng mã hóa DRM' })).toBeVisible();
  } finally {
    release();
  }
  await page.unrouteAll({ behavior: 'wait' });
  await expect(page.getByRole('button', { name: 'Chạy kiểm chứng', exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Mở menu', exact: true }).click();
  await expect(page.locator('.admin-sidebar')).toHaveClass(/open/);
  await page.keyboard.press('Escape');
  await expect(page.locator('.admin-sidebar')).not.toHaveClass(/open/);
  await page.getByRole('button', { name: 'Mở menu', exact: true }).click();
  await page
    .locator('.admin-sidebar')
    .getByRole('button', { name: 'Đóng menu', exact: true })
    .click();
  await expect(page.locator('.admin-sidebar')).not.toHaveClass(/open/);
  expect(errors).toEqual([]);
});
