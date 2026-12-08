import { test, expect, type BrowserContext } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { adminClient, Client } from '../helpers';

async function adminContext(context: BrowserContext) {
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
  return admin;
}

test('DRM explains real data, runs actual decryption proof and exports only public evidence', async ({
  page,
  context,
}) => {
  const admin = await adminContext(context);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const metadata = await admin.ok('/admin/drm');
  expect(JSON.stringify(metadata)).not.toMatch(/encryptedKey|masterKey|passwordHash|totpSecret/);
  await page.goto('http://localhost:3001/drm');
  await page
    .getByText('Tra cứu nâng cao: kho DRM, số liệu và nhật ký license', { exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'DRM hoạt động ở đâu?' })).toBeVisible();
  await expect(page.locator('.drm-proof-case').getByText('Chưa kiểm chứng')).toHaveCount(3);
  const ready = metadata.keys.filter(
    (key: any) => !key.asset.episode.movie.deletedAt && key.asset.status === 'READY',
  ).length;
  await expect(page.locator('.drm-metrics > div').first().locator('strong')).toContainText(
    String(ready),
  );
  const proofResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith('/admin/drm/proof') && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Chạy kiểm chứng', exact: true }).click();
  const response = await proofResponse;
  expect(response.ok()).toBeTruthy();
  const proof = await response.json();
  expect(proof).toMatchObject({
    passed: true,
    noKeyRejected: true,
    wrongKeyRejected: true,
    correctKeyDecoded: true,
  });
  await expect(page.getByText('Đạt 3/3 phép thử', { exact: true })).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Tải kết quả kiểm chứng' }).click();
  const download = await downloadPromise;
  const exported = JSON.parse(await readFile((await download.path())!, 'utf8'));
  expect(Object.keys(exported).sort()).toEqual(
    [
      'episodeId',
      'movieTitle',
      'episodeTitle',
      'executedAt',
      'cipher',
      'scope',
      'noKeyRejected',
      'wrongKeyRejected',
      'correctKeyDecoded',
      'passed',
    ].sort(),
  );
  const { frame, ...summary } = proof;
  expect(frame).toMatch(/^data:image\/jpeg;base64,/);
  expect(exported).toEqual(summary);
  await mkdir('docs/evidence', { recursive: true });
  await writeFile('docs/evidence/drm-center-proof.json', JSON.stringify(exported, null, 2));
  await page.locator('.drm-proof').screenshot({ path: 'docs/evidence/drm-proof-screen.png' });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: 'docs/evidence/drm-center-desktop.png', fullPage: true });
  for (const width of [390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    if (width === 390) {
      await expect
        .poll(() =>
          page
            .locator('.admin-sidebar')
            .evaluate((element) => element.getBoundingClientRect().right),
        )
        .toBeLessThanOrEqual(0);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBeTruthy();
    await expect(page.getByRole('button', { name: 'Chạy kiểm chứng', exact: true })).toBeEnabled();
    if (width === 390)
      await page.screenshot({ path: 'docs/evidence/drm-center-mobile.png', fullPage: true });
  }
  const options = await page
    .getByLabel('Tập phim trình diễn DRM', { exact: true })
    .locator('option')
    .all();
  expect(options.length).toBeGreaterThan(1);
  await page.getByLabel('Tập phim trình diễn DRM', { exact: true }).selectOption({ index: 1 });
  await expect(page.getByText('Đạt 3/3 phép thử', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tải kết quả kiểm chứng' })).toHaveCount(0);
  await expect(page.locator('.drm-proof-case').getByText('Chưa kiểm chứng')).toHaveCount(3);
  await page.setViewportSize({ width: 1512, height: 982 });
  await page.getByLabel('Tìm kiếm quản trị').fill('Bí mật dưới biển');
  await expect(page.locator('.drm-inventory tbody tr')).toHaveCount(1);
  await page
    .locator('.drm-inventory')
    .getByRole('button', { name: 'Phát thử', exact: true })
    .click();
  await expect
    .poll(() => page.locator('video').evaluate((video: HTMLVideoElement) => video.readyState), {
      timeout: 45000,
    })
    .toBeGreaterThanOrEqual(2);
  expect(errors).toEqual([]);
});

test('DRM proof failures and empty catalog never appear as successful evidence', async ({
  page,
  context,
}) => {
  await adminContext(context);
  await page.route('**/api/v1/admin/drm/proof', (route) =>
    route.fulfill({ status: 500, contentType: 'text/plain', body: 'Internal Server Error' }),
  );
  await page.goto('http://localhost:3001/drm');
  await page
    .getByText('Tra cứu nâng cao: kho DRM, số liệu và nhật ký license', { exact: true })
    .click();
  await page.getByRole('button', { name: 'Chạy kiểm chứng', exact: true }).click();
  await expect(page.locator('.drm-proof [role="alert"]')).toContainText('Không nhận được phản hồi');
  await expect(page.getByText('Đạt 3/3 phép thử', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tải kết quả kiểm chứng' })).toHaveCount(0);
  await page.route('**/api/v1/admin/drm', (route) =>
    route.fulfill({ json: { keys: [], logs: [] } }),
  );
  await page.reload();
  await page
    .getByText('Tra cứu nâng cao: kho DRM, số liệu và nhật ký license', { exact: true })
    .click();
  await expect(page.getByRole('button', { name: 'Chạy kiểm chứng', exact: true })).toHaveCount(0);
  await expect(page.getByText('Chưa có yêu cầu license.', { exact: false })).toBeVisible();
  await expect(page.locator('.drm-metrics > div').first().locator('strong')).toContainText('0');
});

test('DRM metadata and proof still require admin authentication', async () => {
  const anonymous = new Client('http://localhost:3001');
  expect((await anonymous.request('/admin/drm')).status).toBe(401);
  expect(
    (
      await anonymous.request('/admin/drm/proof', {
        episodeId: '00000000-0000-4000-8000-000000000000',
      })
    ).status,
  ).toBe(401);
});
