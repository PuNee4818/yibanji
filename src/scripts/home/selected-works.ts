import { readStorage, writeStorage } from '../../lib/storage';

const controls = document.querySelector<HTMLElement>('.selected__switch')!;
const buttons = [...controls.querySelectorAll('button')];
const stage = document.querySelector<HTMLElement>('#pick-stage')!;
const picks = [...stage.querySelectorAll<HTMLElement>('.pick')];
const nav = document.querySelector<HTMLElement>('.pick-nav')!;
const number = nav.querySelector<HTMLElement>('[data-current-pick]')!;
const total = nav.querySelector<HTMLElement>('[data-total-picks]')!;
const strip = nav.querySelector<HTMLElement>('.pick-nav__strip')!;
const thumbs = new Map(
  [...strip.querySelectorAll('button')].map((button) => [button.dataset.id!, button]),
);
const steps = nav.querySelectorAll<HTMLButtonElement>('[data-step]');
const positions = new Map<string, HTMLElement>();
const motion = matchMedia('(prefers-reduced-motion: no-preference)');
const key = 'yb_selected_opener';

function newOrder() {
  const deck = picks.slice();
  for (let i = deck.length - 1; i > 0; i--) {
    const swap = Math.floor(Math.random() * (i + 1));
    [deck[swap], deck[i]] = [deck[i]!, deck[swap]!];
  }
  if (deck[0]!.id === readStorage(key)) deck.push(deck.shift()!);
  writeStorage(key, deck[0]!.id);
  return deck;
}

let order = newOrder();
let deck = order;
let current = 0;
let genre = 'all';
let nearby = false;
let active: HTMLElement | undefined;

function loadPlate(pick: HTMLElement) {
  const image = pick.querySelector('img')!;
  if (image.dataset.full) {
    image.src = image.dataset.full;
    delete image.dataset.full;
  }
  if (nearby) image.loading = 'eager';
}

// Warm only the two adjacent plates once the spread is near the viewport.
function preload() {
  if (!nearby || deck.length < 2) return;
  for (const step of [-1, 1]) {
    const pick = deck[(current + step + deck.length) % deck.length]!;
    loadPlate(pick);
  }
}
const observer = new IntersectionObserver(
  ([entry]) => {
    nearby = !!entry?.isIntersecting;
    preload();
  },
  { rootMargin: '400px' },
);
observer.observe(stage);

function select(index: number, reset = false) {
  stage.style.setProperty('--pick-offset', !reset && index < current ? '-14px' : '14px');
  current = (index + deck.length) % deck.length;
  const next = deck[current]!;
  if (active === next && !reset) return;
  if (active && active !== next && motion.matches) {
    const previous = active;
    previous.setAttribute('data-leaving', '');
    window.setTimeout(() => previous.removeAttribute('data-leaving'), 280);
  }
  active = next;
  active.removeAttribute('data-leaving');
  positions.set(genre, active);
  loadPlate(active);
  for (const pick of picks) {
    pick.inert = pick !== active;
    pick.setAttribute('aria-hidden', String(pick.inert));
  }
  const thumb = thumbs.get(active.id)!;
  for (const button of thumbs.values()) {
    button.setAttribute('aria-current', String(button === thumb));
    button.tabIndex = button === thumb ? 0 : -1;
  }
  if (strip.contains(document.activeElement)) thumb.focus({ preventScroll: true });
  strip.scrollTo({
    left: thumb.offsetLeft + (thumb.offsetWidth - strip.clientWidth) / 2,
    behavior: !reset && motion.matches ? 'smooth' : 'instant',
  });
  number.textContent = String(current + 1).padStart(2, '0');
  stage.setAttribute('aria-label', thumb.title);
  preload();
}

function chooseGenre(filter: string) {
  genre = filter;
  deck = order.filter((pick) => genre === 'all' || pick.dataset.genre === genre);
  for (const button of buttons)
    button.setAttribute('aria-pressed', String(button.dataset.genre === genre));
  for (const step of steps) step.disabled = deck.length < 2;
  total.textContent = String(deck.length).padStart(2, '0');
  strip.replaceChildren(...deck.map((pick) => thumbs.get(pick.id)!));
  const last = positions.get(genre) ?? active;
  select(last && deck.includes(last) ? deck.indexOf(last) : 0, true);
}
strip.addEventListener('click', (event) => {
  const thumb = (event.target as Element).closest('button');
  if (thumb) select(deck.findIndex((pick) => pick.id === thumb.dataset.id));
});
buttons.forEach((button, i) => {
  button.addEventListener('click', () => chooseGenre(button.dataset.genre!));
  button.addEventListener('keydown', (event) => {
    const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!direction) return;
    event.preventDefault();
    const next = buttons[(i + direction + buttons.length) % buttons.length]!;
    next.focus({ preventScroll: true });
    next.click();
  });
});
steps.forEach((button) =>
  button.addEventListener('click', () => select(current + Number(button.dataset.step))),
);
nav.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    select(current + (event.key === 'ArrowRight' ? 1 : -1));
  }
});
let start: { x: number; y: number } | undefined;
stage.addEventListener(
  'touchstart',
  (e) => {
    const touch = e.touches[0];
    start = e.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY } : undefined;
  },
  { passive: true },
);
stage.addEventListener(
  'touchend',
  (e) => {
    const touch = e.changedTouches[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(touch.clientY - start.y) * 2)
      select(current + (dx < 0 ? 1 : -1));
    start = undefined;
  },
  { passive: true },
);
controls.hidden = nav.hidden = false;
chooseGenre('all');
document.addEventListener('reader-signed-in', () => {
  positions.clear();
  active = undefined;
  order = newOrder();
  chooseGenre('all');
});
