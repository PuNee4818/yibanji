import {
  badgeIds,
  badgeInfo,
  badgeLimit,
  displayed,
  makeBadge,
  tiers,
  type Identity,
} from '../lib/badges';
import {
  loadCollection,
  saveCollection,
  type Collection,
  type Achievement,
} from '../lib/badge-collection';
import { getCurrentUser } from '../lib/supabase';
import { announce } from './site';

interface Choice {
  id: string;
  description: string;
  owned: boolean;
  detail?: string;
}

// A small, deliberately local sample for signed-out visitors.
const samples: Choice[] = [
  { id: 'read1', description: '完成第一次有效阅读', owned: true },
  { id: 'like1', description: '首次为作品点赞', owned: true },
  { id: 'bookmark1', description: '第一次收藏作品', owned: true },
  { id: 'read3', description: '累计有效阅读 3 篇次', owned: true },
  { id: 'streak7', description: '连续签到七天', owned: true },
  { id: 'comment20', description: '参与二十次有效讨论', owned: true },
  { id: 'read365', description: '累计有效阅读 365 篇次', owned: false },
];
function achievement(a: Achievement): Choice {
  const owned = !!a.unlocked_at;
  const rewards = [
    a.reward_eggs && a.reward_eggs + ' 枚臭鸡蛋',
    a.reward_exp && a.reward_exp + ' 墨迹',
  ].filter(Boolean);
  const detail = [
    !owned && a.progress + ' / ' + a.target,
    rewards.length && '奖励 ' + rewards.join('、'),
  ]
    .filter(Boolean)
    .join(' · ');
  return { id: a.id, description: a.description, owned, detail };
}

const panel = document.querySelector<HTMLDialogElement>('.badge-manager')!;
const wall = panel.querySelector<HTMLElement>('#achievement-wall')!;
const preview = panel.querySelector<HTMLElement>('.badge-preview')!;
const message = panel.querySelector<HTMLElement>('.badge-feedback')!;
const save = panel.querySelector<HTMLButtonElement>('[data-badge-save]')!;
const retry = panel.querySelector<HTMLButtonElement>('[data-badge-retry]')!;
const login = panel.querySelector<HTMLElement>('[data-badge-login]')!;
const filters = panel.querySelectorAll<HTMLButtonElement>('[data-filter]');
let collection: Collection | null = null;
let selected: string[] = [];
let saving = false;
let request = 0;
let loading: AbortController | undefined;
const hint = panel.querySelector<HTMLElement>('[data-badge-hint]')!;
const tabs = panel.querySelector<HTMLElement>('.badge-filters')!;
const tray = panel.querySelector<HTMLElement>('.badge-tray__line')!;
const pinned = (id: string) => collection?.legacy && (id === 'level' || id === 'verified');
panel.addEventListener('close', () => {
  request++;
  loading?.abort();
});

function filter(value: string) {
  filters.forEach((button) =>
    button.setAttribute('aria-pressed', String(button.dataset.filter === value)),
  );
  wall.querySelectorAll<HTMLElement>('[data-state]').forEach((card) => {
    card.hidden = value !== 'all' && card.dataset.state !== value;
  });
  wall.scrollTop = 0;
}
filters.forEach((button) => button.addEventListener('click', () => filter(button.dataset.filter!)));

