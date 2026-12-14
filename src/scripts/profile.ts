import { supabase, rpc, getCurrentUser } from '../lib/supabase';
import { growthCard } from './rewards';
import { setupRelations } from './profile-relations';
import { setupProfileEditor } from './profile-editor';
import { setupActivity } from './profile-activity';
import { announce } from './site';
import { levelBadge, appendBadges, type Identity } from '../lib/badges';
import type { Growth } from '../lib/growth';

function setupPrivate(root: HTMLElement) {
  const panel = root.querySelector<HTMLDialogElement>('#profile-growth-dialog')!;
  const growth = root.querySelector<HTMLElement>('#profile-growth')!;
  const badges = root.querySelector<HTMLElement>('[data-profile-level]')!;
  const tools = root.querySelector<HTMLDetailsElement>('[data-profile-private]')!;
  tools.open = matchMedia('(min-width: 861px)').matches;
  setupProfileEditor(root);
  root.querySelector<HTMLButtonElement>('[data-open-growth]')!.onclick = () => {
    panel.showModal();
    void loadGrowth();
  };
  let version = 0;
  async function loadGrowth() {
    const ticket = ++version;
    growth.textContent = '正在加载墨迹记录…';
    try {
      const result = await rpc<Pick<Growth, 'progress'>>('profile_community', {
        p_user: root.dataset.profileId,
        p_page: 0,
      });
      if (ticket === version && panel.open) growth.replaceChildren(growthCard(result.progress));
    } catch {
      if (ticket !== version || !panel.open) return;
      growth.textContent = '成长记录暂时无法加载。';
      const retry = document.createElement('button');
      retry.className = 'link-btn';
      retry.textContent = '重新加载成长记录';
      retry.onclick = () => void loadGrowth();
      growth.append(retry);
    }
  }
  panel.addEventListener('close', () => {
    version++;
    growth.replaceChildren();
  });
  document.addEventListener('growth-updated', (event) => {
    const progress = (event as CustomEvent<Growth>).detail.progress;
    badges.querySelector('.level-badge')?.replaceWith(levelBadge(progress.level));
    if (panel.open) {
      version++;
      growth.replaceChildren(growthCard(progress));
    }
  });
  document.addEventListener('badges-saved', (event) => {
    badges.replaceChildren();
    appendBadges(badges, (event as CustomEvent<Identity>).detail);
  });
}

async function setupFollow(
  follow: HTMLButtonElement,
  viewer: string | undefined,
  id: string,
  refresh: () => Promise<void>,
) {
  function show(active: boolean) {
    follow.setAttribute('aria-pressed', String(active));
    follow.textContent = active ? '已关注' : '关注';
    follow.classList.toggle('btn--line', active);
    follow.classList.toggle('btn--primary', !active);
  }
  if (viewer) {
    const { data, error } = await supabase
      .from('user_follows')
      .select('follower_id')
      .eq('follower_id', viewer)
      .eq('following_id', id);
    if (error) {
      follow.textContent = '重试关注状态';
      follow.disabled = false;
      follow.onclick = () => {
        follow.disabled = true;
        void setupFollow(follow, viewer, id, refresh);
      };
      return;
    }
    show(Boolean(data?.length));
  }
  follow.disabled = false;
  follow.onclick = async () => {
    if (!viewer) {
      location.href = '/auth/?next=' + encodeURIComponent(location.pathname + location.search);
      return;
    }
    follow.disabled = true;
    try {
      const selected = follow.getAttribute('aria-pressed') !== 'true';
      await rpc('set_follow', { p_user_id: id, p_following: selected });
      show(selected);
      announce(selected ? '已关注这位书友。' : '已取消关注。');
      await refresh();
    } catch (error) {
      announce((error as Error).message);
    } finally {
      follow.disabled = false;
    }
  };
}

const root = document.querySelector<HTMLElement>('[data-profile-id]');
if (root) {
  const id = root.dataset.profileId!;
  const user = await getCurrentUser().catch(() => null);
  const owner = user?.id === id;
  const refresh = setupRelations(root, id);
  const follow = root.querySelector<HTMLButtonElement>('[data-follow-user]')!;
  if (owner) setupPrivate(root);
  else void setupFollow(follow, user?.id, id, refresh);
  root.querySelector<HTMLButtonElement>('[data-profile-share]')!.onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.origin + location.pathname);
      announce('主页链接已复制。');
    } catch {
      announce('请复制浏览器地址栏中的主页链接。');
    }
  };
  setupActivity(root, user?.id, owner, (preview) => {
    root.querySelector<HTMLElement>('[data-profile-owner]')!.hidden = !owner || preview;
    root.querySelector<HTMLElement>('[data-profile-private]')!.hidden = !owner || preview;
    root.querySelector<HTMLElement>('[data-profile-preview-notice]')!.hidden = !preview;
    root.querySelector<HTMLElement>('[data-profile-public-actions]')!.hidden = owner && !preview;
    root.querySelector<HTMLElement>('[data-profile-report]')!.hidden = owner;
    if (owner) {
      follow.disabled = true;
      follow.textContent = '关注';
    }
  });
  // A restored tab or another window may have switched accounts.
  supabase.auth.onAuthStateChange((event, session) => {
    if ((event === 'SIGNED_IN' || event === 'SIGNED_OUT') && user?.id !== session?.user.id) {
      root.hidden = true;
      location.reload();
    }
  });
  window.addEventListener('pageshow', async (event) => {
    if (event.persisted && (await getCurrentUser())?.id !== user?.id) location.reload();
  });
}
