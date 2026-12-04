const issue = document.querySelector<HTMLElement>('[data-issue]');

if (issue) {
  const nav = issue.querySelector<HTMLElement>('.issue-nav')!;
  const links = [...nav.querySelectorAll('a')];
  const scenes = [...issue.querySelectorAll<HTMLElement>('[data-issue-scene]')];
  const plates = [...issue.querySelectorAll<HTMLElement>('[data-print-plate], [data-print-mark]')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (value: number) => Math.max(0, Math.min(1, value));
  let frame = 0;
  let current = '';

  function paint() {
    frame = 0;
    const view = innerHeight;
    const bottom = nav.getBoundingClientRect().bottom;
    const position = Math.max(bottom + 70, view * 0.41);
    const issueBounds = issue!.getBoundingClientRect();
    const active = scenes.findLast((scene) => scene.getBoundingClientRect().top <= position) ?? scenes[0];
    if (active && current !== active.id) {
      current = active.id;
      for (const link of links) {
        if (link.hash === '#' + current) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      }
    }
    nav.style.setProperty('--issue-progress', String(clamp(-issueBounds.top / Math.max(1, issueBounds.height - view))));
    if (reduced.matches) return;
    const positions = plates.map((plate) => {
      const bounds = plate.getBoundingClientRect();
      return clamp((view - bounds.top) / (view + bounds.height));
    });
    plates.forEach((plate, index) => {
      plate.style.setProperty('--print-offset', ((positions[index]! - 0.5) * 2).toFixed(3));
    });
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule);
  reduced.addEventListener('change', schedule);
  const observer = new ResizeObserver(schedule);
  observer.observe(issue);
  paint();
}
