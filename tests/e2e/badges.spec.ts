import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('article author badges align, preserve order and respect an empty selection', async ({
  page,
}) => {
  let display_badges = ['level', 'verified', 'read1'];
  await page.route('**/rest/v1/catalog_author_profiles*', (route) =>
    route.fulfill({
      json: [
        {
          name: '王俊舾',
          username: 'test_author',
          level: 6,
          author_verified: true,
          display_badges,
        },
      ],
    }),
  );
  await page.goto('/articles/x_wanfangjie/');
  const byline = page.locator('.article-head .author-identity');
  await expect(byline.locator('.insignia')).toHaveText(['Ⅵ 长伴', '认证作者', '开卷']);
  const bounds = await byline.locator('.insignia').evaluateAll((marks) =>
    marks.map((mark) => {
      const { top, height } = mark.getBoundingClientRect();
      return { top, height };
    }),
  );
  expect(new Set(bounds.map((b) => b.top)).size).toBe(1);
  expect(bounds.every((b) => b.height === 22)).toBeTruthy();
  display_badges = [];
  await page.reload();
  await expect(byline.locator('a')).toHaveAttribute('href', /test_author/);
  await expect(byline.locator('.insignia')).toHaveCount(0);
});

test('guest try-on supports removal, filtering and keyboard dismissal without writing', async ({
  page,
}) => {
  let writes = 0;
  await page.route('**/rest/v1/rpc/save_badges', (route) => {
    writes++;
    return route.abort();
  });
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.goto('/me/rewards/');
    const trigger = page.getByRole('button', { name: '试戴徽标' });
    await trigger.click();
    const modal = page.locator('.badge-manager');
    await modal.locator('[data-choice=member]').click();
    await modal.locator('[data-choice=read3]').click();
    await modal.locator('[data-choice=like1]').click();
    await expect(modal.locator('.badge-preview button')).toHaveCount(3);
    await expect(modal.getByRole('status')).toContainText('最多展示三枚');
    await modal.getByRole('button', { name: '取下新书友' }).click();
    await modal.locator('[data-choice=like1]').click();
    await expect(modal.locator('.badge-preview button')).toHaveText(['Ⅰ 初识', '三两页', '会心']);
    await modal.locator('[data-filter=locked]').click();
    await expect(modal.locator('[data-choice]:visible')).toHaveCount(0);
    await expect(modal.locator('[data-badge=verified]')).toBeVisible();
    await expect(modal.locator('[data-badge-save]')).toBeHidden();
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations,
    ).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
  }
  expect(writes).toBe(0);
});
