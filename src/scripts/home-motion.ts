/* 首页的滚动编排：逐段入场、章节索引、九卷横向长卷。 */

const reduce = matchMedia('(prefers-reduced-motion: reduce)');

/* —— 逐段入场 —— */
const revealItems = [...document.querySelectorAll<HTMLElement>('[data-reveal]')];

if (!('IntersectionObserver' in window) || reduce.matches) {
  revealItems.forEach((item) => item.classList.add('is-in'));
} else {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
  );
  revealItems.forEach((item) => observer.observe(item));
}

/* —— 右侧章节索引 —— */
const actLinks = [...document.querySelectorAll<HTMLAnchorElement>('[data-act]')];
const scenes = actLinks
  .map((link) => document.getElementById(link.dataset.act ?? ''))
  .filter((scene): scene is HTMLElement => Boolean(scene));

function syncActs() {
  if (!scenes.length) return;
  const line = window.innerHeight * 0.42;
  let active = scenes[0]!;
  for (const scene of scenes) {
    if (scene.getBoundingClientRect().top <= line) active = scene;
  }
  for (const link of actLinks) {
    if (link.dataset.act === active.id) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
}

/* —— 九卷：滚动驱动的横向长卷 —— */
const shelf = document.querySelector<HTMLElement>('[data-volumes]');
const track = shelf?.querySelector<HTMLElement>('[data-volumes-track]');
let distance = 0;

function clamp(value: number) {
  return Math.max(0, Math.min(1, value));
}

function paintShelf() {
  if (!shelf || !track || distance <= 0) return;
  const progress = clamp(-shelf.getBoundingClientRect().top / distance);
  track.style.transform = `translate3d(${(-progress * distance).toFixed(2)}px, 0, 0)`;
  shelf.style.setProperty('--volumes-p', progress.toFixed(4));
}

function measureShelf() {
  if (!shelf || !track) return;
  const flat = reduce.matches || window.innerWidth <= 900;
  if (flat) {
    distance = 0;
    shelf.style.removeProperty('height');
    track.style.removeProperty('transform');
    shelf.style.removeProperty('--volumes-p');
    return;
  }
  distance = Math.max(0, track.scrollWidth - window.innerWidth);
  shelf.style.height = `${window.innerHeight + distance}px`;
  paintShelf();
}

/* —— 封面：缓慢上浮 —— */
const coverTitle = document.querySelector<HTMLElement>('.cover__title');
const coverPlate = document.querySelector<HTMLElement>('.cover__plate');

function paintCover() {
  if (reduce.matches) return;
  const y = Math.min(window.scrollY, 900);
  if (coverTitle) {
    coverTitle.style.transform = `translate3d(0, ${(y * 0.1).toFixed(1)}px, 0)`;
    coverTitle.style.opacity = String(Math.max(0.15, 1 - y / 760));
  }
  if (coverPlate) {
    coverPlate.style.transform = `translate3d(0, ${(y * -0.035).toFixed(1)}px, 0)`;
  }
}

let queued = false;

function onScroll() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    syncActs();
    paintShelf();
    paintCover();
  });
}

window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', () => {
  measureShelf();
  onScroll();
});
reduce.addEventListener('change', () => {
  measureShelf();
  onScroll();
});

const resizeObserver = new ResizeObserver(() => {
  measureShelf();
});
if (track) resizeObserver.observe(track);

measureShelf();
syncActs();
paintCover();
