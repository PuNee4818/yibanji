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
  for (let i = 0; i < 9; i++) {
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
    'a10',
    'a24',
    'a28',
    'a30',
    'a35',
    'tianhuaban',
    'x_gangchengdong',
    'x_gouyade',
    'x_wanfangjie',
  ]);
  await expect(current).toHaveAttribute('id', opener!);
  await page.evaluate(() => document.dispatchEvent(new Event('reader-signed-in')));
  await expect(current).not.toHaveAttribute('id', opener!);
  await expect(page.locator('[data-current-pick]')).toHaveText('01');
  await page.getByRole('button', { name: '上一篇选读' }).click();
  await expect(page.locator('[data-current-pick]')).toHaveText('09');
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
  await expect(stroke).toHaveAttribute('d', origin!);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(ink).toHaveCSS('transform', 'none');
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
