import { test, expect } from '@playwright/test';

test('each pick has a matching illustration and a complete shuffled reading cycle', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const current = page.locator('#pick-stage .pick:not([inert])');
  const next = page.getByRole('button', { name: '下一篇选读' });
  await next.scrollIntoViewIfNeeded();
  const opener = await current.getAttribute('id');
  const seen = new Set();
  for (let i = 0; i < 19; i++) {
    const id = (await current.getAttribute('id'))!.slice(5);
    seen.add(id);
    await expect(current.locator('img')).toHaveAttribute('src', '/covers/' + id + '.webp');
    await expect(current.locator('h3 a')).toHaveAttribute('href', '/articles/' + id + '/');
    await expect
      .poll(() => current.locator('img').evaluate((img) => (img as HTMLImageElement).naturalWidth))
      .toBeGreaterThan(500);
    await expect(current.locator('.pick__excerpt')).not.toHaveText('…');
    await next.click();
  }
  expect([...seen].sort()).toEqual([
    'a03',
    'a10',
    'a11',
    'a12',
    'a24',
    'a25',
    'a26',
    'a28',
    'a30',
    'a31',
    'a33',
    'a35',
    'postscript',
    'tianhuaban',
    'x_gangchengdong',
    'x_gouyade',
    'x_jia',
    'x_pusa',
    'x_wanfangjie',
  ]);
  await expect(current).toHaveAttribute('id', opener!);
  await page.evaluate(() => document.dispatchEvent(new Event('reader-signed-in')));
  await expect(current).not.toHaveAttribute('id', opener!);
  await expect(page.locator('[data-current-pick]')).toHaveText('01');
  await page.getByRole('button', { name: '上一篇选读' }).click();
  await expect(page.locator('[data-current-pick]')).toHaveText('19');
});

test('engraving follows pointer over the header without resetting on exit', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'touch uses scroll movement');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const stroke = page.locator('.fold-ink path').first();
  const ink = page.locator('.fold-ink');
  const canvas = ink.locator('canvas');
  const accelerated = await page.evaluate(
    () =>
      !!document
        .createElement('canvas')
        .getContext('webgl2', { failIfMajorPerformanceCaveat: true }),
  );
  if (accelerated) {
    await expect(canvas).toBeVisible();
    await expect(stroke).toBeHidden();
  }
  await page.locator('[data-step="1"]').waitFor({ state: 'visible' });
  const origin = await stroke.getAttribute('d');
  await page.mouse.move(120, 20);
  await expect
    .poll(() => ink.evaluate((node) => (node as HTMLElement).style.transform))
    .toMatch(/^translate3d\(-/);
  await page.mouse.move(990, 300);
  await page.mouse.move(990, 28);
  await expect
    .poll(() =>
      page.locator('.fold-back').evaluate((node) => (node as HTMLElement).style.transform),
    )
    .toMatch(/^translate3d\(-/);
  await expect(page.locator('.fold-front')).toHaveAttribute('style', /translate3d\(\d/);
  await expect(stroke).toHaveAttribute('d', origin!);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(ink).toHaveCSS('transform', 'none');
  await expect(canvas).toBeHidden();
  await expect(stroke).toBeVisible();
  if (accelerated) {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(canvas).toBeVisible();
  }
});

test('narrow reader tucks the shared controls away while reading and restores them on reverse', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'narrow screen behavior');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/articles/tianhuaban/1/');
  const rail = page.locator('.reader-rail');
  const settings = page.locator('.settings-trigger');
  await expect(rail).toBeInViewport();
  await page.evaluate(() => scrollTo({ top: 900, behavior: 'instant' }));
  await expect(rail).not.toBeInViewport();
  await expect(settings).not.toBeInViewport();
  await page.evaluate(() => scrollTo({ top: 780, behavior: 'instant' }));
  await expect(rail).toBeInViewport();
  await expect(settings).toBeInViewport();
});

test('filter remembers its place and illustration links open the same plate', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#selections');
  const filters = page.locator('.selected__switch');
  await filters.getByText('短篇小说').click();
  const current = page.locator('#pick-stage .pick:not([inert])');
  await page.getByRole('button', { name: '选读《菩萨低眉》' }).click();
  await expect(current).toHaveAttribute('id', 'pick-x_pusa');
  await filters.getByText('长篇小说').click();
  await expect(page.getByRole('button', { name: '下一篇选读' })).toBeDisabled();
  await filters.getByText('短篇小说').click();
  await expect(current).toHaveAttribute('id', 'pick-x_pusa');
  await page.getByRole('button', { name: '下一篇选读' }).click();
  await expect(current).toHaveAttribute('data-genre', 'story');
  await page.getByRole('button', { name: '上一篇选读' }).click();
  await current.locator('.read-link').click();
  await page.locator('.article-plate').click();
  const viewer = page.locator('.plate-viewer');
  await expect(viewer).toBeVisible();
  await expect(viewer.locator('img')).toHaveAttribute('src', '/covers/x_pusa.webp');
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
});
test('reader restores archived art and avoids repeating a novel plate', async ({ page }) => {
  for (const id of ['a09', 'a13', 'a34', 'tianhuaban/1']) {
    await page.goto('/articles/' + id + '/');
    await expect(page.locator('.article-plate img')).toHaveAttribute(
      'src',
      '/covers/' + id.split('/')[0] + '.webp',
    );
  }
  await page.goto('/articles/tianhuaban/2/');
  await expect(page.locator('.article-plate')).toHaveCount(0);
});
