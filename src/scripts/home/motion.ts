import './cover-motion';
import './selected-works';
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
