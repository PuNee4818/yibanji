import { test, expect, type Page } from '@playwright/test';
import { loadEnv } from 'vite';
const service = new URL(loadEnv('production', process.cwd(), 'PUBLIC_').PUBLIC_SUPABASE_URL!);
const actor = { id: '00000000-0000-4000-8000-000000000014', role: 'authenticated' };
async function member(page: Page) {
  await page.addInitScript(
    ({ actor, key }) =>
      localStorage.setItem(
        key,
        JSON.stringify({
          access_token: 'mock',
          refresh_token: 'mock',
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: actor,
        }),
      ),
    { actor, key: 'sb-' + service.hostname.split('.')[0] + '-auth-token' },
  );
  await page.route(service.origin + '/**', (route) => {
    const api = new URL(route.request().url()).pathname.split('/').pop();
    return route.fulfill({
      json:
        api === 'profiles'
          ? { username: 'reader', display_name: '书友' }
          : api === 'user_progress'
            ? { level: 3 }
            : [],
    });
  });
}

test('inbox preserves pages across retry, read and unread filter changes', async ({ page }) => {
  await member(page);
  const items = Array.from({ length: 42 }, (_, index) => ({
    id: String(index),
    actor_count: 1,
    kind: 'reply',
    title: '在讨论中回复了你 · ' + (index + 1),
    href: '/community/',
    updated_at: new Date().toISOString(),
    read_at: null as string | null,
  }));
  let fail = true;
  await page.route(service.origin + '/rest/v1/notifications*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    const filtered = items.filter((n) => !params.has('read_at') || !n.read_at);
    if (route.request().method() === 'HEAD')
      return route.fulfill({ headers: { 'content-range': '*/' + filtered.length } });
    const start = Number(params.get('offset'));
    if (start && fail) {
      fail = false;
      return route.fulfill({ status: 400, json: { message: 'unavailable' } });
    }
    return route.fulfill({ json: filtered.slice(start, start + Number(params.get('limit'))) });
  });
  await page.route(service.origin + '/rest/v1/rpc/mark_notifications_read', (route) => {
    const ids = route.request().postDataJSON().p_ids;
    for (const n of items) if (!ids || ids.includes(n.id)) n.read_at = new Date().toISOString();
    return route.fulfill({ json: true });
  });
  await page.goto('/notifications/');
  const rows = page.locator('.notification-card');
  await expect(rows).toHaveCount(20);
  await page.locator('#notification-more').click();
  await expect(rows).toHaveCount(20);
  await page.locator('#notification-list .error-state button').click();
  await expect(rows).toHaveCount(40);
  await rows.nth(24).getByRole('button').click();
  await expect(rows.nth(24)).toHaveAttribute('data-unread', 'false');
  await expect(rows).toHaveCount(40);
  await page.locator('#unread-only').check();
  await expect(rows).toHaveCount(20);
  await rows.first().getByRole('button').click();
  await expect(rows).toHaveCount(19);
  await page.locator('#notification-more').click();
  await expect(rows).toHaveCount(39);
  await expect(rows.nth(19)).toHaveAttribute('data-id', '20');
  await page.locator('#read-all').click();
  await expect(rows).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('#unread-only')).not.toBeChecked();
  await expect(rows).toHaveCount(20);
});
test('topic links, sorts and browser history preserve the chosen stream', async ({ page }) => {
  await member(page);
  await page.route(service.origin + '/rest/v1/rpc/community_topics', (route) =>
    route.fulfill({
      json: [
        {
          id: 'sample',
          kind: 'post',
          status: 'visible',
          topic: '读书',
          title: '读到这里',
          content: '再读一遍',
          created_at: new Date().toISOString(),
          display_name: '书友',
          username: 'test',
          like_count: 0,
          reply_count: 0,
        },
      ],
    }),
  );
  await page.goto('/community/');
  await page.locator('.topic-link').click();
  await expect(page.locator('[data-feed-topic]')).toHaveValue('读书');
  await page.locator('[data-feed-tab=hot]').click();
  await expect(page).toHaveURL(/tab=hot&topic=/);
  await page.goBack();
  await expect(page.locator('[data-feed-tab=latest]')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('[data-feed-topic]')).toHaveValue('读书');
  await page.goto('/submissions/');
  await page.locator('#submission-genre').selectOption('essay');
  await page.locator('[data-feed-tab=popular]').click();
  await page.locator('[data-submission-reset]').click();
  await page.goBack();
  await expect(page.locator('#submission-genre')).toHaveValue('essay');
  await expect(page.locator('[data-feed-tab=popular]')).toHaveAttribute('aria-pressed', 'true');
});
test('post editor retains the reference and explains invalid input without submitting', async ({
  page,
}) => {
  await member(page);
  await page.goto('/community/new/');
  await page.locator('[data-post-submit]').click();
  await expect(page.locator('#title-error')).toBeVisible();
  await expect(page.locator('[name=title]')).toBeFocused();
  await page.locator('[name=title]').fill('阅读小记');
  await page.locator('#post-form textarea').fill('窗外下起了雪。');
  await page.locator('.reference-picker summary').click();
  await page.locator('#post-article').selectOption('a01');
  await page.reload();
  await expect(page.locator('[data-reference-label]')).toContainText('序言');
  await page.locator('[data-post-preview]').click();
  await expect(page.locator('#post-preview')).toContainText('窗外下起了雪');
  await expect(page.locator('#post-preview')).toContainText('序言');
});
test('scope, live typography preview and authentication modes match their controls', async ({
  page,
}) => {
  await page.goto('/search/?source=community&genre=essay');
  await expect(page.locator('main [data-search-genre]')).toBeHidden();
  await page.locator('main [data-clear-search]').click();
  await expect(page.locator('main [data-search-genre]')).toHaveValue('');
  await page.goto('/me/settings/');
  await page.getByLabel('正文字号').selectOption('24');
  await expect(page.locator('.sample-page .prose')).toHaveCSS('font-size', '24px');
  await page.goto('/auth/');
  await page.getByText('注册', { exact: true }).click();
  await expect(page.locator('[data-auth-forgot]')).toBeHidden();
  await expect(page.locator('.auth-terms')).toBeVisible();
  await expect(page.locator('[name=password]')).toHaveAttribute('autocomplete', 'new-password');
});

