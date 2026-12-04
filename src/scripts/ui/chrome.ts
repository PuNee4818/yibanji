const header = document.querySelector<HTMLElement>('[data-header]');

function syncHeader() {
  header?.classList.toggle('is-scrolled', window.scrollY > 10);
}

syncHeader();
window.addEventListener('scroll', syncHeader, { passive: true });

const sheet = document.querySelector<HTMLDialogElement>('#nav-sheet');

function closeSheet() {
  if (!sheet?.open) return;
  sheet.close();
}

document.querySelector('[data-nav-open]')?.addEventListener('click', () => {
  sheet?.showModal();
});

document.querySelector('[data-nav-close]')?.addEventListener('click', closeSheet);

sheet?.addEventListener('click', (event) => {
  if (event.target === sheet) closeSheet();
});

sheet?.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeSheet));

sheet?.addEventListener('close', () => {
  document.documentElement.classList.remove('is-locked');
});

sheet?.addEventListener('toggle', (event) => {
  document.documentElement.classList.toggle(
    'is-locked',
    (event as ToggleEvent).newState === 'open',
  );
});

document.addEventListener('click', (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const close = target.closest('[data-dialog-close]');
  if (close) close.closest('dialog')?.close();
});
