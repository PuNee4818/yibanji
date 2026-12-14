import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { loadBook } from './load-book.mjs';
import { publish } from './pdf/library.mjs';

const mode = process.argv[2] ?? 'node';
if (!['content', 'pdf', 'node', 'vercel'].includes(mode)) throw new Error('Unknown build mode');
const book = loadBook();
mkdirSync('src/generated', { recursive: true });
const target = 'src/generated/book.json';
const source = JSON.stringify(book);
if (!existsSync(target) || readFileSync(target, 'utf8') !== source) writeFileSync(target, source);
if (mode !== 'content') {
  console.time('Publication');
  await publish(book);
  console.timeEnd('Publication');
}
if (mode === 'node' || mode === 'vercel') {
  execFileSync(process.execPath, ['node_modules/astro/bin/astro.mjs', 'build'], {
    stdio: 'inherit',
    env: { ...process.env, VERCEL: mode === 'vercel' ? '1' : '0' },
  });
}
