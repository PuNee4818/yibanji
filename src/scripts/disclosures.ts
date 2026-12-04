const openPanels = () => [
  ...document.querySelectorAll<HTMLDetailsElement>('details[data-dismissable][open]'),
];

document.addEventListener('click', (event) => {
  if (!(event.target instanceof Node)) return;
  const target = event.target;
  const close = target instanceof Element && target.closest('[data-panel-close]');
  const current = close && close.closest<HTMLDetailsElement>('details[data-dismissable]');
  if (current) {
    current.open = false;
    const trigger = document.body.classList.contains('focus-reading')
      ? document.querySelector<HTMLElement>('[data-focus-settings]')
      : current.querySelector<HTMLElement>('summary');
    trigger?.focus({ preventScroll: true });
    return;
  }
  for (const panel of openPanels()) {
    if (!panel.contains(target) && !(target instanceof Element && target.closest('[data-focus-settings]'))) {
      panel.open = false;
    }
  }
});

window.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
  const panels = openPanels();
  const panel = panels.find((item) => item.contains(document.activeElement)) ?? panels.at(-1);
  if (!panel) return;
  event.preventDefault();
  panel.open = false;
  panel.querySelector('summary')?.focus({ preventScroll: true });
});
