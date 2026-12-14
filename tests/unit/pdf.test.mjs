import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wrap } from '../../tools/pdf/wrap.mjs';
import { documents } from '../../tools/pdf/library.mjs';

test('PDF wraps only at code points and handles both sides of Chinese punctuation', () => {
  const fit = (s) => [...s].length <= 4;
  assert.deepEqual(wrap('春夏秋冬，四季', 4, fit), ['春夏秋冬，', '四季']);
  assert.deepEqual(wrap('再读一《天花板》', 4, fit), ['再读一', '《天花板》']);
  assert.deepEqual(wrap('书𠀀书\n\n书', 4, fit), ['书𠀀书', '', '书']);
  let calls = 0;
  const text = '书'.repeat(4000);
  assert.equal(
    wrap(text, 40, (s) => {
      calls++;
      return s.length <= 40;
    }).join(''),
    text,
  );
  assert.ok(calls <= 200);
});

test('changing a chapter invalidates only its own PDF and the full novel', () => {
  const book = {
    articles: [
      {
        id: 'novel',
        chapters: [
          { index: 1, body: ['甲'] },
          { index: 2, body: ['乙'] },
        ],
      },
      { id: 'verse' },
    ],
    sectionHints: {},
  };
  const before = structuredClone(documents(book));
  book.articles[0].chapters[1].body = ['丙'];
  assert.deepEqual(
    documents(book)
      .filter((job, i) => JSON.stringify(job) !== JSON.stringify(before[i]))
      .map((job) => job.file),
    ['novel.pdf', 'novel-2.pdf'],
  );
});
