import { authorBadge } from '../lib/author';
import { levelBadge } from '../lib/growth';
import {
  submissionGenres,
  submissionUrl,
  isVerse,
  formatDate,
  formattedWriting,
  writingStyle,
  inlineWriting,
  type Submission,
} from '../lib/submissions';
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}
export function link(text: string, href: string, className = '') {
  const node = el('a', text, className);
  node.href = href;
  return node;
}
export function submissionCard(item: Submission) {
  const card = el('article', '', 'work-row submission-card');
  if (isVerse(item.genre)) card.classList.add('work-row--verse');
  card.dataset.submissionId = item.id;
  const main = el('div', '', 'work-row__main');
  const meta = el('p', '', 'work-row__meta');
  meta.append(
    el('span', submissionGenres[item.genre] || '作品', 'label'),
    el(
      'span',
      `${item.word_count.toLocaleString()} 字 · 约 ${Math.max(1, Math.ceil(item.word_count / 450))} 分钟`,
      'label',
    ),
  );
  const heading = el('h2', '', 'work-row__title');
  heading.append(link(item.title, submissionUrl(item.id)));
  main.append(meta, heading);
  if (item.summary) main.append(el('p', item.summary, 'work-row__excerpt'));
  if (item.tags.length) {
    const tags = el('div', '', 'work-row__tags');
    for (const tag of item.tags)
      tags.append(link('#' + tag, '/submissions/?tag=' + encodeURIComponent(tag)));
    main.append(tags);
  }
  const side = el('div', '', 'work-row__side');
  const identity = el('div', '', 'author-identity');
  identity.append(
    link(item.display_name, '/u/' + encodeURIComponent(item.username) + '/', 'work-row__author'),
  );
  if (item.level) identity.append(levelBadge(item.level));
  if (item.author_verified) identity.append(authorBadge());
  side.append(
    identity,
    el('span', formatDate(item.published_at) + ' · ' + item.like_count + ' 喜欢', 'work-row__stats'),
  );
  card.append(main, side);
  return card;
}
export function renderWriting(target: HTMLElement, body: string, genre: string, indent: boolean) {
  const prose = el('div', '', writingStyle(genre, indent).className);
  formattedWriting(body, genre).forEach((block, i) => {
    const node = el(
      block.kind === 'break'
        ? 'hr'
        : block.kind === 'heading'
          ? 'h2'
          : block.kind === 'quote'
            ? 'blockquote'
            : 'p',
    );
    node.id = (block.kind === 'heading' ? 'writing-section-' : 'writing-paragraph-') + i;
    node.dataset.paragraph = String(i);
    if (block.opening) node.classList.add('opening-paragraph');
    for (const part of inlineWriting(block.text))
      node.append(part.strong ? el('strong', part.text) : document.createTextNode(part.text));
    prose.append(node);
  });
  target.replaceChildren(prose);
}
export function emptySubmissions(title: string, message: string) {
  const node = el('div', '', 'submission-empty');
  node.append(el('h3', title), el('p', message));
  return node;
}
