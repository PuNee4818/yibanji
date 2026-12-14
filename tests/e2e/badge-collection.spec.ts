import { test, expect } from '@playwright/test';
import { loadEnv } from 'vite';

const url = new URL(loadEnv('production', process.cwd(), 'PUBLIC_').PUBLIC_SUPABASE_URL!);
const storageKey = 'sb-' + url.hostname.split('.')[0] + '-auth-token';
const achievement = {
  id: 'read1',
  description: '开卷阅读',
  target: 1,
  progress: 1,
  unlocked_at: '2026-12-01',
  reward_eggs: 0,
  reward_exp: 0,
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript((key) => {
    localStorage.setItem(
      key,
      JSON.stringify({
        access_token: 'mock',
        refresh_token: 'mock',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: '00000000-0000-4000-8000-000000000014', role: 'authenticated' },
      }),
    );
  }, storageKey);
  await page.route(url.origin + '/**', (route) => {
    const path = new URL(route.request().url()).pathname.split('/').pop();
    switch (path) {
      case 'profiles':
        return route.fulfill({
          json: {
            author_verified: false,
            featured_achievement: null,
            username: 'reader',
            display_name: '读者',
          },
        });
      case 'user_progress':
        return route.fulfill({ json: [{ level: 3 }] });
      case 'achievement_definitions':
        return route.fulfill({ json: [achievement] });
      case 'user_achievements':
        return route.fulfill({ json: [{ ...achievement, achievement_id: achievement.id }] });
      default:
        return route.fulfill({ json: [] });
    }
  });
});

test('badge service recovers after retry and saves the selected order', async ({ page }) => {
  let offline = true;
  await page.route('**/rest/v1/rpc/my_badges', (route) =>
    offline
      ? route.fulfill({ status: 403, json: { code: '42501', message: 'permission denied' } })
      : route.fulfill({
          json: {
            level: 3,
            author_verified: false,
            display_badges: [],
            achievements: [achievement],
          },
        }),
  );
  let saved: string[] = [];
  await page.route('**/rest/v1/rpc/save_badges', (route) => {
    saved = route.request().postDataJSON().p_badges;
    return route.fulfill({ json: saved });
  });
  await page.goto('/me/rewards/#badges');
  const modal = page.locator('.badge-manager');
  await expect(modal.locator('[data-badge-retry]')).toBeVisible();
  await expect(modal.locator('[data-badge=read1]')).toBeVisible();
  await expect(modal.locator('[data-choice]')).toHaveCount(0);
  offline = false;
  await modal.locator('[data-badge-retry]').click();
  for (const id of ['read1', 'member', 'level'])
    await modal.locator('[data-choice=' + id + ']').click();
  await modal.locator('[data-badge-save]').click();
  await expect(modal).toBeHidden();
  expect(saved).toEqual(['read1', 'member', 'level']);
});

test('missing badge RPC uses actual owned achievements on older databases', async ({ page }) => {
  await page.route('**/rest/v1/rpc/my_badges', (route) =>
    route.fulfill({ status: 404, json: { code: 'PGRST202', message: 'Missing function' } }),
  );
  let featured = '';
  await page.route('**/rest/v1/rpc/select_achievement', (route) => {
    featured = route.request().postDataJSON().p_achievement;
    return route.fulfill({ status: 204 });
  });
  await page.goto('/me/rewards/#badges');
  const modal = page.locator('.badge-manager');
  await expect(modal.locator('[data-badge-hint]')).toContainText('一枚成就');
  await expect(modal.locator('[data-choice=level]')).toHaveCount(0);
  await modal.locator('[data-choice=read1]').click();
  await modal.locator('[data-badge-save]').click();
  await expect(modal).toBeHidden();
  expect(featured).toBe('read1');
});
