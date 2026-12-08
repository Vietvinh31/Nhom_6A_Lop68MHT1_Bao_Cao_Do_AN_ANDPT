import { test, expect } from '@playwright/test';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { adminClient, Client } from '../helpers';
import { db } from '../../packages/database/client';
import { getObject } from '../../packages/config/storage';
test('Artwork chooser and drag-drop persist real images; invalid uploads and unauthorized writes are rejected', async ({
  page,
}) => {
  test.setTimeout(120000);
  const admin = await adminClient();
  const [name, ...v] = admin.cookie.split('=');
  await page.context().addCookies([{ name, value: v.join('='), domain: 'localhost', path: '/' }]);
  const png = await sharp({
    create: { width: 120, height: 180, channels: 3, background: '#f08b35' },
  })
    .png()
    .toBuffer();
  const banner = await sharp({
    create: { width: 320, height: 180, channels: 3, background: '#257e89' },
  })
    .jpeg()
    .toBuffer();
  const send = async (
    bytes: Buffer,
    mime = 'image/png',
    cookie = admin.cookie,
    csrf = admin.csrf,
  ) => {
    const form = new FormData();
    form.append('image', new Blob([new Uint8Array(bytes)], { type: mime }), 'fixture.png');
    return fetch('http://localhost:3001/api/v1/admin/artwork', {
      method: 'POST',
      headers: { Origin: 'http://localhost:3001', Cookie: cookie, 'X-CSRF-Token': csrf },
      body: form,
    });
  };
  expect((await send(png, 'image/png', '', '')).status).toBe(401);
  expect((await send(png, 'image/png', admin.cookie, 'bad')).status).toBe(403);
  const viewer = new Client(),
    email = randomUUID() + '@example.test',
    password = randomUUID();
  await viewer.ok('/auth/register', { email, password, name: 'Artwork security fixture' });
  await viewer.ok('/auth/login', { email, password });
  expect(
    (
      await send(
        png,
        'image/png',
        viewer.cookie.replace('cn_session=', 'cn_admin_session='),
        viewer.csrf,
      )
    ).status,
  ).toBe(403);
  expect(
    (
      await send(
        Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
      )
    ).status,
  ).toBe(400);
  expect((await send(Buffer.alloc(5 * 1024 * 1024 + 1))).status).toBe(413);
  await page.goto('http://localhost:3001/movies');
  await page.getByRole('button', { name: 'Thêm phim', exact: true }).click();
  await page
    .getByLabel('Tên phim', { exact: true })
    .fill('Ảnh tải từ máy ' + randomUUID().slice(0, 8));
  await page
    .getByLabel('Nội dung giới thiệu', { exact: true })
    .fill('Phim kiểm thử lưu ảnh riêng từ máy tính.');
  await page.getByLabel('Dùng ảnh riêng', { exact: true }).check();
  const posterInput = page.getByLabel('Chọn Ảnh bìa dọc (poster)', { exact: true });
  await posterInput.setInputFiles({
    name: 'invalid.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('invalid'),
  });
  await expect(page.getByRole('alert')).toContainText('JPG');
  await posterInput.setInputFiles({ name: 'poster.png', mimeType: 'image/png', buffer: png });
  const data = await page.evaluateHandle(
    ({ base64 }) => {
      const dt = new DataTransfer();
      dt.items.add(
        new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], 'banner.jpg', {
          type: 'image/jpeg',
        }),
      );
      return dt;
    },
    { base64: banner.toString('base64') },
  );
  await page
    .locator('.artwork-drop.artwork-landscape')
    .dispatchEvent('drop', { dataTransfer: data });
  await expect(page.getByAltText('Xem trước Ảnh bìa dọc (poster)')).toBeVisible();
  await expect(page.getByAltText('Xem trước Ảnh nền ngang (banner)')).toBeVisible();
  await page
    .locator('.artwork-grid')
    .screenshot({ path: 'docs/evidence/artwork-upload-preview.png' });
  const response = page.waitForResponse(
    (r) => r.url().endsWith('/admin/movies') && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Tạo phim', exact: true }).click();
  const created = await (await response).json();
  expect(created.id).toBeTruthy();
  try {
    const movie = await db.movie.findUniqueOrThrow({ where: { id: created.id } });
    for (const url of [movie.poster, movie.backdrop]) {
      expect(url).toMatch(/^\/api\/v1\/artwork\/[a-f0-9-]+\.webp$/);
      const publicImage = await fetch('http://localhost:3000' + url);
      expect(publicImage.status).toBe(200);
      expect(publicImage.headers.get('content-type')).toContain('image/webp');
      const stored = await getObject('artwork/' + url.split('/').pop());
      const meta = await sharp(stored).metadata();
      expect(meta.format).toBe('webp');
      expect(meta.exif).toBeUndefined();
    }
    await page.reload();
    await page.getByRole('button', { name: 'Sửa ' + movie.title, exact: true }).click();
    await expect(page.getByAltText('Xem trước Ảnh bìa dọc (poster)')).toHaveAttribute(
      'src',
      movie.poster,
    );
    await expect(page.getByAltText('Xem trước Ảnh nền ngang (banner)')).toHaveAttribute(
      'src',
      movie.backdrop,
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.artwork-grid').scrollIntoViewIfNeeded();
    expect(await page.locator('.modal').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    await page.locator('.modal').screenshot({ path: 'docs/evidence/artwork-upload-mobile.png' });
  } finally {
    await db.movie.update({
      where: { id: created.id },
      data: { deletedAt: new Date(), published: false },
    });
  }
});
