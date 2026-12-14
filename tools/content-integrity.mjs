import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { loadBook, root } from './load-book.mjs';
import { resolve } from 'node:path';

export function snapshot(book) {
  return Object.fromEntries(
    book.articles.map((article) => [
      article.id,
      createHash('sha256').update(JSON.stringify(article)).digest('hex'),
    ]),
  );
}
const baseline = JSON.parse(
  readFileSync(resolve(root, 'tests/fixtures/content-baseline.json'), 'utf8'),
);
const book = loadBook();
assert.deepEqual(
  snapshot(book),
  baseline,
  'Original article metadata, paragraphs, notes or chapters changed',
);
console.log(
  `Content integrity: all ${Object.keys(baseline).length} works match original SHA-256 baseline.`,
);

const added = {
  x_wanfangjie: { author: '王俊舾', category: '故园' },
  x_zhaji: { author: '王俊舾', category: '笑谈' },
  x_gouyade: { author: '王俊舾', category: '笑谈' },
};
for (const [id, expect] of Object.entries(added)) {
  const a = book.articles.find((x) => x.id === id);
  if (!a) throw new Error(`Missing added work: ${id}`);
  if (a.author !== expect.author || a.category !== expect.category)
    throw new Error(`Added work metadata mismatch: ${id}`);
}

const chapters = book.articles.find((a) => a.id === 'tianhuaban')?.chapters?.length;
if (chapters !== 20) throw new Error(`Tianhuaban chapters mismatch: ${chapters}`);
console.log(
  `OK: ${book.categories.length} categories, ${book.articles.length} works, 天花板 ${chapters} chapters.`,
);
