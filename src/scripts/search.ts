import { searchHits, type SearchArticle, type Result } from '../lib/search';
import { parseBookmarks, readStorage, writeStorage } from '../lib/storage';
import { genreNames, type Genre } from '../lib/presentation';
let accountBookmarks: string[] | null = null;
let bookmarkRequest: Promise<void> | undefined;
function loadBookmarks() {
  return (bookmarkRequest ??= (async () => {
    const { getCurrentUser, supabase } = await import('../lib/supabase');
    const user = await getCurrentUser();
    if (!user) return;
    const { data, error } = await supabase
      .from('bookmarks')
      .select('article_id')
      .eq('user_id', user.id)
      .abortSignal(AbortSignal.timeout(5000));
    if (!error) accountBookmarks = data.map((row) => row.article_id);
    else bookmarkRequest = undefined;
  })().catch(() => {
    bookmarkRequest = undefined;
  }));
}
document.addEventListener('bookmarks-changed', () => {
  accountBookmarks = null;
  bookmarkRequest = undefined;
});
let indexPromise: Promise<SearchArticle[]> | undefined;
function index() {
  return (indexPromise ??= fetch('/search-index.json')
    .then((r) => {
      if (!r.ok) throw new Error('文集索引暂时无法加载');
      return r.json();
    })
    .catch((e) => {
      indexPromise = undefined;
      throw e;
    }));
}
function highlight(el: Element, text: string, query: string) {
  const words = query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  let position = 0;
  const lower = text.toLocaleLowerCase();
  while (position < text.length) {
    let start = -1;
    let word = '';
    for (const w of words) {
      const i = lower.indexOf(w, position);
      if (i >= 0 && (start < 0 || i < start)) {
        start = i;
        word = w;
      }
    }
    if (start < 0) {
      el.append(document.createTextNode(text.slice(position)));
      break;
    }
    el.append(document.createTextNode(text.slice(position, start)));
    const mark = document.createElement('mark');
    mark.textContent = text.slice(start, start + word.length);
    el.append(mark);
    position = start + word.length;
  }
}
function recentQueries(): string[] {
  try {
    const values = JSON.parse(readStorage('yb_search_history') ?? '[]');
    return Array.isArray(values) ? values.filter((v) => typeof v === 'string').slice(0, 6) : [];
  } catch {
    return [];
  }
}
document.querySelectorAll<HTMLElement>('[data-search-panel]').forEach((panel) => {
  const form = panel.querySelector<HTMLFormElement>('form')!;
  const input = panel.querySelector<HTMLInputElement>('[data-query]')!;
  const source = panel.querySelector<HTMLSelectElement>('[data-search-source]')!;
  const genre = panel.querySelector<HTMLSelectElement>('[data-search-genre]')!;
  const list = panel.querySelector<HTMLElement>('[data-search-results]')!;
  const state = panel.querySelector<HTMLElement>('[data-search-state]')!;
  const more = panel.querySelector<HTMLButtonElement>('[data-search-more]')!;
  const preview = panel.querySelector<HTMLElement>('[data-search-preview]')!;
  const previewBody = panel.querySelector<HTMLElement>('[data-preview-body]')!;
  const historyBox = panel.querySelector<HTMLElement>('[data-search-history]')!;
  const starters = panel.querySelector<HTMLElement>('[data-search-starters]');
  const clearFilters = panel.querySelector<HTMLButtonElement>('[data-clear-search]')!;
  const browse = document.querySelector<HTMLElement>('.search-browse');
  const full = panel.dataset.full === 'true';
  let version = 0;
  let controller: AbortController | undefined;
  let debounce: ReturnType<typeof setTimeout>;
  let results: Result[] = [];
  let remotePage = 0;
  let localLimit = 30;
  let remoteMore = false;
  let selectedTrigger: HTMLElement | undefined;
  let errors: string[] = [];
  function closePreview() {
    preview.hidden = true;
    (selectedTrigger?.isConnected ? selectedTrigger : input).focus();
    selectedTrigger = undefined;
  }
  panel.querySelector('[data-preview-close]')?.addEventListener('click', closePreview);
  function history() {
    historyBox.replaceChildren();
    for (const query of recentQueries()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = query;
      button.addEventListener('click', () => {
        input.focus();
        input.value = query;
        void search();
      });
      historyBox.append(button);
    }
    if (historyBox.childElementCount) {
      const caption = document.createElement('span');
      caption.className = 'label';
      caption.textContent = '最近搜索';
      historyBox.prepend(caption);
      const clear = document.createElement('button');
      clear.type = 'button';
      clear.className = 'btn btn--quiet';
      clear.textContent = '清空记录';
      clear.addEventListener('click', () => {
        writeStorage('yb_search_history', '[]');
        history();
      });
      historyBox.append(clear);
    }
  }
  function remember() {
    const q = input.value.trim();
    if (q) {
      writeStorage(
        'yb_search_history',
        JSON.stringify([q, ...recentQueries().filter((v) => v !== q)].slice(0, 6)),
      );
      history();
    }
  }
  function render() {
    list.replaceChildren();
    const query = input.value.trim();
    const bookmarks = accountBookmarks ?? parseBookmarks(readStorage('yb_favs'));
    for (const result of results) {
      const li = document.createElement('li');
      li.className = 'search-result';
      const a = document.createElement('a');
      a.href = result.href;
      highlight(a, result.title, query);
      a.addEventListener('click', remember);
      const meta = document.createElement('small');
      meta.textContent =
        result.meta +
        (result.articleId && bookmarks.includes(result.articleId)
          ? accountBookmarks
            ? ' · 账号已收藏'
            : ' · 本机已收藏'
          : '');
      const p = document.createElement('p');
      highlight(p, result.text, query);
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = '预览';
      button.setAttribute('aria-label', '预览 ' + result.title);
      button.addEventListener('click', () => {
        selectedTrigger = button;
        previewBody.replaceChildren();
        const title = document.createElement('h3');
        title.textContent = result.title;
        const info = document.createElement('small');
        info.textContent = result.meta;
        previewBody.append(title, info);
        for (const text of result.preview) {
          const p = document.createElement('p');
          highlight(p, text, query);
          previewBody.append(p);
        }
        const open = document.createElement('a');
        open.href = result.href;
        open.className = 'btn btn--line btn--sm';
        open.textContent = '打开命中位置 →';
        open.addEventListener('click', remember);
        previewBody.append(open);
        preview.hidden = false;
        preview.scrollTop = 0;
        if (full && matchMedia('(max-width:899px)').matches)
          preview.scrollIntoView({ block: 'start' });
        preview.querySelector<HTMLButtonElement>('[data-preview-close]')?.focus();
      });
      li.append(a, meta, p, button);
      list.append(li);
    }
    state.textContent = results.length
      ? '找到 ' + results.length + ' 条结果' + (errors.length ? ' · ' + errors.join('；') : '')
      : errors.length
        ? errors.join('；')
        : '没有找到，试试篇名、作者或一句原文。';
    if (errors.length) {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'link-btn search-retry';
      retry.textContent = '重试未完成的搜索';
      retry.addEventListener('click', () => void search());
      const li = document.createElement('li');
      li.className = 'search-retry-row';
      li.append(retry);
      list.append(li);
    }
  }
  async function search(append = false) {
    const pageBefore = remotePage;
    const request = ++version;
    controller?.abort();
    controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]);
    const query = input.value.trim();
    if (!append) {
      results = [];
      remotePage = 0;
      localLimit = 30;
      list.replaceChildren();
      preview.hidden = true;
    }
    void loadBookmarks().then(() => {
      if (request === version && results.length) render();
    });
    errors = [];
    remoteMore = false;
    more.hidden = true;
    genre.disabled = !['works', 'all', 'submissions'].includes(source.value);
    genre.closest<HTMLElement>('.search-scope__item')!.hidden = genre.disabled;
    if (genre.disabled) genre.value = '';
    const inBook = source.value === 'works';
    for (const option of genre.options) {
      option.hidden = inBook && !!option.value && !(option.value in genreNames);
      if (option.hidden && option.selected) genre.value = '';
    }
    input.placeholder =
      source.value === 'people'
        ? '昵称或用户名'
        : source.value === 'community'
          ? '帖子标题或讨论内容'
          : '篇名、作者，或记得的一句话';
    if (starters)
      starters.hidden = !!query || !!genre.value || !['works', 'all'].includes(source.value);
    if (full && browse) browse.hidden = !!query || !inBook || !!genre.value;
    clearFilters.hidden = inBook && !genre.value;
    historyBox.hidden = !!query;
    const allLink = panel.closest('dialog')?.querySelector<HTMLAnchorElement>('[data-all-search]');
    if (allLink)
      allLink.href =
        '/search/?' + new URLSearchParams({ q: query, source: source.value, genre: genre.value });
    if (!query) {
      state.textContent =
        full && (!inBook || genre.value)
          ? '输入关键词搜索' + (source.selectedOptions[0]?.textContent ?? '') + '。'
          : '';
      if (full) historyReplace();
      return;
    }
    state.textContent = '正在寻找…';
    if (full) historyReplace();
    function current() {
      return request === version;
    }
    if (['works', 'all'].includes(source.value)) {
      try {
        const data = await index();
        if (!current()) return;
        const hits = searchHits(data, query).filter(
          (h) => !genre.value || h.article.genre === genre.value,
        );
        const local = hits.slice(0, localLimit).map((h) => ({
          key: 'work:' + h.article.id,
          title: h.article.title,
          meta:
            h.article.author +
            ' · ' +
            h.article.category +
            ' · ' +
            genreNames[(h.article.genre ?? 'essay') as Genre] +
            ' · ' +
            h.label,
          text: h.snippet,
          href: h.href,
          articleId: h.article.id,
          preview: h.article.units?.some((u) => u.href === h.href)
            ? h.article.units.filter((u) => u.href === h.href).map((u) => u.text)
            : [h.snippet],
        }));
        results = [...local, ...results.filter((r) => !r.key.startsWith('work:'))];
        render();
        more.hidden = hits.length <= localLimit;
      } catch {
        if (current()) errors.push('文集暂时无法加载，请重试');
      }
    }

    if (source.value !== 'works') {
      try {
        const { searchRemote } = await import('../lib/search-remote');
        if (!current()) return;
        const batch = await searchRemote({
          source: source.value,
          query,
          genre: genre.value,
          page: remotePage,
          signal,
        });
        if (!current()) return;
        results.push(...batch.results);
        errors.push(...batch.errors);
        remoteMore = batch.remoteMore;
      } catch {
        if (current()) errors.push('社区来源暂时不可用，文集仍可搜索');
      }
    }
    if (!current()) return;
    results = [...new Map(results.map((r) => [r.key, r])).values()];
    render();
    more.hidden = more.hidden && !remoteMore;
    if (append && errors.length) remotePage = Math.max(0, pageBefore - 1);
  }
  function historyReplace() {
    const params = new URLSearchParams();
    if (input.value.trim()) params.set('q', input.value.trim());
    if (source.value !== 'works') params.set('source', source.value);
    if (genre.value) params.set('genre', genre.value);
    window.history.replaceState(null, '', location.pathname + (params.size ? '?' + params : ''));
  }
  input.addEventListener('input', () => {
    clearTimeout(debounce);
    version++;
    controller?.abort();
    debounce = setTimeout(() => void search(), 180);
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    clearTimeout(debounce);
    remember();
    void search();
  });
  panel.querySelectorAll<HTMLButtonElement>('[data-search-suggest]').forEach((button) =>
    button.addEventListener('click', () => {
      input.focus();
      input.value = button.dataset.searchSuggest ?? '';
      clearTimeout(debounce);
      void search();
    }),
  );
  clearFilters.addEventListener('click', () => {
    source.value = 'works';
    genre.value = '';
    input.focus();
    void search();
  });
  for (const select of [source, genre])
    select.addEventListener('change', () => {
      clearTimeout(debounce);
      void search();
    });
  more.addEventListener('click', () => {
    remotePage++;
    localLimit += 30;
    void search(true);
  });
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !preview.hidden) {
      e.preventDefault();
      e.stopPropagation();
      closePreview();
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (
        e.target !== input &&
        !(e.target instanceof Element && e.target.matches('.search-result > a'))
      )
        return;
      const links = [...list.querySelectorAll<HTMLAnchorElement>('.search-result > a')];
      const position = links.indexOf(document.activeElement as HTMLAnchorElement);
      const next =
        e.key === 'ArrowDown'
          ? Math.min(links.length - 1, position + 1)
          : Math.max(0, position - 1);
      if (links[next]) {
        e.preventDefault();
        links[next].focus();
      }
    }
  });
  panel.addEventListener('search-opened', () => {
    history();
    void search();
  });
  panel.addEventListener('search-reset', () => {
    clearTimeout(debounce);
    version++;
    controller?.abort();
    preview.hidden = true;
    selectedTrigger = undefined;
  });
  panel.closest('dialog')?.addEventListener('cancel', (event) => {
    if (!preview.hidden) {
      event.preventDefault();
      closePreview();
    }
  });
  if (full) {
    const p = new URLSearchParams(location.search);
    input.value = (p.get('q') ?? '').slice(0, 100);
    source.value = ['all', 'community', 'people', 'submissions'].includes(p.get('source') ?? '')
      ? p.get('source')!
      : 'works';
    genre.value = p.get('genre') ?? '';
    void search();
  }
  history();
});
const dialog = document.querySelector<HTMLDialogElement>('#search-dialog')!;
let opener: HTMLElement | null = null;
function open() {
  if (dialog.open) return;
  opener = document.activeElement as HTMLElement;
  dialog.showModal();
  dialog.querySelector('[data-search-panel]')?.dispatchEvent(new Event('search-opened'));
  dialog.querySelector<HTMLInputElement>('[data-query]')?.focus();
}
document.querySelectorAll('[data-search-open]').forEach((a) =>
  a.addEventListener('click', (e) => {
    if (!(e instanceof MouseEvent) || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    open();
  }),
);
document.addEventListener('open-search', open);
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect();
    const p = e as MouseEvent;
    if (p.clientX < r.left || p.clientX > r.right || p.clientY < r.top || p.clientY > r.bottom)
      dialog.close();
  }
});
dialog.addEventListener('close', () => {
  dialog.querySelector('[data-search-panel]')?.dispatchEvent(new Event('search-reset'));
  opener?.focus();
});