test('library filters retain local bookmarks and work across back and reload', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('yb_favs', '["a01"]'));
  await page.goto('/me/bookmarks/');
  await expect(page.locator('[data-book-count]')).toHaveText('1');
  await page.locator('[data-source-filter=submissions]').click();
  await expect(page.locator('#collection')).toBeHidden();
  await page.reload();
  await expect(page.locator('[data-source-filter=submissions]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.goBack();
  await expect(page.locator('[data-bookmark-item=a01]')).toBeVisible();
  await page.locator('[data-source-filter=works]').click();
  await expect(page.locator('#submissions')).toBeHidden();
  await page.goto('/me/writing/');
  await page.locator('[data-writing-tab=published]').click();
  await page.reload();
  await expect(page.locator('[data-writing-tab=published]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('catalog combines live titles with genre and restores counts', async ({ page }) => {
  await page.goto('/catalog/');
  await page.locator('[data-catalog-query]').fill('天花板');
  await expect(page.locator('.catalog-grid li:visible')).toHaveCount(1);
  await expect(page.locator('[data-section-count]:visible')).toHaveText('1 篇');
  await page.locator('[data-genre-filter=essay]').click();
  await expect(page.locator('[data-catalog-empty]')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.catalog-grid li:visible')).toHaveCount(1);
  await page.locator('[data-catalog-query]').fill('');
  await expect(page.locator('.catalog-grid li:visible')).toHaveCount(54);
});
