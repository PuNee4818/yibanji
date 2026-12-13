import { readStorage, writeStorage } from '../lib/storage';

const controls = document.querySelector<HTMLElement>('.selected__switch')!;
const buttons = [...controls.querySelectorAll('button')];
const stage = document.querySelector<HTMLElement>('#pick-stage')!;
const picks = [...stage.querySelectorAll<HTMLElement>('.pick')];
const nav = document.querySelector<HTMLElement>('.pick-nav')!;
const number = nav.querySelector<HTMLElement>('[data-current-pick]')!;
const progress = nav.querySelector<HTMLElement>('i')!;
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

let deck = newOrder();
let current = 0;
function select(index: number) {
  current = (index + deck.length) % deck.length;
  const active = deck[current]!;
  for (const pick of picks) pick.inert = pick !== active;
  for (const button of buttons)
    button.setAttribute('aria-pressed', String(button.dataset.genre === active.dataset.genre));
  number.textContent = String(current + 1).padStart(2, '0');
  progress.style.transform = 'scaleX(' + (current + 1) / deck.length + ')';
  stage.setAttribute('aria-label', active.querySelector('h3')!.textContent!.trim());
}
function chooseGenre(genre: string) {
  for (let i = 1; i <= deck.length; i++) {
    const index = (current + i) % deck.length;
    if (deck[index]!.dataset.genre === genre) {
      select(index);
      return;
    }
  }
}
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
nav
  .querySelectorAll<HTMLButtonElement>('[data-step]')
  .forEach((button) =>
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
select(0);
controls.hidden = nav.hidden = false;
// A second tab may sign in while the home page stays open.
document.addEventListener('reader-signed-in', () => {
  deck = newOrder();
  select(0);
});
