import { rpc, getCurrentUser } from '../lib/supabase';
import { authorBadge } from '../lib/author';
import { levelBadge } from '../lib/growth';
import { submissionUrl, type Submission } from '../lib/submissions';
import { submissionCard, emptySubmissions, el, link } from './submission-ui';
const form = document.querySelector<HTMLFormElement>('#submission-filters')!;
const query = form.elements.namedItem('q') as HTMLInputElement;
const genre = form.elements.namedItem('genre') as HTMLSelectElement;
const tag = form.elements.namedItem('tag') as HTMLSelectElement;
let sortValue = 'latest';
const short = form.elements.namedItem('short') as HTMLInputElement;
const list = document.querySelector<HTMLElement>('[data-submission-list]')!;
const state = document.querySelector<HTMLElement>('[data-submission-status]')!;
const more = document.querySelector<HTMLButtonElement>('[data-submission-more]')!;
const reset = document.querySelector<HTMLButtonElement>('[data-submission-reset]')!;
let page = 0,
  version = 0,
  busy = false;
function readUrl() {
  const params = new URLSearchParams(location.search);
  query.value = (params.get('q') || '').slice(0, 100);
  genre.value = params.get('genre') || '';
  if (!genre.value) genre.value = '';
  const topic = params.get('tag') || '';
  if (topic && !Array.from(tag.options).some((o) => o.value === topic))
    tag.add(new Option(topic, topic));
  tag.value = topic;
  const nextSort = params.get('sort') || 'latest';
  sortValue = ['popular', 'following'].includes(nextSort) ? nextSort : 'latest';
  short.checked = params.get('short') === '1';
}
function address() {
  const params = new URLSearchParams();
  if (query.value.trim()) params.set('q', query.value.trim());
  if (genre.value) params.set('genre', genre.value);
  if (tag.value) params.set('tag', tag.value);
  if (sortValue !== 'latest') params.set('sort', sortValue);
  if (short.checked) params.set('short', '1');
  history.replaceState(null, '', '/submissions/' + (params.size ? '?' + params : ''));
  reset.hidden = !params.size;
}
async function load(append = false) {
  if (append && busy) return;
  const request = ++version,
    next = append ? page + 1 : 0;
  busy = true;
  more.disabled = true;
  list.setAttribute('aria-busy', 'true');
  address();
  document
    .querySelectorAll<HTMLButtonElement>('[data-feed-tab]')
    .forEach((button) =>
      button.setAttribute('aria-pressed', String(button.dataset.feedTab === sortValue)),
    );
  document.querySelector('#submission-feed-title')!.textContent =
    sortValue === 'popular'
      ? '近期热门'
      : sortValue === 'following'
        ? '关注的作者'
        : '最新来稿';
  state.textContent = '正在加载作品…';
  if (!append) list.replaceChildren();
  try {
    if (sortValue === 'following' && !(await getCurrentUser())) {
      if (request !== version) return;
      const empty = emptySubmissions('关注喜欢的作者', '登录后，在这里阅读你关注的作者的新作。');
      empty.append(
        link(
          '登录并继续 →',
          '/auth/?next=' + encodeURIComponent(location.pathname + location.search),
          'btn btn--line btn--sm',
        ),
      );
      list.replaceChildren(empty);
      state.textContent = '我关注的';
      more.hidden = true;
      return;
    }
    const rows = await rpc<Submission[]>('submission_feed', {
      p_query: query.value.trim(),
      p_genre: genre.value,
      p_tag: tag.value,
      p_sort: sortValue,
      p_page: next,
      p_short: short.checked,
    });
    if (request !== version) return;
    list.querySelector('[data-feed-error]')?.remove();
    rows.forEach((row) => {
      if (!list.querySelector(`[data-submission-id="${row.id}"]`)) list.append(submissionCard(row));
    });
    page = next;
    more.hidden = rows.length < 20;
    if (!list.childElementCount) {
      const filtered = Boolean(query.value || genre.value || tag.value || short.checked);
      const following = sortValue === 'following';
      const empty = emptySubmissions(
        filtered ? '没有找到相关作品' : following ? '关注的作者还没有新作' : '还没有公开作品',
        filtered
          ? '换个关键词，或清除筛选再看看。'
          : following
            ? '可以先去最新作品里逛逛，遇到喜欢的作者就关注。'
            : '想写的那件小事，可以成为这里的第一篇。',
      );
      empty.append(
        following || filtered
          ? link('浏览全部作品 →', '/submissions/', 'btn btn--line btn--sm')
          : link('写一篇文章 →', '/write/', 'btn btn--line btn--sm'),
      );
      list.append(empty);
    }
    state.textContent = rows.length
      ? `已显示 ${list.querySelectorAll('.submission-card').length} 篇作品`
      : '暂时没有更多作品';
  } catch (error) {
    if (request !== version) return;
    console.error(error);
    state.textContent = '作品暂时没有加载出来。';
    const retry = el('button', '重新加载', 'btn btn--line btn--sm feed-retry');
    retry.dataset.feedError = '';
    retry.addEventListener('click', () => {
      retry.remove();
      void load(append);
    });
    list.append(retry);
    more.hidden = true;
  } finally {
    if (request === version) {
      busy = false;
      more.disabled = false;
      list.setAttribute('aria-busy', 'false');
    }
  }
}
form.addEventListener('submit', (event) => {
  event.preventDefault();
  void load();
});
for (const input of [genre, tag, short]) input.addEventListener('change', () => void load());
reset.addEventListener('click', () => {
  form.reset();
  sortValue = 'latest';
  void load();
});
more.addEventListener('click', () => void load(true));
window.addEventListener('popstate', () => {
  readUrl();
  void load();
});
const random = document.querySelector<HTMLButtonElement>('[data-submission-random]')!;
random.addEventListener('click', async () => {
  random.disabled = true;
  try {
    const rows = await rpc<Submission[]>('submission_feed', {
      p_sort: 'random',
      p_genre: genre.value,
      p_tag: tag.value,
      p_query: query.value.trim(),
      p_short: short.checked,
    });
    if (rows[0]) location.href = submissionUrl(rows[0].id);
    else state.textContent = '当前筛选下没有作品，换个条件再试试。';
  } catch (error) {
    console.error(error);
    state.textContent = '暂时没能翻到一篇，稍后再试。';
  } finally {
    random.disabled = false;
  }
});
readUrl();
void load();

