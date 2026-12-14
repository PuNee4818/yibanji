import { createInk } from './cover-ink';

const stage = document.querySelector<HTMLElement>('.cover__stage')!;
const plate = stage.querySelector<HTMLElement>('.cover-engraving')!;
const ink = stage.querySelector<HTMLElement>('.fold-ink')!;
const canvas = ink.querySelector('canvas')!;
const back = stage.querySelector<HTMLElement>('.fold-back')!;
const front = stage.querySelector<HTMLElement>('.fold-front')!;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let renderer: ReturnType<typeof createInk> | undefined;
let paused = reduced.matches;
let visible = true;
let frame = 0,
  last = 0,
  seconds = 0;
let measure = true,
  resize = true;
let bounds: DOMRect;
let halfWidth = innerWidth / 2,
  halfHeight = innerHeight / 2;
let targetScroll = 0,
  scroll = 0;
let pointing = false,
  strength = 0;
let targetX = 0,
  targetY = 0;
let x = 0,
  y = 0,
  trailX = 0,
  trailY = 0;

function request() {
  if (!frame && visible && !paused && !document.hidden) frame = requestAnimationFrame(tick);
}

function tick(time: number) {
  frame = 0;
  if (!visible || paused || document.hidden) {
    last = 0;
    return;
  }
  if (renderer === undefined) renderer = createInk(canvas);
  if (resize) {
    halfWidth = innerWidth / 2;
    halfHeight = innerHeight / 2;
    renderer?.resize(plate.offsetWidth);
    resize = false;
  }
  if (measure) {
    const rect = stage.getBoundingClientRect();
    bounds = plate.getBoundingClientRect();
    targetScroll = Math.max(0, Math.min(1, -rect.top / rect.height));
    measure = false;
  }
  const dt = last ? Math.min(40, time - last) : 16;
  last = time;
  seconds += dt / 1000;
  const follow = 1 - Math.exp(-dt / 77);
  const drift = 1 - Math.exp(-dt / 155);
  const moving =
    Math.abs(x - targetX) +
      Math.abs(y - targetY) +
      Math.abs(trailX - x) +
      Math.abs(trailY - y) +
      Math.abs(scroll - targetScroll) >
    0.0003;
  if (moving) {
    x += (targetX - x) * follow;
    y += (targetY - y) * follow;
    trailX += (x - trailX) * drift;
    trailY += (y - trailY) * drift;
    scroll += (targetScroll - scroll) * follow;
    // Keep the sharp plane nearly anchored while the two soft planes shear apart.
    ink.style.transform = `translate3d(${0.4 * x - 0.46 * scroll}%,${0.5 * y}%,0)`;
    back.style.transform = `translate3d(${-2.8 * trailX + 2.6 * scroll}%,${-4.4 * trailY + 9 * scroll}%,0) rotate(${-1.8 * trailX}deg)`;
    front.style.transform = `translate3d(${4.6 * x - 5 * scroll}%,${7 * y - 12 * scroll}%,0) rotate(${2.5 * x}deg)`;
  }
  if (renderer) {
    strength += (Number(pointing) - strength) * drift;
    const scale = 1500 / bounds.width;
    const px = ((1 + x) * halfWidth - bounds.left) * scale - 600;
    const py = ((1 + y) * halfHeight - bounds.top) * scale;
    const dx = (x - trailX) * halfWidth * scale;
    const dy = (y - trailY) * halfHeight * scale;
    const limit = 100 / Math.max(100, Math.hypot(dx, dy));
    renderer.draw({ seconds, px, py, dx: dx * limit, dy: dy * limit, strength, scroll, x, y });
    if (canvas.hidden) canvas.hidden = false;
  }
  if (moving || renderer) request();
}

function position() {
  measure = true;
  request();
}
function size() {
  resize = true;
  position();
}
window.addEventListener(
  'pointermove',
  (event) => {
    if (paused || event.pointerType === 'touch') return;
    targetX = event.clientX / halfWidth - 1;
    targetY = event.clientY / halfHeight - 1;
    pointing = true;
    request();
  },
  { passive: true },
);
window.addEventListener('scroll', position, { passive: true });
window.addEventListener('resize', size);
new ResizeObserver(size).observe(plate);
document.addEventListener('visibilitychange', position);
canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  canvas.hidden = true;
  renderer = null;
});
canvas.addEventListener('webglcontextrestored', () => {
  renderer = undefined;
  size();
});
reduced.addEventListener('change', (event) => {
  paused = event.matches;
  if (paused) {
    x = y = trailX = trailY = scroll = targetX = targetY = targetScroll = strength = 0;
    pointing = false;
    canvas.hidden = true;
    for (const layer of [ink, back, front]) layer.style.removeProperty('transform');
  } else position();
});
if ('IntersectionObserver' in window)
  new IntersectionObserver((entries) => {
    visible = entries[0]!.isIntersecting;
    if (visible) position();
  }).observe(stage);
position();
