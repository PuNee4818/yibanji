import { rpc, getCurrentUser } from '../../lib/supabase';
import { listLocalWriting } from '../../lib/writing-storage';
import { submissionUrl, type Submission, type WritingDraft } from '../../lib/submissions';
import { el, link } from '../submission-ui';
import { discussionUrl, type Discussion } from '../../lib/discussion';

function feedLink(title: string, author: string, href: string) {
  const a = link('', href);
  a.append(el('span', title), el('small', author));
  return a;
}

async function loadRecent(
  target: HTMLElement,
  name: string,
  empty: string,
  fetchLinks: () => Promise<HTMLAnchorElement[]>,
) {
  target.setAttribute('aria-busy', 'true');
  try {
    const links = await fetchLinks();
    target.replaceChildren(...links);
    if (!links.length) target.textContent = empty;
  } catch {
    const message = el('p', name + '暂时无法加载。', 'recent-error');
    const retry = el('button', '重试', 'link-btn');
    retry.type = 'button';
    retry.onclick = () => {
      retry.disabled = true;
      retry.textContent = '正在加载…';
      void loadRecent(target, name, empty, fetchLinks);
    };
    message.append(retry);
    target.replaceChildren(message);
  } finally {
    target.setAttribute('aria-busy', 'false');
  }
}

void loadRecent(
  document.querySelector('[data-home-submissions]')!,
  '来稿',
  '还没有新来稿。',
  async () => {
    const rows = await rpc<Submission[]>('submission_feed');
    return rows
      .slice(0, 3)
      .map((row) => feedLink(row.title, row.display_name, submissionUrl(row.id)));
  },
);
void loadRecent(
  document.querySelector('[data-recent-discussions]')!,
  '最近讨论',
  '还没有新的讨论，读完一篇来聊两句吧。',
  async () => {
    const rows = await rpc<Discussion[]>('community_topics', {
      p_stream: 'posts',
      p_tab: 'latest',
      p_page: 0,
    });
    return rows
      .slice(0, 3)
      .map((row) => feedLink(row.title || row.content, row.display_name, discussionUrl(row)));
  },
);

void getCurrentUser().then(async (user) => {
  const local = listLocalWriting(user?.id || 'guest').filter(
    (row) => row.dirty || !row.draft.revision,
  );
  let id = local[0]?.draft.id;
  if (user) {
    try {
      const rows = await rpc<WritingDraft[]>('my_writing');
      const draft = rows.find(
        (row) =>
          row.status === 'draft' ||
          (row.status === 'published' && row.revision !== row.published_revision),
      );
      if (draft && (!local[0] || Date.parse(draft.updated_at!) > local[0].savedAt)) id = draft.id;
    } catch {
      /* Local drafts can still be continued. */
    }
  }
  if (id) {
    const resume = document.querySelector<HTMLAnchorElement>('[data-home-writing-resume]')!;
    resume.href = '/write/?draft=' + id;
    resume.hidden = false;
  }
});
