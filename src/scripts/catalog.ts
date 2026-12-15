const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-genre-filter]')];
const volumes = [...document.querySelectorAll<HTMLElement>('[data-volume]')];
const index = document.querySelector<HTMLDetailsElement>('.catalog-index')!;
const countLabel = document.querySelector<HTMLElement>('[data-catalog-count]')!;
const empty = document.querySelector<HTMLElement>('[data-catalog-empty]')!;
const narrow = matchMedia('(max-width: 900px)');
const query = document.querySelector<HTMLInputElement>('[data-catalog-query]')!;
const normalize = (value: string) => value.toLocaleLowerCase().replace(/\s+/g, '');

const entries = volumes.map((section) => ({
  section,
  rows: [...section.querySelectorAll<HTMLElement>('li[data-genre]')].map((row) => ({
    row,
    text: normalize(
      (row.querySelector('.work__title')?.textContent ?? '') +
        ' ' +
        (row.querySelector('.work__author')?.textContent ?? ''),
    ),
  })),
  link: index.querySelector<HTMLAnchorElement>(`a[href="#${CSS.escape(section.id)}"]`)!,
}));
let visible = entries;
let frame = 0;

function syncIndex() {
  frame = 0;
  const top = (document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0) + 44;
  const current =
    visible.findLast(({ section }) => section.getBoundingClientRect().top <= top) ?? visible[0];
  for (const item of visible) {
    if (item === current) item.link.setAttribute('aria-current', 'location');
    else item.link.removeAttribute('aria-current');
  }
}

function scheduleSync() {
  if (!frame) frame = requestAnimationFrame(syncIndex);
}

function render(genre: string) {
  let total = 0;
  const keyword = normalize(query.value);
  visible = entries.filter(({ section, rows, link }) => {
    let count = 0;
    for (const { row, text } of rows) {
      row.hidden = (genre !== '' && row.dataset.genre !== genre) || !text.includes(keyword);
      if (!row.hidden) count++;
    }
    section.querySelector('[data-section-count]')!.textContent = count + ' 篇';
    total += count;
    section.hidden = link.hidden = count === 0;
    link.querySelector('[data-volume-count]')!.textContent = String(count);
    link.removeAttribute('aria-current');
    return count > 0;
  });
  for (const button of buttons) {
    button.setAttribute('aria-pressed', String(button.dataset.genreFilter === genre));
  }
  countLabel.textContent = `${total} 篇作品`;
  empty.hidden = total > 0;
  index.hidden = total === 0;
  scheduleSync();
}

function renderLocation() {
  const url = new URL(location.href);
  const legacy = entries.find(
    ({ section }) => section.dataset.volume === url.searchParams.get('volume'),
  );
  if (legacy) {
    url.searchParams.delete('q');
    url.searchParams.delete('volume');
    url.searchParams.delete('genre');
    url.hash = legacy.section.id;
    history.replaceState(history.state, '', url);
  }
  query.value = (url.searchParams.get('q') ?? '').slice(0, 64);
  const genre = url.searchParams.get('genre') ?? '';
  render(buttons.some((button) => button.dataset.genreFilter === genre) ? genre : '');
  if (legacy) requestAnimationFrame(() => legacy.section.scrollIntoView());
}

for (const button of buttons) {
  button.addEventListener('click', () => {
    const genre = button.dataset.genreFilter ?? '';
    if (button.getAttribute('aria-pressed') === 'true') return;
    const url = new URL(location.href);
    if (genre) url.searchParams.set('genre', genre);
    else url.searchParams.delete('genre');
    render(genre);
    if (!visible.some(({ section }) => '#' + section.id === url.hash)) url.hash = '';
    history.pushState(history.state, '', url);
  });
}

query.addEventListener('input', () => {
  const url = new URL(location.href);
  if (query.value.trim()) url.searchParams.set('q', query.value.trim());
  else url.searchParams.delete('q');
  url.hash = '';
  history.replaceState(history.state, '', url);
  render(buttons.find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.genreFilter ?? '');
});

for (const { link, section } of entries) {
  link.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (narrow.matches) index.open = false;
    section.querySelector('h2')?.focus({ preventScroll: true });
  });
}

function setIndexLayout() {
  index.open = !narrow.matches;
}
setIndexLayout();
narrow.addEventListener('change', setIndexLayout);
window.addEventListener('scroll', scheduleSync, { passive: true });
window.addEventListener('resize', scheduleSync);
window.addEventListener('popstate', renderLocation);
renderLocation();
