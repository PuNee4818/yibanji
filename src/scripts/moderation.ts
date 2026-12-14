import { getCurrentUser, supabase } from '../lib/supabase';
import { announce } from './site';
import {
  select,
  el,
  dateTime,
  filters,
  hints,
  label,
  tabs,
  type Query,
  type Tab,
  type Entry,
} from './admin/model';
import { loadRecords, AccessDenied, checkError } from './admin/data';
import { detail, listRecords } from './admin/records';
import { prepareDecision, clearDecision } from './admin/decision';

const panel = select('#admin-panel');
const gate = select('#desk-gate');
const refresh = select<HTMLButtonElement>('#desk-refresh');
const retry = select('#desk-retry');
const list = select('#moderation-list');
const back = select<HTMLButtonElement>('#desk-back');
const trail: Query[] = [];
const message = select('#desk-message');
const form = select<HTMLFormElement>('#desk-search');
const input = form.querySelector('input')!;
const filter = select<HTMLSelectElement>('#desk-filter');
const order = select<HTMLSelectElement>('#desk-order');
const pager = select('.desk-pager');
const prev = select<HTMLButtonElement>('#desk-prev');
const next = select<HTMLButtonElement>('#desk-next');
const dialog = select<HTMLDialogElement>('#desk-detail');
const tabButtons = document.querySelectorAll<HTMLButtonElement>('[data-admin-tab]');
const metrics = document.querySelectorAll<HTMLButtonElement>('[data-metric]');
let generation = 0,
  identity: string | undefined,
  timer: ReturnType<typeof setTimeout>;
let tab: Tab = 'users',
  page = 0;

function clearDetails() {
  if (dialog.open) dialog.close();
  select('#desk-info').replaceChildren();
  clearDecision();
}
select('#desk-close').onclick = clearDetails;
dialog.addEventListener('close', () => {
  if (!dialog.open) clearDetails();
});

function lock(text: string, login = false) {
  generation++;
  clearTimeout(timer);
  identity = undefined;
  clearDetails();
  panel.hidden = select('#desk-sync').hidden = true;
  gate.hidden = false;
  select('#admin-status').textContent = text;
  select('#desk-login').hidden = !login;
  retry.hidden = false;
  input.value = '';
  trail.length = 0;
  back.hidden = true;
  list.replaceChildren();
  select('#desk-count').textContent = '';
  metrics.forEach((b) => (b.querySelector('strong')!.textContent = '—'));
}
async function authorize() {
  lock('正在核验管理权限…');
  retry.hidden = true;
  const ticket = generation;
  try {
    const user = await getCurrentUser();
    if (ticket !== generation) return;
    if (!user) {
      lock('登录后可核验社区管理权限。', true);
      return;
    }
    const { data, error } = await supabase.rpc('account_capabilities');
    if (ticket !== generation) return;
    checkError(error);
    if (!data?.is_admin) {
      lock('此页面仅对社区管理员开放。');
      return;
    }
    identity = user.id;
    gate.hidden = true;
    panel.hidden = select('#desk-sync').hidden = false;
    switchTo('users');
  } catch (e) {
    if (ticket === generation) lock((e as Error).message);
  }
}

