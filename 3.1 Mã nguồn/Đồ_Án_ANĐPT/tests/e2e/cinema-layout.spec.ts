import { test, expect } from '@playwright/test';

test('Header indicator follows hover, keyboard, routes, language and responsive resizing', async ({
  page,
}) => {
  await page.goto('/');
  const nav = page.locator('.cinema-nav');
  const aligned = async (name: string) => {
    await expect
      .poll(async () => {
        const link = await nav.getByRole('link', { name, exact: true }).boundingBox();
        const line = await nav.locator('.cinema-nav-indicator').boundingBox();
        return (
          !!link && !!line && Math.abs(link.x - line.x) < 1 && Math.abs(link.width - line.width) < 1
        );
      })
      .toBe(true);
  };
  await aligned('Trang chủ');
  await nav.getByRole('link', { name: 'Phim bộ', exact: true }).hover();
  await aligned('Phim bộ');
  await expect(nav.getByRole('link', { name: 'Trang chủ', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await page.mouse.move(5, 200);
  await aligned('Trang chủ');
  await nav.getByRole('link', { name: 'Khám phá', exact: true }).focus();
  await page.keyboard.press('Tab');
  await aligned('Phim bộ');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/kind=SERIES/);
  await expect(nav.getByRole('link', { name: 'Phim bộ', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await page.getByRole('button', { name: 'Switch to English', exact: true }).click();
  await aligned('Series');
  await page.setViewportSize({ width: 768, height: 900 });
  await expect(nav).not.toBeVisible();
  await page.setViewportSize({ width: 1878, height: 982 });
  await aligned('Series');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(nav.locator('.cinema-nav-indicator')).toHaveCSS('transition-duration', '0s');
  await nav.getByRole('link', { name: 'Film', exact: true }).click();
  await page.mouse.move(5, 200);
  await aligned('Film');
  await page.goBack();
  await aligned('Series');
  await page.getByRole('button', { name: 'Switch to light mode', exact: true }).click();
  await page.screenshot({ path: 'docs/evidence/header-balanced-desktop.png' });
});

test('Cinema navigation keeps film type, genre and sorting correct across links, reload and back', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('.hero h1')).toBeVisible();
  await expect(page.locator('.right-rail')).toHaveCount(0);
  const title = await page.locator('.hero h1').innerText();
  await page.getByRole('button', { name: 'Phim tiếp theo', exact: true }).click();
  await expect(page.locator('.hero h1')).not.toHaveText(title);
  await page.getByRole('button', { name: 'Phim trước', exact: true }).click();
  await expect(page.locator('.hero h1')).toHaveText(title);
  await page.locator('.cinema-nav').getByRole('link', { name: 'Phim bộ', exact: true }).click();
  await expect(page.getByLabel('Loại phim', { exact: true })).toHaveValue('SERIES');
  await page.locator('.cinema-nav').getByRole('link', { name: 'Phim lẻ', exact: true }).click();
  await expect(page.getByLabel('Loại phim', { exact: true })).toHaveValue('MOVIE');
  await page.reload();
  await expect(page.getByLabel('Loại phim', { exact: true })).toHaveValue('MOVIE');
  await page.goBack();
  await expect(page.getByLabel('Loại phim', { exact: true })).toHaveValue('SERIES');
  await page.goto('/');
  const genre = await page.locator('.genre-tile span').first().innerText();
  await page.locator('.genre-tile').first().click();
  await expect(page.locator('.filters .chip.active')).toHaveText(genre);
  await expect(page.locator('.explore-grid .movie-card').first()).toBeVisible();
  await page.getByLabel('Sắp xếp', { exact: true }).selectOption('new');
  await expect(page).toHaveURL(/sort=new/);
  await expect(page.getByLabel('Sắp xếp', { exact: true })).toHaveValue('new');
  await page.reload();
  await expect(page.getByLabel('Sắp xếp', { exact: true })).toHaveValue('new');
  await expect(page.locator('.filters .chip.active')).toHaveText(genre);
  expect(errors).toEqual([]);
});

test('Cinema layout fits narrow phones and tablet with working menu and genre navigation', async ({
  page,
}) => {
  for (const width of [360, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.locator('.hero h1')).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBeTruthy();
    await page.getByRole('button', { name: 'Mở menu', exact: true }).click();
    await expect(page.locator('#viewer-menu')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#viewer-menu')).not.toBeVisible();
    await expect(page.getByLabel('Tìm kiếm phim', { exact: true })).toBeVisible();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'docs/evidence/user-mobile.png', fullPage: true });
  await page.setViewportSize({ width: 1512, height: 982 });
  await page.screenshot({ path: 'docs/evidence/user-desktop.png', fullPage: true });
});
