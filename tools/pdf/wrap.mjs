// Estimate a line in ems, then shape only around the break. Keep PDFKit's
// actual glyph widths for punctuation, kerning, mixed scripts and spaces.
export function wrap(text, ems, fits) {
  const lines = [];
  const chars = Array.from(text);
  let start = 0;
  while (start < chars.length) {
    if (chars[start] === '\n') {
      lines.push('');
      start++;
      continue;
    }
    let end = start;
    let width = 0;
    while (end < chars.length && chars[end] !== '\n' && width < ems) {
      width += chars[end].codePointAt(0) < 128 ? 0.5 : 1;
      end++;
    }
    const line = (stop) => chars.slice(start, stop).join('');
    while (end > start + 1 && !fits(line(end))) end--;
    while (end < chars.length && chars[end] !== '\n' && fits(line(end + 1))) end++;
    if (end < chars.length && chars[end] !== '\n') {
      if (/[，。！？；：、）》」』】…,.!?;:]/.test(chars[end])) end++;
      else if (end > start + 1 && /[（《「『【]/.test(chars[end - 1])) end--;
    }
    lines.push(line(end));
    start = end + Number(chars[end] === '\n');
  }
  return lines;
}