function showDetails(r: Entry, legacy: boolean) {
  const ticket = generation;
  select('#desk-title').textContent = tabs[tab] + ' · 详情';
  select('#desk-info').replaceChildren(
    detail(r, tab, legacy, (to, id) => {
      trail.push(currentQuery(page));
      clearDetails();
      switchTo(to, { query: id }, true);
    }),
  );
  prepareDecision(
    tab,
    r,
    legacy,
    () => {
      if (ticket !== generation) return;
      clearDetails();
      announce('操作成功，已写入审计记录。');
      void load(page);
    },
    (text) => {
      if (ticket === generation) lock(text);
    },
  );
  dialog.showModal();
  dialog.querySelector('.panel__body')!.scrollTop = 0;
}
function switchTo(to: Tab, options: Partial<Query> = {}, linked = false) {
  if (!linked) trail.length = 0;
  const origin = trail.at(-1);
  back.hidden = !origin;
  back.textContent = origin ? '← 返回' + tabs[origin.tab] + '的筛选结果' : '';
  tab = to;
  input.value = options.query ?? '';
  input.placeholder = hints[tab];
  order.value = options.oldest ? 'old' : 'new';
  filter.replaceChildren(
    new Option('全部记录', ''),
    ...filters[tab].map((f) => new Option(label(f), f)),
  );
  filter.value = options.filter ?? '';
  for (const b of tabButtons) b.setAttribute('aria-pressed', String(b.dataset.adminTab === tab));
  void load(options.page ?? 0);
}
back.onclick = () => {
  const last = trail.pop();
  if (last) switchTo(last.tab, last, true);
};
function assistance(text: string, title: string, cb: () => void) {
  const button = el('button', title, 'link-btn');
  button.onclick = cb;
  message.replaceChildren(text, button);
}
function currentQuery(requested: number): Query {
  return {
    tab,
    page: requested,
    query: input.value.trim(),
    filter: filter.value,
    oldest: order.value === 'old',
  };
}
async function load(requested: number) {
  clearTimeout(timer);
  if (!identity) return;
  const state = currentQuery(requested);
  const ticket = ++generation;
  pager.hidden = true;
  refresh.disabled = true;
  list.replaceChildren();
  message.textContent = '正在读取记录…';
  try {
    const { rows, total, stats, legacyNext } = await loadRecords(state);
    if (ticket !== generation) return;
    const legacy = !stats;
    const pages = Math.ceil(total / 20);
    if (!legacy && requested > 0 && requested >= pages) {
      void load(Math.max(0, pages - 1));
      return;
    }
    page = requested;
    select('#desk-legacy').hidden = !legacy;
    select('.desk-metrics').hidden = legacy;
    select('[data-admin-tab=audit]').hidden = legacy;
    for (const b of metrics)
      b.querySelector('strong')!.textContent =
        stats?.[b.dataset.metric!]?.toLocaleString('zh-CN') ?? '—';
    select('#desk-time').textContent =
      '更新于 ' + dateTime(new Date().toISOString()).slice(11) + ' · 北京时间';
    message.replaceChildren();
    if (rows.length) list.replaceChildren(listRecords(tab, rows, (r) => showDetails(r, legacy)));
    else if (state.query || state.filter)
      assistance('没有匹配记录。', '清空筛选', () => switchTo(tab));
    else message.textContent = tab === 'pending' ? '暂无待处理举报。' : '暂无记录。';
    select('#desk-count').textContent = legacy ? `本页匹配 ${total} 条` : `共 ${total} 条`;
    select('#desk-page').textContent = legacy
      ? `第 ${page + 1} 页`
      : `${page + 1} / ${Math.max(1, pages)}`;
    prev.disabled = page === 0;
    next.disabled = legacy ? !legacyNext : page + 1 >= pages;
    pager.hidden = false;
  } catch (e) {
    if (ticket !== generation) return;
    if (e instanceof AccessDenied) {
      lock(e.message);
      return;
    }
    assistance((e as Error).message, '重试', () => void load(requested));
  } finally {
    if (ticket === generation) refresh.disabled = false;
  }
}
tabButtons.forEach((b) => (b.onclick = () => switchTo(b.dataset.adminTab as Tab)));
metrics.forEach(
  (b) =>
    (b.onclick = () =>
      b.dataset.metric === 'today'
        ? switchTo('users', { filter: 'today' })
        : switchTo(b.dataset.metric as Tab)),
);
form.onsubmit = (e) => {
  e.preventDefault();
  void load(0);
};
input.oninput = (e) => {
  clearTimeout(timer);
  generation++;
  pager.hidden = true;
  list.replaceChildren();
  message.textContent = '正在搜索…';
  if (!(e as InputEvent).isComposing) timer = setTimeout(() => void load(0), 300);
};
filter.onchange = order.onchange = () => void load(0);
select('#desk-clear').onclick = () => switchTo(tab);
prev.onclick = next.onclick = (e) => {
  void load(page + (e.currentTarget === prev ? -1 : 1));
  form.scrollIntoView({ block: 'start' });
};
refresh.onclick = () => void load(page);
retry.onclick = () => void authorize();
supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'SIGNED_OUT') lock('请重新登录管理员账号。', true);
  else if (event === 'SIGNED_IN' && identity && session?.user.id !== identity) {
    lock('当前登录账号已变更，请重新核验。');
  }
});
window.addEventListener('pagehide', () => lock('正在核验管理权限…'));
window.addEventListener('pageshow', (e) => {
  if (e.persisted) void authorize();
});
void authorize();
