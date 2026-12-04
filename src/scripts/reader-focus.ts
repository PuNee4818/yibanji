import { holdReadingPosition } from './reading-position';

export function setupReaderFocus(prose: HTMLElement) {
  const toggle = document.querySelector<HTMLButtonElement>('[data-focus-reading]')!;
  const controls = document.querySelector<HTMLElement>('.focus-controls')!;
  const exit = controls.querySelector<HTMLButtonElement>('.exit-focus')!;
  const settingsToggle = controls.querySelector<HTMLButtonElement>('[data-focus-settings]')!;
  const settings = document.querySelector<HTMLDetailsElement>('.reader-options details')!;
  const body = document.body;
  let timer: ReturnType<typeof setTimeout>;

  function awake() {
    controls.classList.remove('is-idle');
    clearTimeout(timer);
    if (body.classList.contains('focus-reading') && !settings.open) {
      timer = setTimeout(() => controls.classList.add('is-idle'), 3600);
    }
  }

  function setFocus(enabled: boolean) {
    const restorePosition = holdReadingPosition(prose);
    settings.open = false;
    settingsToggle.setAttribute('aria-expanded', 'false');
    body.classList.toggle('focus-reading', enabled);
    controls.hidden = !enabled;
    toggle.setAttribute('aria-pressed', String(enabled));
    (enabled ? exit : toggle).focus({ preventScroll: true });
    if (restorePosition) restorePosition();
    else if (!enabled) {
      toggle.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
    awake();
  }

  function setSettings(enabled: boolean) {
    settings.open = enabled;
    if (enabled) settings.querySelector('select')?.focus({ preventScroll: true });
    else settingsToggle.focus({ preventScroll: true });
  }

  toggle.addEventListener('click', () => setFocus(true));
  exit.addEventListener('click', () => setFocus(false));
  settingsToggle.addEventListener('click', () => setSettings(!settings.open));
  settings.addEventListener('toggle', () => {
    settingsToggle.setAttribute('aria-expanded', String(settings.open));
    awake();
  });

  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.key !== 'Escape' ||
      document.querySelector('dialog[open]') || !body.classList.contains('focus-reading')) return;
    event.preventDefault();
    if (settings.open) setSettings(false);
    else setFocus(false);
  });

  for (const event of ['pointermove', 'pointerdown', 'keydown', 'scroll']) {
    window.addEventListener(event, awake, { passive: true });
  }
}
