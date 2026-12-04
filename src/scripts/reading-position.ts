export function holdReadingPosition(prose: HTMLElement | null) {
  if (!prose) return null;
  const toolbarBottom = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0;
  const baseline = Math.max(0, toolbarBottom + 12);
  const paragraph = Array.from(prose.querySelectorAll<HTMLElement>('[data-paragraph]')).find((item) => {
    const rect = item.getBoundingClientRect();
    return rect.bottom > baseline && rect.top < innerHeight;
  });
  if (!paragraph) return null;
  const top = paragraph.getBoundingClientRect().top;
  return () => {
    const delta = paragraph.getBoundingClientRect().top - top;
    if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: 'instant' });
  };
}
