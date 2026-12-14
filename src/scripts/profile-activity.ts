import { rpc, supabase } from '../lib/supabase';
import { discussionCard } from './discussion-render';
import { submissionCard, el, link } from './submission-ui';
import type { Submission } from '../lib/submissions';
import type { Discussion } from '../lib/discussion';

const emptyStates = {
  works: ['发布作品', '写一篇文章', '/write/'],
  posts: ['发布帖子', '发个帖子', '/community/new/'],
  comments: ['留下评论', '去读一篇', '/catalog/'],
} as const;
type Stream = keyof typeof emptyStates | 'catalog';

export function setupActivity(
  root: HTMLElement,
  viewer: string | undefined,
  owner: boolean,
  setMode: (preview: boolean) => void,
) {
  const id = root.dataset.profileId!;
  const tabs = Array.from(root.querySelectorAll<HTMLAnchorElement>('[data-profile-stream]'));
  const catalog = root.querySelector<HTMLElement>('.profile-catalog-works');
  const more = root.querySelector<HTMLButtonElement>('[data-profile-more]')!;
  const activity = root.querySelector<HTMLElement>('[data-profile-activity]')!;
  const notice = root.querySelector<HTMLButtonElement>('[data-profile-preview-exit]')!;
  const previewButton = root.querySelector<HTMLButtonElement>('[data-profile-preview]')!;
  let stream: Stream,
    preview = false,
    page = 0,
    request = 0;
  function address(name: string) {
    const params = new URLSearchParams({ stream: name });
    if (preview) params.set('view', 'public');
    return '?' + params;
  }
  function empty(name: keyof typeof emptyStates) {
    const [verb, title, href] = emptyStates[name];
    const self = owner && !preview;
    const template = root.querySelector<HTMLTemplateElement>('[data-profile-empty]')!;
    const box = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
    box.append(el('p', (self ? '你' : '这位书友') + '还没有' + verb + '。'));
    if (self) box.append(link(title + ' →', href, 'link-btn'));
    return box;
  }
  function updateTabs() {
    for (const tab of tabs) {
      const name = tab.dataset.profileStream!;
      tab.href = address(name);
      if (name === stream) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    }
  }
  // A deleted post can also remove replies from the public comment count.
  if (owner)
    document.addEventListener('discussion-mutated', () => {
      for (const tab of tabs) {
        const countLabel = tab.querySelector('span');
        const name = tab.dataset.profileStream;
        if (!countLabel || (name !== 'posts' && name !== 'comments')) continue;
        void supabase
          .from('discussion_items')
          .select('id', { head: true, count: 'exact' })
          .eq('user_id', id)
          .eq('status', 'visible')
          .in('kind', name === 'posts' ? ['post'] : ['article', 'post_comment'])
          .then(({ count }) => {
            if (count !== null) countLabel.textContent = String(count);
          });
      }
    });
  async function render(append = false) {
    if (append && more.disabled) return;
    const version = ++request;
    const next = append ? page + 1 : 0;
    updateTabs();
    if (catalog) catalog.hidden = stream !== 'catalog';
    activity.hidden = stream === 'catalog';
    if (!append) {
      more.hidden = true;
      activity.replaceChildren();
    }
    if (stream === 'catalog') {
      activity.removeAttribute('aria-busy');
      return;
    }
    const current = stream;
    if (!append) activity.append(el('p', '正在加载…', 'profile-loading'));
    activity.setAttribute('aria-busy', 'true');
    activity.querySelector('.error-state')?.remove();
    more.disabled = true;
    try {
      const items =
        current === 'works'
          ? await rpc<Submission[]>('submission_feed', { p_user: id, p_page: next })
          : await rpc<Discussion[]>('community_topics', {
              p_user: id,
              p_page: next,
              p_tab: 'latest',
              p_stream: current,
            });
      if (version !== request) return;
      const batch = document.createDocumentFragment();
      for (const item of items) {
        if ('genre' in item) {
          if (activity.querySelector('[data-submission-id="' + CSS.escape(item.id) + '"]'))
            continue;
          const work = submissionCard(item);
          work.querySelector('.author-identity')?.remove();
          batch.append(work);
        } else {
          if (activity.querySelector('#comment-' + CSS.escape(item.id))) continue;
          const card = discussionCard(item, preview ? undefined : viewer, () => render());
          // The author and badges are already shown in the profile masthead.
          card.querySelector('.discussion-byline')?.remove();
          const kind = card.querySelector('.discussion-kind')!;
          card.querySelector('.discussion-meta')!.prepend(kind);
          if (preview) {
            card.querySelector('.discussion-overflow')?.remove();
            card
              .querySelectorAll<HTMLButtonElement>('.discussion-actions button')
              .forEach((b) => (b.disabled = true));
          }
          batch.append(card);
        }
      }
      if (!append) activity.replaceChildren();
      activity.append(batch);
      if (!items.length && !append) activity.append(empty(current));
      page = next;
      more.hidden = items.length < 20;
    } catch {
      if (version !== request) return;
      activity.querySelector('.profile-loading')?.remove();
      more.hidden = true;
      const box = el('div', '暂时无法读取公开内容。', 'error-state');
      const retry = el('button', '重试', 'link-btn');
      retry.onclick = () => void render(append);
      box.append(retry);
      activity.append(box);
    } finally {
      if (version === request) {
        more.disabled = false;
        activity.setAttribute('aria-busy', 'false');
      }
    }
  }
  function restore() {
    const params = new URLSearchParams(location.search);
    const selected = tabs.find((t) => t.dataset.profileStream === params.get('stream'));
    stream = (selected?.dataset.profileStream ?? root.dataset.defaultStream) as Stream;
    preview = owner && params.get('view') === 'public';
    setMode(preview);
    void render();
  }
  function toggle(on: boolean) {
    if (!owner) return;
    preview = on;
    history.replaceState(null, '', address(stream));
    setMode(on);
    (on ? notice : previewButton).focus();
    void render();
  }
  previewButton.onclick = () => toggle(true);
  notice.onclick = () => toggle(false);
  tabs.forEach(
    (tab) =>
      (tab.onclick = (e) => {
        if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        if (stream === tab.dataset.profileStream) return;
        stream = tab.dataset.profileStream as Stream;
        history.pushState(null, '', address(stream));
        void render();
      }),
  );
  more.onclick = () => void render(true);
  window.addEventListener('popstate', restore);
  restore();
}
