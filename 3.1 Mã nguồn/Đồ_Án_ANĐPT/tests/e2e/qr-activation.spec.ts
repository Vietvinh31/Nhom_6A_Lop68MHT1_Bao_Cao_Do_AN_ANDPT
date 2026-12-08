import { test, expect, chromium, Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import QRCode from 'qrcode';
import { authenticator } from 'otplib';
import { Client, adminClient } from '../helpers';
import { db } from '../../packages/database/client';
import { unseal } from '../../packages/config/security';

async function viewer(page: Page) {
  const client = new Client(),
    password = 'Qr-fixture-password-2026';
  const email = randomUUID() + '@example.test';
  const account = await client.ok('/auth/register', { email, password, name: 'Kiểm thử QR' });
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
  return { client, password, account: account.user };
}
const png = async (value: string) => ({
  name: 'activation.png',
  mimeType: 'image/png',
  buffer: await QRCode.toBuffer(value, { width: 400, margin: 4 }),
});

test('QR image requires confirmation, preserves movie scope and rejects replay', async ({
  page,
}) => {
  const admin = await adminClient();
  await viewer(page);
  const movies = await admin.ok('/admin/movies');
  const movie = movies.find((m: any) => m.slug === 'chuyen-tau-cuoi'),
    other = movies.find((m: any) => m.slug === 'hen-ngay-nang');
  const code = await admin.ok('/admin/activation-codes', { movieId: movie.id });
  await page.goto('/movies/' + other.id);
  await page.getByRole('button', { name: 'Đọc QR mở khóa phim', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('video')).toHaveCount(0);
  await dialog.screenshot({ path: 'docs/evidence/qr-choices.png' });
  await dialog.getByLabel('Ảnh QR kích hoạt').setInputFiles(await png(code.url));
  await expect(
    dialog.getByText('Đã đọc mã. Chưa kích hoạt và chưa trừ lượt sử dụng.'),
  ).toBeVisible();
  expect((await db.activationCode.findUniqueOrThrow({ where: { id: code.id } })).uses).toBe(0);
  await dialog.getByRole('button', { name: 'Điền mã vào biểu mẫu' }).click();
  await expect(page).toHaveURL(new RegExp('/movies/' + other.id + '$'));
  await page
    .locator('#unlock-movie')
    .getByRole('button', { name: 'Kích hoạt', exact: true })
    .click();
  await expect(page.locator('#unlock-movie [role=alert]')).toBeVisible();
  expect((await db.activationCode.findUniqueOrThrow({ where: { id: code.id } })).uses).toBe(0);
  await page.goto('/movies/' + movie.id);
  await page.getByRole('button', { name: 'Đọc QR mở khóa phim', exact: true }).click();
  await page.getByLabel('Ảnh QR kích hoạt').setInputFiles(await png(code.url));
  await page.getByRole('button', { name: 'Điền mã vào biểu mẫu' }).click();
  await page
    .locator('#unlock-movie')
    .getByRole('button', { name: 'Kích hoạt', exact: true })
    .click();
  await expect(page.getByRole('button', { name: 'Xem ngay', exact: true })).toBeVisible();
  expect((await db.activationCode.findUniqueOrThrow({ where: { id: code.id } })).uses).toBe(1);
  await page.goto('/activate');
  await page.getByLabel('Mã kích hoạt', { exact: true }).fill(code.code);
  await page.getByRole('button', { name: 'Kích hoạt', exact: true }).click();
  await expect(page.locator('.activate-card [role=alert]')).toBeVisible();
});

test('QR distinguishes Authenticator, rejects foreign links and opens real MFA enrollment', async ({
  page,
}) => {
  const { password, account, client } = await viewer(page);
  await page.goto('/activate');
  await page.getByRole('button', { name: 'Đọc QR mở khóa phim', exact: true }).click();
  await page
    .getByLabel('Ảnh QR kích hoạt')
    .setInputFiles(
      await png('otpauth://totp/ComNgon:fixture?secret=JBSWY3DPEHPK3PXP&issuer=ComNgon'),
    );
  await expect(
    page.getByRole('alert').filter({ hasText: 'Đây là QR Authenticator' }),
  ).toBeVisible();
  await page
    .getByLabel('Ảnh QR kích hoạt')
    .setInputFiles(await png('https://example.com/activate#code=COMNGON-foreign'));
  await expect(page.getByRole('alert').filter({ hasText: 'website ComNgon này' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Thiết lập Authenticator' }).click();
  await expect(page).toHaveURL(/\/account#account-mfa$/);
  await page.getByLabel('Mật khẩu hiện tại').fill(password);
  await page.getByRole('button', { name: 'Hiện QR Authenticator' }).click();
  await expect(page.getByAltText('QR đăng ký MFA riêng tư')).toBeVisible();
  const user = await db.user.findUniqueOrThrow({ where: { id: account.id } });
  await page
    .locator('#account-mfa')
    .getByLabel('Mã xác thực', { exact: true })
    .fill(authenticator.generate(unseal(user.totpPendingSecret!)));
  await page.getByRole('button', { name: 'Xác nhận MFA' }).click();
  await expect(
    page.getByText(
      'Đã bật Authenticator. Dùng mã trong ứng dụng khi đăng nhập; không cần quét QR lại.',
    ),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Hiện QR Authenticator' })).toHaveCount(0);
  const movies = await client.ok('/movies?limit=100');
  expect(movies.items.every((m: any) => m.access !== 'ACTIVE')).toBe(true);
});

test('Camera permission failure is actionable and image scanning remains available', async ({
  page,
}) => {
  await viewer(page);
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('Permission denied', 'NotAllowedError');
    };
  });
  await page.goto('/activate');
  await page.getByRole('button', { name: 'Đọc QR mở khóa phim', exact: true }).click();
  await page.getByRole('button', { name: 'Bật camera đọc QR' }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Chưa được cấp quyền camera' }),
  ).toBeVisible();
  await page.getByLabel('Ảnh QR kích hoạt').setInputFiles(await png('COMNGON-qr-file-fallback'));
  await expect(page.getByRole('button', { name: 'Điền mã vào biểu mẫu' })).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveCount(0);
});

test('QR images decode across all eight mask patterns without activating a code', async ({
  page,
}) => {
  await viewer(page);
  await page.goto('/activate');
  const value = 'http://localhost:3000/activate#code=COMNGON-qr-mask-regression-2026';
  await page.getByRole('button', { name: 'Đọc QR mở khóa phim', exact: true }).click();
  await page.getByLabel('Ảnh QR kích hoạt').setInputFiles({
    name: 'broken.png',
    mimeType: 'image/png',
    buffer: Buffer.from('not an image'),
  });
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Không tìm thấy QR');
  await page.getByRole('dialog').getByRole('button', { name: 'Đóng', exact: true }).click();
  for (const maskPattern of [0, 1, 2, 3, 4, 5, 6, 7] as const) {
    await test.step(`QR mask ${maskPattern}`, async () => {
      await page.getByRole('button', { name: 'Đọc QR mở khóa phim', exact: true }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Ảnh QR kích hoạt').setInputFiles({
        name: `mask-${maskPattern}.png`,
        mimeType: 'image/png',
        buffer: await QRCode.toBuffer(value, { width: 400, margin: 4, maskPattern }),
      });
      await expect(dialog.getByRole('button', { name: 'Điền mã vào biểu mẫu' })).toBeVisible();
      await dialog.getByRole('button', { name: 'Đóng', exact: true }).click();
      await expect(page.getByLabel('Mã kích hoạt', { exact: true })).toHaveValue('');
    });
  }
});

test('Fake camera starts once, survives rerenders and stops on close including delayed permission', async () => {
  const browser = await chromium.launch({
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  const context = await browser.newContext({
    permissions: ['camera'],
    baseURL: 'http://localhost:3000',
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await viewer(page);
    await page.addInitScript(() => {
      const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      (window as any).__qrStreams = [];
      (window as any).__qrCalls = 0;
      navigator.mediaDevices.getUserMedia = async (constraints) => {
        (window as any).__qrCalls++;
        if ((window as any).__qrDelay) await new Promise((r) => setTimeout(r, 1200));
        const stream = await original(constraints);
        (window as any).__qrStreams.push(stream);
        return stream;
      };
    });
    await page.goto('/activate');
    await page.getByRole('button', { name: 'Đọc QR mở khóa phim', exact: true }).click();
    expect(await page.evaluate(() => (window as any).__qrCalls)).toBe(0);
    await page.getByRole('button', { name: 'Bật camera đọc QR' }).click();
    await expect(
      page.getByText('Camera đang hoạt động. Đưa mã QR mở khóa phim vào khung.'),
    ).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    await expect(page.getByRole('dialog').getByRole('alert')).toHaveCount(0);
    expect(await page.evaluate(() => (window as any).__qrCalls)).toBe(1);
    await page.getByRole('dialog').getByRole('button', { name: 'Đóng', exact: true }).click();
    await expect
      .poll(() =>
        page.evaluate(() =>
          (window as any).__qrStreams.every((s: MediaStream) =>
            s.getTracks().every((t) => t.readyState === 'ended'),
          ),
        ),
      )
      .toBe(true);
    await page.getByRole('button', { name: 'Đọc QR mở khóa phim', exact: true }).click();
    await page.evaluate(() => ((window as any).__qrDelay = true));
    await page.getByRole('button', { name: 'Bật camera đọc QR' }).click();
    await expect.poll(() => page.evaluate(() => (window as any).__qrCalls)).toBe(2);
    await page.getByRole('dialog').getByRole('button', { name: 'Đóng', exact: true }).click();
    await expect.poll(() => page.evaluate(() => (window as any).__qrStreams.length)).toBe(2);
    await expect
      .poll(() =>
        page.evaluate(() =>
          (window as any).__qrStreams.every((s: MediaStream) =>
            s.getTracks().every((t) => t.readyState === 'ended'),
          ),
        ),
      )
      .toBe(true);
  } finally {
    await context.close();
    await browser.close();
  }
  expect(errors).toEqual([]);
});
