import sharp from 'sharp';
import { pressMark } from '../src/lib/press-mark.mjs';
import { writeFileSync } from 'node:fs';

const mark =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="10" fill="#c94e22"/><path fill="#fff3d9" d="' +
  pressMark +
  '"/></svg>';
writeFileSync('public/favicon.svg', mark + '\n');
const appIcon = mark.replace('rx="10"', 'rx="0"');

const render = (svg, size) =>
  sharp(Buffer.from(svg.replace('<svg ', `<svg width="${size}" height="${size}" `)))
    .png({ compressionLevel: 9 })
    .toBuffer();

for (const [file, size] of [
  ['apple-touch-icon.png', 180],
  ['icon-192.png', 192],
  ['icon-512.png', 512],
]) {
  writeFileSync(`public/${file}`, await render(appIcon, size));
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
writeFileSync('public/favicon.ico', Buffer.concat([header, ...images.map(({ data }) => data)]));
console.log('Exported favicon ICO, Apple icon, and 192/512 PNGs from favicon.svg.');
