import { expect, test } from '@playwright/test';

test('issue links, selections and all volumes work in normal document flow', async ({ page }) => {
  await page.goto('/');
  const chapters = page.getByRole('navigation', { name: '首页章节' });
  await chapters.getByRole('link', { name: /篇目选读/ }).click();
  await expect(page.locator('#selections h2')).toBeInViewport();
  const fiction = page.getByRole('button', { name: '长篇小说', exact: true });
  await fiction.click();
  await expect(fiction).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('link', { name: '读第一章' })).toHaveAttribute(
    'href',
    '/articles/tianhuaban/1/',
  );
  const height = await page.locator('#selections').evaluate((el) => el.clientHeight);
  await page.getByRole('button', { name: '散文', exact: true }).click();
  await expect(page.getByRole('link', { name: '阅读全文' })).toHaveAttribute(
    'href',
    /^\/articles\/(x_gangchengdong|a03|postscript)\/$/,
  );
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('button', { name: '诗歌', exact: true })).toBeFocused();
  await expect(page.getByRole('link', { name: '阅读全文' })).toHaveAttribute(
    'href',
    /^\/articles\/(a10|a11|a12|x_wanfangjie)\/$/,
  );
  expect(await page.locator('#selections').evaluate((el) => el.clientHeight)).toBe(height);
  await expect(page.locator('.volume')).toHaveCount(9);
  await page.locator('.volume').filter({ hasText: '故园' }).click();
  await expect(page).toHaveURL(/catalog\/#c2$/);
  await expect(page.locator('#c2 h2')).toBeInViewport();
  await expect
    .poll(() =>
      page
        .locator('#c2 h2')
        .evaluate(
          (el) =>
            el.getBoundingClientRect().top >=
            document.querySelector('header')!.getBoundingClientRect().bottom,
        ),
    )
    .toBe(true);
});

test('the cover selects a real article and the reader can return to it', async ({ page }) => {
  await page.goto('/');
  const random = page.getByRole('link', { name: '随机一篇' });
  const path = await random.getAttribute('href');
  expect(path).toMatch(/^\/articles\/[a-z_0-9]+\/(1\/)?$/);
  await random.click();
  await expect.poll(() => new URL(page.url()).pathname).toBe(path);
  await expect(page.locator('.article-head h1')).toBeVisible();
  await page.locator('.site-header .brand').click();
  await expect(page.getByRole('link', { name: '继续阅读' })).toHaveAttribute(
    'href',
    path + '?resume=1',
  );
});

test('scroll animation survives the production build and respects motion preferences', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const art = page.locator('.cover-engraving');
  const initial = await art.evaluate((el) => getComputedStyle(el).transform);
  await page.evaluate(() => scrollTo({ top: 330, behavior: 'instant' }));
  if (await page.evaluate(() => CSS.supports('animation-timeline: view()'))) {
    await expect.poll(() => art.evaluate((el) => getComputedStyle(el).transform)).not.toBe(initial);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(art).toHaveCSS('transform', 'none');
});

test('unavailable discussions can be retried without losing a selected work', async ({ page }) => {
  let calls = 0;
  await page.route('**/rest/v1/rpc/community_topics', (route) =>
    ++calls === 1
      ? route.abort()
      : route.fulfill({
          json: [{ kind: 'post', id: 'fixture', title: '读后随笔', display_name: '同窗' }],
        }),
  );
  await page.route('**/rest/v1/rpc/submission_feed', (route) => route.fulfill({ json: [] }));
  await page.goto('/');
  await page.getByRole('button', { name: '诗歌', exact: true }).click();
  const feed = page.locator('[data-recent-discussions]');
  await feed.getByRole('button', { name: '重试' }).click();
  await expect(feed.getByRole('link')).toHaveAttribute('href', '/community/posts/fixture/');
  await expect(page.getByRole('button', { name: '诗歌', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('shelf previews support keys, direct reading and the final volume', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#volumes');
  const books = page.locator('.volume');
  const active = page.locator('.shelf__preview:visible');
  await books.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(books.nth(1)).toBeFocused();
  await expect(active).toContainText('管中赋');
  await page.keyboard.press('ArrowDown');
  await expect(active.locator('.shelf__works a').first()).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('End');
  await expect(active).toContainText('后记');
  await expect(page.getByRole('button', { name: '下一卷' })).toBeDisabled();
  await page.getByRole('button', { name: '上一卷' }).click();
  await expect(active.locator('.shelf__open')).toHaveAttribute('href', '/catalog/#c7');
  await active.locator('.shelf__works a').first().click();
  await expect(page.locator('h1').first()).toContainText('剪刀');
});
