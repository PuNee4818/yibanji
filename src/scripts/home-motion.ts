export {};
// Only animate visible content. Reading and navigation work before the module loads.
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
if (!reduce.matches && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
      }
    },
    { threshold: 0.06 },
  );
  document.querySelectorAll('[data-reveal]').forEach((item) => observer.observe(item));
}

const random = document.querySelector<HTMLAnchorElement>('[data-random]')!;
const paths: string[] = JSON.parse(random.dataset.random!);
function shuffle() {
  const choices = paths.filter((path) => path !== random.pathname);
  random.href = choices[Math.floor(Math.random() * choices.length)]!;
}
shuffle();
window.addEventListener('pageshow', (event) => {
  if (event.persisted) shuffle();
});
random.addEventListener('auxclick', () => setTimeout(shuffle, 0));
random.addEventListener('click', (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey) setTimeout(shuffle, 0);
});

const controls = document.querySelector<HTMLElement>('.selected__switch')!;
const buttons = [...controls.querySelectorAll('button')];
const picks = buttons.map((button) =>
  document.getElementById(button.getAttribute('aria-controls')!)!,
);
function select(index: number) {
  buttons.forEach((button, i) => {
    button.setAttribute('aria-pressed', String(index === i));
    picks[i]!.inert = i !== index;
  });
}
buttons.forEach((button, i) => {
  button.addEventListener('click', () => select(i));
  button.addEventListener('keydown', (event) => {
    const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!direction) return;
    event.preventDefault();
    const next = (i + direction + buttons.length) % buttons.length;
    select(next);
    buttons[next]!.focus({ preventScroll: true });
  });
});
select(0);
controls.hidden = false;
