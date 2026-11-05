/*
 * 从 public/favicon.svg 生成全部位图图标。
 *
 * 标签页用的 ICO 保留透明底，只看得见一枚朱印；
 * 桌面 / PWA 图标另补一张暖纸底，免得系统自己塞一块纯白或纯黑进来。
 * 用 sharp 直接矢量栅格化，不依赖本机装没装 Chromium。
 */
import sharp from 'sharp';
import { readFileSync, writeFileSync } from 'node:fs';

const mark = readFileSync('public/favicon.svg', 'utf8');

// 把 viewBox 往外扩一圈：印记自动留出边距，纸面上有向左上斜进来的光
const paper = mark
  .replace('viewBox="0 0 64 64"', 'viewBox="-8 -8 80 80"')
  .replace(
    '</defs>',
    `<linearGradient id="paper" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fffdf7" />
      <stop offset="1" stop-color="#e8ddc9" />
    </linearGradient>
    <radialGradient id="sun" cx="26%" cy="12%" r="86%">
      <stop offset="0" stop-color="#fffaf0" stop-opacity="0.9" />
      <stop offset="1" stop-color="#fffaf0" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect x="-8" y="-8" width="80" height="80" fill="url(#paper)" />
  <rect x="-8" y="-8" width="80" height="80" fill="url(#sun)" />`,
  );

const render = (svg, size) =>
  sharp(Buffer.from(svg.replace('<svg ', `<svg width="${size}" height="${size}" `)))
    .png({ compressionLevel: 9 })
    .toBuffer();

for (const [file, size] of [
  ['apple-touch-icon.png', 180],
  ['icon-192.png', 192],
  ['icon-512.png', 512],
]) {
  writeFileSync(`public/${file}`, await render(paper, size));
}

const sizes = [16, 32, 48];
const images = await Promise.all(
  sizes.map(async (size) => ({ size, data: await render(mark, size) })),
);
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
images.forEach(({ size, data }, index) => {
  const start = 6 + 16 * index;
  header[start] = size;
  header[start + 1] = size;
  header.writeUInt16LE(1, start + 4);
  header.writeUInt16LE(32, start + 6);
  header.writeUInt32LE(data.length, start + 8);
  header.writeUInt32LE(offset, start + 12);
  offset += data.length;
});
writeFileSync(
  'public/favicon.ico',
  Buffer.concat([header, ...images.map(({ data }) => data)]),
);
console.log('Exported favicon ICO, Apple icon, and 192/512 PNGs from favicon.svg.');
