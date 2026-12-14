import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { loadEnv } from 'vite';
const url = new URL(loadEnv('production', process.cwd(), 'PUBLIC_').PUBLIC_SUPABASE_URL!);
const path = '/admin/moderation/';
const id = '00000000-0000-4000-8000-000000000123';
const member = {
  id,
  username: 'reader_' + id.replaceAll('-', ''),
  display_name: '新书友',
  status: 'normal',
  created_at: '2026-12-14T09:15:08Z',
  updated_at: '2026-12-14T09:15:08Z',
  level: 1,
  exp: 0,
  egg_balance: 4,
  following_count: 2,
  follower_count: 3,
  post_count: 0,
  comment_count: 2,
  works: 0,
  author_verified: false,
  is_admin: false,
};
const people = [
  member,
  ...['秋水', '迟暮', '星野', '夜航船', '金色麦田', '南岛'].map((name, i) => ({
    ...member,
    id: 'other-' + i,
    display_name: name,
    username: 'member_' + i,
    author_verified: i === 1,
    level: i + 1,
    is_admin: i === 3,
    post_count: i + 1,
    status: i === 2 ? 'restricted' : 'normal',
    created_at: '2026-12-0' + (9 - i) + 'T04:02:25Z',
  })),
];
const report = {
  id: 'report-one',
  status: 'pending',
  created_at: member.created_at,
  reporter: '星野 · @member_2',
  target_kind: 'community_post',
  target_id: 'post-id',
  reason: '怀疑文章包含重复广告',
  subject: {
    ...member,
    id: 'post-id',
    kind: 'post',
    content: '<img src=x onerror=alert(1)>',
    title: '一段文字',
    status: 'visible',
    user_id: id,
    like_count: 3,
    reply_count: 4,
  },
};
const stats = { users: 23, today: 1, pending: 1, posts: 42, comments: 107 };
async function session(page: Page, isAdmin = true) {
  await page.addInitScript(
    (key) =>
      localStorage.setItem(
        key,
        JSON.stringify({
          access_token: 'mock',
          refresh_token: 'mock',
          expires_at: Date.now() / 1000 + 3600,
          user: { id: 'admin', role: 'authenticated' },
        }),
      ),
    'sb-' + url.hostname.split('.')[0] + '-auth-token',
  );
  const writes: { rpc: string; args: Record<string, unknown> }[] = [];
  await page.route(url.origin + '/**', async (route) => {
    const req = route.request(),
      name = new URL(req.url()).pathname.split('/').pop()!;
    if (name === 'account_capabilities') return route.fulfill({ json: { is_admin: isAdmin } });
    if (name === 'profiles') return route.fulfill({ json: people[4] });
    if (name === 'user_progress') return route.fulfill({ json: { level: 4 } });
    if (name === 'admin_workspace') {
      const { p_query: q, p_page: p, p_tab: t, p_filter: f } = req.postDataJSON();
      const rows =
        t === 'users'
          ? p
            ? [people[3]]
            : q || f
              ? [member]
              : people
          : t === 'pending'
            ? [report]
            : [];
      return route.fulfill({
        json: { stats, rows, total: t === 'users' && !q && !f ? stats.users : rows.length },
      });
    }
    if (['moderate', 'admin_verify_profile', 'admin_adjust_economy'].includes(name))
      writes.push({ rpc: name, args: req.postDataJSON() });
    return route.fulfill({ json: [] });
  });
  return writes;
}
test('guest and non-admin cannot open the workspace', async ({ page }) => {
  await page.goto(path);
  await expect(page.locator('#desk-login')).toBeVisible();
  await session(page, false);
  await page.reload();
  await expect(page.locator('#admin-status')).toContainText('仅对社区管理员开放');
  await expect(page.locator('#admin-panel')).toBeHidden();
});
test('related records retain the original search and protect administrators', async ({ page }) => {
  await session(page);
  await page.goto(path);
  await page.locator('.desk-record').filter({ hasText: '夜航船' }).click();
  await expect(page.getByLabel('管理操作').locator('option[value="suspended"]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByLabel('筛选记录').selectOption('today');
  await page.getByLabel('时间排序').selectOption('old');
  await page.getByLabel('搜索记录').fill('新书友');
  await page.locator('.desk-record').click();
  await page.getByText('查评论', { exact: true }).click();
  await expect(page.getByLabel('搜索记录')).toHaveValue(id);
  await page.locator('#desk-back').click();
  await expect(page.getByLabel('搜索记录')).toHaveValue('新书友');
  await expect(page.getByLabel('筛选记录')).toHaveValue('today');
  await expect(page.getByLabel('时间排序')).toHaveValue('old');
});
test('find an account, inspect details, and verify the selected identity after review', async ({
  page,
}, info) => {
  const writes = await session(page);
  await page.goto(path);
  const rows = page.locator('.desk-record');
  await expect(rows).toHaveCount(7);
  await page.screenshot({ path: info.outputPath('workspace.png') });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const axe = async () =>
    new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect((await axe()).violations).toEqual([]);
  await page.locator('#desk-next').click();
  await expect(page.locator('#desk-page')).toContainText('2 / 2');
  await page.locator('#desk-prev').click();
  await expect(rows).toHaveCount(7);
  await page.getByLabel('搜索记录').fill('@' + member.username);
  await expect(rows).toHaveCount(1);
  await rows.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(id);
  await expect(dialog).toContainText('2026-12-14 17:15:08');
  await page.screenshot({ path: info.outputPath('details.png') });
  expect(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true);
  expect((await axe()).violations).toEqual([]);
  await page.getByLabel('管理操作').selectOption('verify');
  await page.getByLabel('关联文集署名').selectOption({ index: 1 });
  await page.getByLabel('处理原因').fill('已核对作者认证依据');
  await page.getByText('核对操作', { exact: true }).click();
  expect(writes).toHaveLength(0);
  await expect(page.locator('#desk-review')).toContainText(member.username);
  await page.locator('#desk-commit').click();
  await expect(dialog).toBeHidden();
  expect(writes).toMatchObject([
    {
      rpc: 'admin_verify_profile',
      args: {
        p_id: id,
        p_username: member.username,
        p_verified: true,
        p_author: expect.any(String),
      },
    },
  ]);
});
test('validates deductions and reuses the key after a failed request', async ({ page }) => {
  const writes = await session(page);
  let firstKey = '';
  await page.route('**/rpc/admin_adjust_economy', async (route) => {
    if (firstKey) return route.fallback();
    firstKey = route.request().postDataJSON().p_key;
    await route.fulfill({ status: 500, json: { message: 'mock failure' } });
  });
  await page.goto(path);
  await page.locator('.desk-record').first().click();
  await page.getByLabel('管理操作').selectOption('adjust');
  await page.getByLabel('臭鸡蛋增减').fill('-5');
  await page.getByLabel('处理原因').fill('调整记录测试依据');
  await page.getByText('核对操作', { exact: true }).click();
  await expect(page.locator('#desk-error')).toContainText('低于零');
  await page.getByLabel('臭鸡蛋增减').fill('-3');
  await page.getByText('核对操作', { exact: true }).click();
  await page.locator('#desk-commit').click();
  await expect(page.locator('#desk-error')).not.toBeEmpty();
  await page.locator('#desk-commit').click();
  await expect(page.locator('#desk-detail')).toBeHidden();
  expect(writes).toMatchObject([
    { rpc: 'admin_adjust_economy', args: { p_key: firstKey, p_user: id, p_eggs: -3 } },
  ]);
});
test('moderates the reported object and preserves the report ID', async ({ page }) => {
  const writes = await session(page);
  await page.goto(path);
  await page.locator('[data-metric=pending]').click();
  await page.locator('.desk-record').click();
  await expect(page.locator('#desk-info')).toContainText(report.subject.content);
  await expect(page.locator('#desk-info img')).toHaveCount(0);
  await page.locator('#desk-jump').click();
  await expect(page.getByLabel('管理操作')).toBeFocused();
  await page.getByLabel('管理操作').selectOption('hidden');
  await page.getByLabel('处理原因').fill('重复广告已核实');
  await page.getByText('核对操作', { exact: true }).click();
  await page.locator('#desk-edit').click();
  expect(writes).toHaveLength(0);
  await page.getByText('核对操作', { exact: true }).click();
  await page.locator('#desk-commit').click();
  await expect(page.locator('#desk-detail')).toBeHidden();
  expect(writes).toMatchObject([
    {
      rpc: 'moderate',
      args: {
        p_id: report.target_id,
        p_report: report.id,
        p_kind: report.target_kind,
        p_action: 'hidden',
      },
    },
  ]);
});
test('falls back only for a missing RPC and clears private results after a denial', async ({
  page,
}) => {
  await session(page);
  await page.route('**/rpc/admin_workspace', (route) =>
    route.fulfill({ status: 404, json: { code: 'PGRST202', message: 'missing' } }),
  );
  await page.route('**/rpc/moderation_queue', (route) => route.fulfill({ json: [member] }));
  await page.route('**/profile_summaries?*', (route) => route.fulfill({ json: [member] }));
  await page.route('**/user_progress?*', (route) => route.fulfill({ json: [member] }));
  await page.goto(path);
  await expect(page.locator('#desk-legacy')).toBeVisible();
  await expect(page.locator('.desk-record')).toHaveCount(1);
  await page.route('**/rpc/admin_workspace', (route) =>
    route.fulfill({ status: 403, json: { code: '42501', message: 'ADMIN_REQUIRED' } }),
  );
  await page.locator('#desk-refresh').click();
  await expect(page.locator('#admin-panel')).toBeHidden();
  await expect(page.locator('.desk-record')).toHaveCount(0);
});
