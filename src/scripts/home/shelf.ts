const shelf = document.querySelector<HTMLElement>('.shelf')!;
const strip = shelf.querySelector<HTMLElement>('.shelf__books')!;
const books = Array.from(strip.querySelectorAll<HTMLAnchorElement>('.volume'));
const previews = shelf.querySelectorAll<HTMLElement>('.shelf__preview');
const controls = shelf.querySelectorAll<HTMLButtonElement>('[data-turn]');
let current = 0;
let pointerFrame = 0;

// The anchors keep their original hit areas. Moving the paper underneath the
// pointer must never change which volume owns the next pointer event.
function show(index: number, lift = true) {
  if (!books[index]) return;
  previews[current]!.hidden = true;
  current = index;
  for (const [i, book] of books.entries()) {
    const d = i - index;
    book.toggleAttribute('data-active', d === 0);
    book.parentElement!.style.zIndex = String(books.length - Math.abs(d));
    book.dataset.distance = String(Math.min(Math.abs(d), 3));
    book.style.setProperty('--side', String(Math.sign(d)));
  }
  shelf.toggleAttribute('data-lift', lift);
  previews[index]!.hidden = false;
  controls[0]!.disabled = index === 0;
  controls[1]!.disabled = index === books.length - 1;
}
function settle() {
  cancelAnimationFrame(pointerFrame);
  pointerFrame = 0;
  if (!strip.matches(':has(:focus-visible)')) shelf.removeAttribute('data-lift');
  strip.style.removeProperty('--turn');
  strip.style.removeProperty('--tilt');
}
strip.addEventListener('pointerleave', settle);
strip.addEventListener('focusout', settle);
strip.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse' || pointerFrame) return;
  pointerFrame = requestAnimationFrame(() => {
    pointerFrame = 0;
    const rect = books[current]!.getBoundingClientRect();
    strip.style.setProperty(
      '--turn',
      (Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)) - 0.5) * 10 + 'deg',
    );
    strip.style.setProperty('--tilt', (0.5 - (event.clientY - rect.top) / rect.height) * 6 + 'deg');
  });
});
books.forEach((book, i) => {
  book.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse') show(i);
  });
  book.addEventListener('focus', () => show(i));
  book.addEventListener('keydown', (event) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      previews[i]!.querySelector<HTMLAnchorElement>('.shelf__works a')?.focus();
      return;
    }
    const jump = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: books.length - 1 };
    if (!Object.hasOwn(jump, event.key)) return;
    event.preventDefault();
    books[jump[event.key as keyof typeof jump]]?.focus();
  });
});
shelf.querySelector<HTMLElement>('.shelf__previews')!.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowUp') {
    event.preventDefault();
    books[current]!.focus();
  }
});
for (const button of controls) {
  button.addEventListener('click', () => {
    show(current + Number(button.dataset.turn));
    const book = books[current]!;
    strip.scrollTo({
      left: (current + 0.5) * book.getBoundingClientRect().width - strip.clientWidth / 2,
    });
  });
}
strip.addEventListener('scrollend', () => {
  const active = books[current]!.getBoundingClientRect();
  const bounds = strip.getBoundingClientRect();
  if (active.left < bounds.left - 1 || active.right > bounds.right + 1) {
    show(Math.min(books.length - 1, Math.round(strip.scrollLeft / active.width)));
  }
});
shelf.querySelector<HTMLElement>('.shelf__base')!.hidden = false;
show(0, false);
export {};
