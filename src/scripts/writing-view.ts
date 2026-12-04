export function setupWritingView({
  form,
  editor,
  panel,
  previewButton,
  render,
  refresh,
}: {
  form: HTMLFormElement;
  editor: HTMLTextAreaElement;
  panel: HTMLElement;
  previewButton: HTMLButtonElement;
  render: () => void;
  refresh: () => void;
}) {
  const focusButton = document.querySelector<HTMLButtonElement>('[data-writing-focus]')!;
  const heading = panel.querySelector<HTMLElement>('[data-writing-preview-title]')!;
  let previousScroll = 0;

  function setFocus(enabled: boolean) {
    document.body.classList.toggle('writing-focus', enabled);
    focusButton.setAttribute('aria-pressed', String(enabled));
    focusButton.textContent = enabled ? '退出专注' : '专注';
    refresh();

  }

  function setPreview(enabled: boolean) {
    if (enabled) previousScroll = scrollY;
    panel.hidden = !enabled;
    form.hidden = enabled;
    previewButton.setAttribute('aria-expanded', String(enabled));
    previewButton.textContent = enabled ? '返回写作' : '预览';
    if (enabled) {
      render();
      heading.focus({ preventScroll: true });
      panel.scrollIntoView({ block: 'start', behavior: 'instant' });
    } else {
      refresh();
      editor.focus({ preventScroll: true });
      scrollTo({ top: previousScroll, behavior: 'instant' });
    }
  }

  focusButton.addEventListener('click', () => setFocus(!document.body.classList.contains('writing-focus')));
  previewButton.addEventListener('click', () => setPreview(Boolean(panel.hidden)));
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    if (!panel.hidden) {
      event.preventDefault();
      setPreview(false);
    } else if (document.body.classList.contains('writing-focus')) {
      event.preventDefault();
      setFocus(false);
      focusButton.focus({ preventScroll: true });
    }
  });
}
