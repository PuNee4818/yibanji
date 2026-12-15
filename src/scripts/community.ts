import { plainClick, retryNotice, setListQuery } from './list-navigation';
import { readingUrl } from '../lib/reading';
import { supabase, rpc, getCurrentUser } from '../lib/supabase';
import type { Discussion } from '../lib/discussion';
import { discussionCard } from './discussion-render';
async function initializeCommunity() {
  const user = await getCurrentUser();
  const list = document.querySelector<HTMLElement>('[data-feed]');
  if (list) {
    const validTab = (value: string | null) =>
      ['hot', 'latest', 'following'].includes(value ?? '') ? value! : 'latest';
    const stream =
      document.querySelector<HTMLElement>('[data-community-stream]')!.dataset.communityStream!;
    const topicSelect = document.querySelector<HTMLSelectElement>('[data-feed-topic]');
    let topic = new URLSearchParams(location.search).get('topic') ?? '';
    if (!topicSelect) topic = '';
    if (topicSelect) {
      topicSelect.value = topic;
      topic = topicSelect.value;
    }
    function address(sort = tab, filter = topic) {
      const params = new URLSearchParams({ tab: sort });
      if (filter) params.set('topic', filter);
      return params;
    }
    let tab = validTab(new URLSearchParams(location.search).get('tab'));
    let page = 0;
    let request = 0;
    let loading = false;
    const more = document.querySelector<HTMLButtonElement>('[data-more-feed]')!;
    const description = document.querySelector('[data-feed-description]')!;
    function selected() {
      document.querySelectorAll<HTMLAnchorElement>('[data-feed-tab]').forEach((a) => {
        a.href = '?' + address(a.dataset.feedTab);
        if (a.dataset.feedTab === tab) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
      description.textContent =
        tab === 'hot'
          ? '最近七天，受到关注的' + (stream === 'posts' ? '帖子。' : '文章评论。')
          : tab === 'latest'
            ? stream === 'posts'
              ? '帖子按发布时间排列。'
              : '作品下的评论，按时间排列。'
            : '只看你关注的书友。';
    }
    function empty() {
      const box = document.createElement('div');
      box.className = 'empty-state';
      const p = document.createElement('p');
      p.textContent =
        tab === 'hot'
          ? '最近七天还没有热门讨论。'
          : tab === 'following'
            ? '这里还没有关注的书友动态。'
            : '还没有新的讨论。想聊什么，可以先开个话题。';
      const a = document.createElement('a');
      a.href =
        tab === 'latest' ? (stream === 'posts' ? '/community/new/' : '/catalog/') : '?tab=latest';

      a.textContent =
        tab === 'latest'
          ? stream === 'posts'
            ? '发布第一篇帖子 →'
            : '挑一篇文章来读 →'
          : '看看最新内容 →';
      if (topic) {
        p.textContent = '“' + topic + '”下暂时没有符合条件的帖子。';
        a.href = '?' + address(tab, '');
        a.textContent = '查看全部话题 →';
      }
      a.className = 'btn btn--line btn--sm';
      box.append(p, a);
      return box;
    }
    async function refresh(append = false) {
      if (append && loading) return;
      const version = ++request;
      const targetPage = append ? page + 1 : page;
      loading = true;
      more.disabled = true;
      selected();
      more.hidden = true;
      list!.querySelector('.error-state')?.remove();
      if (!append && page === 0) {
        const loader = document.createElement('div');
        loader.className = 'skeleton';
        list!.replaceChildren(loader);
      }
      list!.setAttribute('aria-busy', 'true');
      if (tab === 'following' && !user) {
        list!.replaceChildren();
        const p = document.createElement('p');
        p.className = 'empty-state';
        p.textContent = '登录后，看看你关注的书友最近聊了什么。';
        const a = document.createElement('a');
        a.href = '/auth/?next=' + encodeURIComponent(location.pathname + '?' + address());
        a.textContent = '登录查看 →';
        p.append(document.createElement('br'), a);
        list!.append(p);
        list!.setAttribute('aria-busy', 'false');
        more.hidden = true;
        loading = false;
        more.disabled = false;
        return;
      }
      try {
        const groups = await Promise.all(
          (append ? [targetPage] : Array.from({ length: targetPage + 1 }, (_, i) => i)).map((p) =>
            rpc<Discussion[]>('community_topics', {
              p_stream: stream,
              p_tab: tab,
              p_topic: topic || null,
              p_page: p,
            }),
          ),
        );
        if (version !== request) return;
        if (!append) list!.replaceChildren();
        page = targetPage;
        const rows = groups.flat();
        if (!rows.length && !append) list!.append(empty());
        for (const row of rows) {
          if (list!.querySelector('#comment-' + CSS.escape(row.id))) continue;
          const card = discussionCard(row, user?.id, () => refresh());
          const kind = card.querySelector('.discussion-kind')!;
          if (row.kind === 'post' && topicSelect) {
            const tag = document.createElement('a');
            tag.className = 'topic-link';
            tag.textContent = row.topic || '闲谈';
            tag.href = '?' + address(tab, tag.textContent);
            tag.addEventListener('click', (event) => {
              if (!plainClick(event)) return;
              event.preventDefault();
              topicSelect.value = tag.textContent!;
              topicSelect.dispatchEvent(new Event('change'));
              topicSelect.focus();
            });
            card.querySelector('.discussion-meta')!.append(tag);
          }
          kind.remove();
          list!.append(card);
        }
        description.textContent +=
          ' 已显示 ' + list!.querySelectorAll('.discussion-card').length + ' 条。';
        more.hidden = groups[groups.length - 1]!.length < 20;
      } catch (error) {
        if (version !== request) return;
        list!.querySelector('.skeleton')?.remove();
        description.textContent = '讨论加载失败';
        list!.append(retryNotice((error as Error).message, () => void refresh(append)));
      } finally {
        if (version === request) {
          list!.setAttribute('aria-busy', 'false');
          loading = false;
          more.disabled = false;
        }
      }
    }
    document.querySelectorAll<HTMLAnchorElement>('[data-feed-tab]').forEach((a) =>
      a.addEventListener('click', (event) => {
        if (!plainClick(event)) return;
        event.preventDefault();
        tab = validTab(a.dataset.feedTab ?? null);
        page = 0;
        setListQuery(address());
        void refresh();
      }),
    );
    window.addEventListener('popstate', () => {
      tab = validTab(new URLSearchParams(location.search).get('tab'));
      topic = new URLSearchParams(location.search).get('topic') ?? '';
      if (!topicSelect) topic = '';
      if (topicSelect) {
        topicSelect.value = topic;
        topic = topicSelect.value;
      }
      page = 0;
      void refresh();
    });
    more.addEventListener('click', () => void refresh(true));
    topicSelect?.addEventListener('change', () => {
      topic = topicSelect.value;
      page = 0;
      setListQuery(address());
      void refresh();
    });
    void refresh();
  }
  const highlights = document.querySelector('[data-highlights]');
  if (highlights) {
    try {
      const [data, { data: discussed, error }] = await Promise.all([
        rpc<{
          hot: { id: string; title: string; author: string; discussions: number }[];
          eggs: { id: string; title: string; eggs: number }[];
        }>('community_highlights'),
        supabase
          .from('article_stats')
          .select('comment_count,article:articles!inner(id,title,active)')
          .eq('article.active', true)
          .gt('comment_count', 0)
          .order('comment_count', { ascending: false })
          .limit(5)
          .overrideTypes<
            { comment_count: number; article: { id: string; title: string; active: boolean } }[],
            { merge: false }
          >(),
      ]);
      if (error) throw error;
      const most = (discussed ?? []).map((row) => ({
        ...row.article,
        discussions: row.comment_count,
      }));
      highlights.replaceChildren();
      for (const [label, rows] of [
        ['本周热文', data.hot],
        ['讨论最多', most],
        ['鸡蛋横飞', data.eggs],
      ] as const) {
        if (!rows.length) continue;
        const h = document.createElement('h2');
        h.textContent = label;
        highlights.append(h);
        const ranking = document.createElement('ol');
        highlights.append(ranking);
        for (const row of rows) {
          const p = document.createElement('li');
          const a = document.createElement('a');
          a.href = readingUrl(row.id);
          a.textContent = row.title;
          const count = document.createElement('small');
          count.textContent = 'eggs' in row ? row.eggs + ' 枚' : row.discussions + ' 条讨论';
          a.append(count);
          p.append(a);
          ranking.append(p);
        }
      }
    } catch {
      highlights.replaceChildren();
      const note = document.createElement('p');
      note.textContent = '社区热点暂时无法加载。';
      highlights.append(note);
    }
  }
  const post = document.querySelector<HTMLElement>('[data-post-id]');
  if (post) {
    const id = post.dataset.postId!;
    const render = async () => {
      const { data, error } = await supabase
        .from('discussion_items')
        .select('*')
        .eq('kind', 'post')
        .eq('id', id)
        .maybeSingle();
      if (!error && (!data || data.status !== 'visible')) {
        location.replace('/community/');
        return;
      }
      if (error) {
        document
          .querySelector('[data-post-body]')!
          .replaceChildren(retryNotice('帖子暂时无法加载。', () => void render()));
        return;
      }
      if (data) {
        const heading = document.querySelector('[data-post-title]');
        if (heading) heading.textContent = data.title || '书友帖子';
        const target = document.querySelector('[data-post-body]')!;
        target.replaceChildren(
          discussionCard(data as Discussion, user?.id, render, undefined, true),
        );
      }
    };
    await render();
    if (user) void rpc('visit_community', { p_post: id }).catch(() => {});
  }
}
void initializeCommunity().catch(() => {
  document.querySelectorAll('[data-feed-description]').forEach((node) => {
    node.textContent = '讨论暂时无法加载，请刷新重试。';
  });
});
