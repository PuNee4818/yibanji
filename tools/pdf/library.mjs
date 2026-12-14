import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const hash = (data) => createHash('sha256').update(data).digest('hex');

export function documents(book) {
  return book.articles.flatMap((article) => {
    const { chapters = [], ...metadata } = article;
    return [
      {
        file: article.id + '.pdf',
        article,
        sectionHints: { [article.id]: book.sectionHints[article.id] },
      },
      ...chapters.map((chapter) => ({
        file: article.id + '-' + chapter.index + '.pdf',
        article: metadata,
        chapter,
      })),
    ];
  });
}

function readManifest(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) ?? {};
  } catch (error) {
    if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
    return {};
  }
}

export async function publish(book) {
  const directory = 'public/pdf';
  const manifest = '.astro/pdf-cache.json';
  mkdirSync(directory, { recursive: true });
  mkdirSync('.astro', { recursive: true });
  const font = readFileSync('tools/fonts/NotoSerifCJKsc-Regular.otf');
  const base = createHash('sha256').update(font);
  for (const file of ['tools/pdf/render.mjs', 'tools/pdf/wrap.mjs', 'src/lib/presentation.ts']) {
    base.update(readFileSync(file));
  }
  const packages = JSON.parse(readFileSync('package-lock.json', 'utf8')).packages;
  for (const name of ['pdfkit', 'fontkit']) base.update(packages['node_modules/' + name].version);
  const version = base.digest('hex');
  const previous = readManifest(manifest);
  const next = {};
  let rendered = 0;
  for (const job of documents(book)) {
    const path = join(directory, job.file);
    const key = hash(version + JSON.stringify(job));
    const cached = previous[job.file];
    if (cached?.key === key && existsSync(path) && hash(readFileSync(path)) === cached.digest) {
      next[job.file] = cached;
      continue;
    }
    const { renderPdf } = await import('./render.mjs');
    const temp = path + '.tmp';
    await renderPdf(job, font, temp);
    renameSync(temp, path);
    next[job.file] = { key, digest: hash(readFileSync(path)) };
    rendered++;
  }
  // Remove only files owned by the preceding successful build.
  for (const file of Object.keys(previous)) {
    if (!next[file] && /^[\w-]+\.pdf$/.test(file)) rmSync(join(directory, file), { force: true });
  }
  writeFileSync(manifest, JSON.stringify(next));
  console.log(`PDFs: ${rendered} generated, ${Object.keys(next).length - rendered} reused.`);
}
