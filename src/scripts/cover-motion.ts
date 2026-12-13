export {};
const stage = document.querySelector<HTMLElement>('.cover__stage')!;
const ink = stage.querySelector<HTMLElement>('.fold-ink')!;
const back = stage.querySelector<HTMLElement>('.fold-back')!;
const front = stage.querySelector<HTMLElement>('.fold-front')!;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let paused = reduced.matches;
let visible = true;
let x = 0,
  y = 0,
  scroll = 0;
let targetX = 0,
  targetY = 0,
  targetScroll = 0;
let frame = 0,
  last = 0;
let measure = true;

function request() {
  if (!frame && visible && !paused && !document.hidden)
    frame = requestAnimationFrame(tick);
}

function tick(time: number) {
  frame = 0;
  if (!visible || paused || document.hidden) return;
  // Coalesce wheel and resize events. Pointer-only frames need no layout reads.
  if (measure) {
    const rect = stage.getBoundingClientRect();
    targetScroll = Math.max(0, Math.min(1, -rect.top / rect.height));
    measure = false;
  }
  const gain = 1 - Math.exp(-Math.min(40, time - last) / 125);
  last = time;
  x += (targetX - x) * gain;
  y += (targetY - y) * gain;
  scroll += (targetScroll - scroll) * gain;
  if (Math.abs(x - targetX) + Math.abs(y - targetY) + Math.abs(scroll - targetScroll) > 0.002)
    request();
  else {
    x = targetX;
    y = targetY;
    scroll = targetScroll;
  }
  // Transform whole layers so the SVG paths and soft edges stay rasterized.
  ink.style.transform = `translate3d(${1.2 * x - 1.3 * scroll}%,${1.4 * y}%,0) skewX(${-2.8 * x + 3 * scroll}deg) rotate(${0.85 * y}deg)`;
  back.style.transform = `translate3d(${-1.5 * x + 1.2 * scroll}%,${-2.6 * y + 5 * scroll}%,0)`;
  front.style.transform = `translate3d(${2.5 * x - 2.8 * scroll}%,${4.2 * y - 7 * scroll}%,0)`;
}
function position() {
  measure = true;
  request();
}
window.addEventListener(
  'pointermove',
  (event) => {
    if (paused || event.pointerType === 'touch') return;
    targetX = (2 * event.clientX) / innerWidth - 1;
    targetY = (2 * event.clientY) / innerHeight - 1;
    request();
  },
  { passive: true },
);
window.addEventListener('scroll', position, { passive: true });
window.addEventListener('resize', position);
document.addEventListener('visibilitychange', position);
reduced.addEventListener('change', (event) => {
  paused = event.matches;
  if (paused) {
    x = y = scroll = targetX = targetY = targetScroll = 0;
    for (const layer of [ink, back, front]) layer.style.removeProperty('transform');
  } else position();
});
if ('IntersectionObserver' in window)
  new IntersectionObserver((entries) => {
    visible = entries[0]!.isIntersecting;
    if (visible) position();
  }).observe(stage);
position();
