// Crops the books for the deck shelves out of the British Library's photographs of its bindings (all CC0).
// Usage: node spines.mjs <folder with the photographs, named by the numbers below>
// Each line: photograph, x0, y0, x1, y1 as fractions of it, and how many degrees the book leans.
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
const src = process.argv[2], out = new URL('../web/public/ui/books/', import.meta.url).pathname.slice(1).replace(/%20/g, ' ');
// Measured on a contact sheet with cells of 170 by 560.
const BOOKS = [[0, 11, 6, 153, 497], [1, 40, 4, 139, 552], [2, 28, 19, 118, 462], [4, 32, 15, 138, 531], [5, 23, 7, 93, 548], [7, 30, 28, 90, 528], [8, 16, 0, 155, 560], [9, 73, 40, 141, 534],
  [11, 43, 18, 127, 542], [12, 46, 22, 126, 420, 2.2], [13, 29, 18, 119, 542], [14, 38, 9, 131, 555], [15, 23, 9, 144, 551], [16, 23, 10, 90, 546]];
await mkdir(out, { recursive: true });
let n = 0;
for (const [id, x0, y0, x1, y1, lean = 0] of BOOKS) {
  const { width: w, height: h } = await sharp(`${src}/${id}.jpg`).metadata(), s = Math.min(170 / w, 560 / h), ox = (170 - w * s) / 2, oy = (560 - h * s) / 2;
  const box = { left: Math.max(0, Math.round((x0 - ox) / s)), top: Math.max(0, Math.round((y0 - oy) / s)) };
  box.width = Math.min(w - box.left, Math.round((x1 - x0) / s)); box.height = Math.min(h - box.top, Math.round((y1 - y0) / s));
  let img = sharp(`${src}/${id}.jpg`);
  if (lean) img = sharp(await img.rotate(-lean, { background: '#0000' }).resize(w, h, { fit: 'cover' }).toBuffer());
  await img.extract(box).resize(150, 560, { fit: 'fill' }).webp({ quality: 82 }).toFile(`${out}${n}.webp`);
  console.log(n++, id, (box.width / box.height).toFixed(3));
}
// Oak for the bookcase, from Anonimski's "16 wood samples" (CC0), saved as wood16.jpg. Mirrored both ways so it repeats without a seam.
const oak = await sharp(`${src}/wood16.jpg`).extract({ left: 1010, top: 2430, width: 900, height: 900 }).resize(300, 300).png().toBuffer(), flip = await sharp(oak).flip().png().toBuffer();
const half = await sharp({ create: { width: 300, height: 600, channels: 3, background: '#000' } }).composite([{ input: oak, left: 0, top: 0 }, { input: flip, left: 0, top: 300 }]).png().toBuffer();
await sharp({ create: { width: 600, height: 600, channels: 3, background: '#000' } }).composite([{ input: half, left: 0, top: 0 }, { input: await sharp(half).flop().png().toBuffer(), left: 300, top: 0 }]).webp({ quality: 74 }).toFile(out.replace('books/', 'oak.webp'));