function update() {
  preview.replaceChildren();
  if (!selected.length) preview.textContent = '不展示徽标';
  for (const id of selected) {
    if (pinned(id)) {
      preview.append(makeBadge(id, collection?.level));
      continue;
    }
    const button = document.createElement('button');
    button.append(makeBadge(id, collection?.level));
    button.setAttribute('aria-label', '取下' + button.textContent);
    button.addEventListener('click', () => {
      const index = selected.indexOf(id);
      toggle(id);
      (
        preview.querySelectorAll('button')[Math.min(index, selected.length - 1)] ?? filters[0]
      )?.focus();
    });
    preview.append(button);
  }
  const limit = collection?.legacy ? 2 + Number(!!collection.author_verified) : badgeLimit;
  panel.querySelector('[data-badge-count]')!.textContent = selected.length + ' / ' + limit;
  wall.querySelectorAll<HTMLButtonElement>('[data-choice]').forEach((button) => {
    const active = selected.includes(button.dataset.choice!);
    button.setAttribute('aria-pressed', String(active));
    button.querySelector('b')!.textContent = active ? '✓' : '＋';
  });
  save.disabled = !collection || selected.join() === displayed(collection).join();
  message.textContent =
    !collection?.legacy && selected.length === badgeLimit ? '已满，取下一枚即可更换。' : '';
}
function toggle(id: string) {
  if (saving) return;
  if (selected.includes(id)) selected = selected.filter((item) => item !== id);
  else if (collection?.legacy) selected = [...selected.filter(pinned), id];
  else if (selected.length < badgeLimit) selected.push(id);
  else {
    message.textContent = '最多展示三枚，请先取下一枚。';
    return;
  }
  update();
}
function renderChoices(choices: Choice[], level: number) {
  choices = choices.filter((c) => badgeInfo(c.id));
  const ownedCount = choices.filter((c) => c.owned).length;
  filters[1]!.textContent = '已获得 ' + ownedCount;
  filters[2]!.textContent = '待解锁 ' + (choices.length - ownedCount);
  filters[2]!.disabled = ownedCount === choices.length;
  wall.replaceChildren();
  for (const choice of choices.sort((a, b) => Number(b.owned) - Number(a.owned))) {
    const info = badgeInfo(choice.id, level);
    if (!info) continue;
    const selectable = choice.owned && !pinned(choice.id);
    const card = document.createElement(selectable ? 'button' : 'div');
    card.className = 'badge-choice';
    card.dataset.state = choice.owned ? 'owned' : 'locked';
    const line = document.createElement('span');
    line.className = 'badge-choice__line';
    const tier = document.createElement('small');
    tier.textContent = tiers[info.tier];
    tier.title = '稀有度由低至高 · ' + tiers.join(' / ');
    line.append(makeBadge(choice.id, level), tier);
    if (selectable) {
      card.dataset.choice = choice.id;
      const mark = document.createElement('b');
      mark.setAttribute('aria-hidden', 'true');
      line.append(mark);
      card.addEventListener('click', () => toggle(choice.id));
    }
    const description = document.createElement('span');
    description.textContent = choice.description;
    card.append(line, description);
    if (!choice.owned || choice.detail) {
      const status = document.createElement('small');
      status.textContent = choice.detail || '待解锁';
      card.append(status);
    }
    wall.append(card);
  }
  filter('all');
  update();
}
async function open() {
  if (saving) return;
  const version = ++request;
  loading?.abort();
  loading = new AbortController();
  const signal = AbortSignal.any([loading.signal, AbortSignal.timeout(9000)]);
  tabs.hidden = tray.hidden = true;
  panel.querySelector('#badge-title')!.textContent = '管理徽标';
  hint.textContent = '';
  collection = null;
  save.disabled = true;
  save.hidden = login.hidden = retry.hidden = true;
  message.textContent = '';
  wall.textContent = '正在读取徽标…';
  preview.replaceChildren();
  panel.querySelector('[data-badge-count]')!.textContent = '';
  if (!panel.open) panel.showModal();
  try {
    const user = await getCurrentUser();
    const data = user ? await loadCollection(user.id, signal) : null;
    if (version !== request || !panel.open) return;
    tabs.hidden = tray.hidden = false;
    collection = data;
    const level = data?.level ?? 1;
    login.hidden = !!user;
    save.hidden = !user;
    panel.querySelector('#badge-title')!.textContent = user ? '管理徽标' : '试戴徽标';
    hint.textContent = data?.legacy
      ? '当前服务仅支持一枚成就徽标。等级与认证固定展示，点选可替换成就。'
      : user
        ? '按点选顺序展示在主页和署名旁，再点一次即可取下。'
        : '示例收藏，仅供试戴。登录后可管理自己的徽标。';
    const options: Choice[] = [
      { id: 'level', description: '等级随墨迹自动更新', owned: true },
      ...(data?.legacy ? [] : [{ id: 'member', description: '加入一班集', owned: true }]),
      { id: 'verified', description: '由一班集确认作者身份', owned: !!data?.author_verified },
      ...(data ? data.achievements.map(achievement) : samples),
    ];
    selected = displayed(data ?? { level });
    renderChoices(options, level);
  } catch (error) {
    if (version !== request || !panel.open) return;
    collection = null;
    save.hidden = tabs.hidden = tray.hidden = true;
    hint.textContent = '以下仅为徽标图鉴，重新连接后可查看获得进度和设置展示。';
    wall.replaceChildren();
    for (const id of badgeIds) {
      const item = document.createElement('div');
      item.className = 'badge-choice';
      const label = document.createElement('small');
      label.textContent = tiers[badgeInfo(id)!.tier];
      item.append(makeBadge(id), label);
      wall.append(item);
    }
    message.textContent = signal.aborted
      ? '连接超时，请重试。'
      : error instanceof Error
        ? error.message
        : '连接失败，请重试。';
    login.hidden = !message.textContent.includes('登录');
    retry.hidden = false;
  }
}
save.addEventListener('click', async () => {
  if (!collection || saving) return;
  saving = save.disabled = true;
  const close = panel.querySelector<HTMLButtonElement>('[data-dialog-close]')!;
  close.disabled = true;
  message.textContent = '正在保存…';
  try {
    const ids = await saveCollection(collection, selected);
    document.dispatchEvent(
      new CustomEvent<Identity>('badges-saved', {
        detail: {
          display_badges: ids,
          level: collection.level,
          author_verified: collection.author_verified,
        },
      }),
    );
    panel.close();
    announce('徽标展示已更新。');
  } catch (error) {
    message.textContent = (error as Error).message;
    save.disabled = false;
  } finally {
    saving = false;
    close.disabled = false;
  }
});
panel.addEventListener('cancel', (event) => {
  if (saving) event.preventDefault();
});
retry.addEventListener('click', open);
document
  .querySelectorAll('[data-manage-badges]')
  .forEach((button) => button.addEventListener('click', open));
if (location.hash === '#badges' && document.querySelector('#badges')) void open();
