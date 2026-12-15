import { plainClick, retryNotice, setListQuery } from './list-navigation';
import { supabase, rpc, friendlyError, getCurrentUser } from '../lib/supabase';
import { announce } from './site';
const user = await getCurrentUser();
const badges = document.querySelectorAll('[data-notification-count]');
let countVersion = 0;
async function unread() {
  if (!user) return;
  const version = ++countVersion;
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .is('read_at', null);
  if (error || version !== countVersion) return;
  badges.forEach((b) => {
    const bell = b.closest('.notification-link');
    b.textContent = count ? (bell ? (count > 99 ? '99+' : String(count)) : count + ' 条未读') : '';
    bell?.setAttribute('aria-label', count ? '消息，' + count + ' 条未读' : '消息');
  });
}
if (user) void unread();
const list = document.querySelector('#notification-list');
if (list && user) {
  const inbox = list;
  const filter = document.querySelector<HTMLSelectElement>('#notification-filter')!;
  const only = document.querySelector<HTMLInputElement>('#unread-only')!;
  const more = document.querySelector<HTMLButtonElement>('#notification-more')!;
  const all = document.querySelector<HTMLButtonElement>('#read-all')!;
  const status = document.querySelector('#inbox-state')!;
  let version = 0;
  let loading = false;
  let marking = false;
  const rows = () => inbox.querySelectorAll<HTMLElement>('.notification-card');
  function controls() {
    more.disabled = loading || marking;
    all.disabled = loading || marking;
    inbox
      .querySelectorAll<HTMLButtonElement>('.notification-card button')
      .forEach((b) => (b.disabled = loading || marking));
  }
  function summary() {
    const count = rows().length;
    status.textContent = count ? '已显示 ' + count + ' 条消息' : '没有符合条件的消息';
    if (!count && more.hidden) {
      const empty = document.createElement('p');
      empty.className = 'empty-state';
      empty.textContent = only.checked
        ? '这里没有未读消息。'
        : filter.value === 'all'
          ? '还没有消息。有新的回复、点赞或关注，会在这里通知你。'
          : '这一类消息暂时为空。';
      inbox.replaceChildren(empty);
    }
  }
  async function mark(card?: HTMLElement) {
    if (marking || loading) return;
    marking = true;
    controls();
    const current = version;
    try {
      await rpc('mark_notifications_read', card ? { p_ids: [card.dataset.id!] } : {});
      void unread();
      if (current !== version) {
        await render();
        return;
      }
      const target = card ? [card] : Array.from(rows());
      const focusNext =
        card?.nextElementSibling?.querySelector('a') ??
        card?.previousElementSibling?.querySelector('a');
      for (const row of target) {
        if (only.checked) row.remove();
        else {
          row.dataset.unread = 'false';
          row.querySelector('button')?.remove();
          row.querySelector('[data-flag]')?.remove();
        }
      }
      if (!card && only.checked) more.hidden = true;
      if (!rows().length && !more.hidden) await render();
      else summary();
      if (card)
        (only.checked
          ? (focusNext ?? inbox.querySelector('a') ?? only)
          : card.querySelector('a')
        )?.focus({ preventScroll: true });
      status.textContent = card ? '已标为已读' : '所有分类的消息均已标为已读';
    } catch (error) {
      announce((error as Error).message);
    } finally {
      marking = false;
      controls();
    }
  }
  async function render(append = false) {
    if (append && (loading || marking)) return;
    all.textContent = filter.value === 'all' ? '全部标为已读' : '所有分类标为已读';
    const current = ++version;
    loading = true;
    more.hidden = true;
    if (!append) inbox.replaceChildren();
    inbox.querySelector('.error-state')?.remove();
    controls();
    status.textContent = '正在加载消息…';
    inbox.setAttribute('aria-busy', 'true');
    const offset = rows().length;
    try {
      let query = supabase
        .from('notifications')
        .select('*')
        .order('updated_at', { ascending: false })
        .order('id', { ascending: false })
        .range(offset, offset + 20);
      if (filter.value !== 'all') query = query.eq('kind', filter.value);
      if (only.checked) query = query.is('read_at', null);
      const { data, error } = await query;
      if (current !== version) return;
      if (error) throw new Error(friendlyError(error));
      for (const n of data.slice(0, 20)) {
        const card = document.createElement('article');
        card.className = 'notification-card';
        card.dataset.id = n.id;
        card.dataset.unread = String(!n.read_at);
        const link = document.createElement('a');
        link.href = /^\/(?![/\\])/.test(n.href) ? n.href : '/notifications/';
        link.textContent = (n.kind === 'system' ? '' : n.actor_count + ' 位书友') + n.title;
        const meta = document.createElement('small');
        const category =
          Array.from(filter.options).find((o) => o.value === n.kind)?.textContent ?? '通知';
        meta.textContent =
          category +
          ' · ' +
          new Date(n.updated_at).toLocaleString('zh-CN', {
            dateStyle: 'medium',
            timeStyle: 'short',
          });
        card.append(link, meta);
        if (!n.read_at) {
          const flag = document.createElement('span');
          flag.dataset.flag = '';
          flag.textContent = '未读';
          meta.prepend(flag);
          link.addEventListener('click', async (event) => {
            if (!plainClick(event) || card.dataset.unread === 'false') return;
            event.preventDefault();
            try {
              await rpc('mark_notifications_read', { p_ids: [n.id] });
            } catch {
              announce('未能同步已读状态');
            }
            location.assign(link.href);
          });
          const b = document.createElement('button');
          b.textContent = '标为已读';
          b.addEventListener('click', () => void mark(card));
          card.append(b);
        }
        inbox.append(card);
      }
      more.hidden = data.length <= 20;
      summary();
    } catch (error) {
      if (current !== version) return;
      status.textContent = '消息加载失败';
      inbox.append(retryNotice((error as Error).message, () => void render(append)));
    } finally {
      if (current === version) {
        loading = false;
        controls();
        inbox.setAttribute('aria-busy', 'false');
      }
    }
  }
  function restore() {
    const params = new URLSearchParams(location.search);
    filter.value = params.get('kind') ?? 'all';
    if (!filter.value) filter.value = 'all';
    only.checked = params.get('unread') === '1';
    void render();
  }
  for (const input of [filter, only])
    input.addEventListener('change', () => {
      const params = new URLSearchParams();
      if (filter.value !== 'all') params.set('kind', filter.value);
      if (only.checked) params.set('unread', '1');
      setListQuery(params);
      void render();
    });
  window.addEventListener('popstate', restore);
  all.addEventListener('click', () => void mark());
  more.addEventListener('click', () => void render(true));
  restore();
}
const dialog = document.querySelector<HTMLDialogElement>('#report-dialog');
const form = document.querySelector<HTMLFormElement>('#report-form');
let target: { kind: string; id: string } | undefined;
document.addEventListener('report-content', (event) => {
  if (!user) {
    location.href = `/auth/?next=${encodeURIComponent(location.pathname)}`;
    return;
  }
  target = (event as CustomEvent).detail;
  form?.reset();
  document.querySelector('[data-report-result]')!.textContent = '';
  dialog?.showModal();
});
document.querySelectorAll<HTMLElement>('[data-report-profile]').forEach((b) =>
  b.addEventListener('click', () =>
    document.dispatchEvent(
      new CustomEvent('report-content', {
        detail: { kind: 'profile', id: b.dataset.reportProfile },
      }),
    ),
  ),
);
form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!target) return;
  const b = form.querySelector('button')!;
  b.disabled = true;
  try {
    await rpc('submit_report', {
      p_kind: target.kind,
      p_id: target.id,
      p_reason: new FormData(form).get('reason'),
    });
    dialog?.close();
    announce('举报已提交，将由管理员处理。');
  } catch (error) {
    document.querySelector('[data-report-result]')!.textContent = (error as Error).message;
  } finally {
    b.disabled = false;
  }
});
