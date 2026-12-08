import { test, expect } from '@playwright/test';
import { adminClient } from '../helpers';
test('Admin creates a permanent code and sees its actual expiry policy', async ({ page }) => {
  const admin = await adminClient();
  const [name, ...value] = admin.cookie.split('=');
  await page
    .context()
    .addCookies([
      {
        name,
        value: value.join('='),
        domain: 'localhost',
        path: '/',
        httpOnly: true,
        sameSite: 'Lax',
      },
    ]);
  await page.goto('http://localhost:3001/codes');
  await page.getByRole('button', { name: 'Tạo mã', exact: true }).click();
  await page.getByLabel('Loại mã', { exact: true }).selectOption('permanent');
  await expect(page.getByLabel('Hạn mã (giờ)', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Quyền xem (ngày)', { exact: true })).toHaveCount(0);
  await page.locator('.modal').screenshot({ path: 'docs/evidence/permanent-code-form.png' });
  const response = page.waitForResponse(
    (r) => r.url().endsWith('/admin/activation-codes') && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Tạo mã & QR', exact: true }).click();
  const result = await (await response).json();
  try {
    await expect(page.getByAltText('QR kích hoạt ComNgon')).toBeVisible();
    await page.goto('http://localhost:3001/codes');
    const code = (await admin.ok('/admin/activation-codes')).find((c: any) => c.id === result.id);
    expect(code.expiresAt).toBeNull();
    expect(code.entitlementDays).toBeNull();
    const row = page.getByRole('row').filter({ hasText: code.hint });
    await expect(row.getByText('Không hết hạn', { exact: true })).toBeVisible();
    await expect(row.getByText('Vĩnh viễn', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Tạo mã', exact: true }).click();
    await expect(page.getByLabel('Loại mã', { exact: true })).toHaveValue('limited');
    await expect(page.getByLabel('Quyền xem (ngày)', { exact: true })).toBeVisible();
  } finally {
    if (result.id) await admin.ok('/admin/activation-codes/' + result.id + '/disable', {});
  }
});