document.querySelectorAll<HTMLButtonElement>('[data-feed-tab]').forEach((button) =>
  button.addEventListener('click', () => {
    sortValue = button.dataset.feedTab!;
    void load();
  }),
);
async function highlights() {
  const target = document.querySelector<HTMLElement>('[data-submission-highlights]')!;
  try {
    const data = await rpc<{ popular: Submission[]; topics: { tag: string; works: number }[] }>(
      'submission_highlights',
    );
    target.replaceChildren();
    data.popular.slice(0, 3).forEach((item, index) => {
      const row = el('article', '', 'spotlight__item');
      const content = el('div', '', 'spotlight__body');
      const identity = el('div', '', 'spotlight__by');
      identity.append(
        link(item.display_name, '/u/' + encodeURIComponent(item.username) + '/', 'spotlight__author'),
      );
      if (item.level) identity.append(levelBadge(item.level));
      if (item.author_verified) identity.append(authorBadge());
      const title = el('h3', '', 'spotlight__title');
      title.append(link(item.title, submissionUrl(item.id)));
      const stats = [
        [item.like_count, '点赞'],
        [item.bookmark_count ?? 0, '收藏'],
        [item.comment_count, '讨论'],
      ]
        .filter(([count]) => Number(count) > 0)
        .map(([count, label]) => count + ' ' + label)
        .join(' · ');
      content.append(
        identity,
        title,
        el('p', item.summary, 'spotlight__excerpt'),
        el('span', stats || '新发表', 'spotlight__stats'),
      );
      row.append(el('span', String(index + 1).padStart(2, '0'), 'spotlight__rank'), content);
      target.append(row);
    });
    if (!data.popular.length)
      target.append(
        emptySubmissions(
          '这里还空着，留给新作。',
          '还没有公开作品。发表后，你的文章会出现在下方列表中。',
        ),
      );
    const topics = document.querySelector<HTMLElement>('[data-submission-topics-list]')!;
    for (const item of data.topics)
      topics.append(
        link(
          '#' + item.tag + ' · ' + item.works,
          '/submissions/?tag=' + encodeURIComponent(item.tag) + '#submission-feed-title',
        ),
      );
    const panel = topics.closest<HTMLElement>('[data-submission-topics]');
    if (panel) panel.hidden = !data.topics.length;
  } catch {
    target.replaceChildren(el('p', '推荐暂时没有加载出来，下面仍可浏览与搜索作品。', 'spotlight__error'));
    const retry = el('button', '重新加载推荐', 'btn btn--line btn--sm spotlight__retry');
    retry.addEventListener('click', () => {
      retry.disabled = true;
      void highlights();
    });
    target.append(retry);
  }
}
void highlights();
