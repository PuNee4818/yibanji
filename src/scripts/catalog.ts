const params = new URLSearchParams(location.search);
const buttons = document.querySelectorAll<HTMLButtonElement>('[data-genre-filter]');
function filter(value: string) {
  let count = 0;
  document.querySelectorAll<HTMLElement>('.catalog-grid li[data-genre]').forEach((li) => {
    li.hidden = !!value && li.dataset.genre !== value;
    if (!li.hidden) count++;
  });
  document
    .querySelectorAll<HTMLElement>('[data-volume]')
    .forEach(
      (section) =>
        (section.hidden = ![...section.querySelectorAll<HTMLElement>('li')].some(
          (li) => !li.hidden,
        )),
    );
  buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.genreFilter === value)));
  document.querySelector('[data-catalog-count]')!.textContent = '显示 ' + count + ' 篇';
}
buttons.forEach((b) =>
  b.addEventListener('click', () => {
    filter(b.dataset.genreFilter ?? '');
    const q = new URLSearchParams(location.search);
    if (b.dataset.genreFilter) q.set('genre', b.dataset.genreFilter);
    else q.delete('genre');
    history.replaceState(null, '', location.pathname + (q.size ? '?' + q : '') + location.hash);
  }),
);
const value = params.get('genre') ?? '';
filter(['poetry', 'essay', 'story', 'novel'].includes(value) ? value : '');
const volume = params.get('volume');
if (volume) {
  const section = [...document.querySelectorAll<HTMLElement>('[data-volume]')].find(
    (s) => s.dataset.volume === volume,
  );
  if (section) {
    filter('');
    requestAnimationFrame(() => section.scrollIntoView());
    history.replaceState(null, '', location.pathname + '#' + section.id);
  }
}

// Keep the volume index honest: highlight the section the reader is actually in.
const volumes = [...document.querySelectorAll<HTMLElement>('[data-volume]')];
const volumeLinks = [
  ...document.querySelectorAll<HTMLAnchorElement>('.catalog-volumes a'),
];
let spyFrame = 0;
function syncVolumeIndex() {
  const offset = 150;
  let current: HTMLElement | null = null;
  let currentTop = -Infinity;
  let currentLeft = Infinity;
  for (const section of volumes) {
    if (section.hidden || getComputedStyle(section).display === 'none') continue;
    const rect = section.getBoundingClientRect();
    if (rect.top > offset) continue;
    // 两列布局里同一行两卷顶部相同，取左侧那卷作为“当前”。
    if (rect.top > currentTop + 4 || (Math.abs(rect.top - currentTop) <= 4 && rect.left < currentLeft)) {
      current = section;
      currentTop = rect.top;
      currentLeft = rect.left;
    }
  }
  const visible = volumes.filter(
    (section) => !section.hidden && getComputedStyle(section).display !== 'none',
  );
  if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8)
    current = visible[visible.length - 1] ?? current;
  if (!current) current = visible[0] ?? null;
  if (!current) return;
  let activeLink: HTMLAnchorElement | null = null;
  for (const link of volumeLinks) {
    const active = link.getAttribute('href') === '#' + current.id;
    if (active) {
      link.setAttribute('aria-current', 'location');
      activeLink = link;
    } else {
      link.removeAttribute('aria-current');
    }
  }
  const nav = document.querySelector<HTMLElement>('.catalog-volumes');
  if (activeLink && nav && nav.scrollWidth > nav.clientWidth + 4) {
    nav.scrollTo({
      left: activeLink.offsetLeft - nav.clientWidth / 2 + activeLink.offsetWidth / 2,
      behavior: 'smooth',
    });
  }
}
function scheduleSync() {
  cancelAnimationFrame(spyFrame);
  spyFrame = requestAnimationFrame(syncVolumeIndex);
}
window.addEventListener('scroll', scheduleSync, { passive: true });
window.addEventListener('resize', scheduleSync);
syncVolumeIndex();
