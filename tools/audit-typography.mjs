import { loadBook } from './load-book.mjs';
const book = loadBook();
const issues = [];
const badInline = [
  [/＂/g, 'full-width straight quote'],
  [/……[.．]+|\.\.\.+/g, 'mixed ellipsis'],
  [/[。！？][”」』]，/g, 'comma after terminal quoted sentence'],
  [/[\u4e00-\u9fff」』”’][!?](?=[\u4e00-\u9fff“‘”」』]|$)/g, 'ASCII !/? in Chinese text'],
  [/[\u4e00-\u9fff）)]\s*:[^/]/g, 'ASCII colon in Chinese text'],
  [/[\u4e00-\u9fff]\([^\n)]*\)[\u4e00-\u9fff]/g, 'ASCII parentheses in Chinese text'],
];
function scanText(a, label, t) {
  for (const [re, name] of badInline) {
    if (re.test(t)) {
      issues.push(`${a.id} ${label}: ${name}`);
      re.lastIndex = 0;
    }
  }
}
for (const a of book.articles) {
  for (const [i, t] of (a.body || []).entries()) scanText(a, `body[${i}]`, t);
  for (const [i, n] of (a.notes || []).entries()) scanText(a, `notes[${i}]`, n);
  for (const c of a.chapters || [])
    for (const [i, t] of (c.body || []).entries()) scanText(a, `chapter${c.number}[${i}]`, t);
}
if (issues.length) {
  console.error(issues.join('\n'));
  process.exit(1);
}
console.log(`OK: typography audit passed for ${book.articles.length} works.`);
