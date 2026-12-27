// Makes the app icon from Vermeer's Girl with a Pearl Earring, as it hangs in the game: web/public/icon.png for the browser tab,
// and launcher/icon.ico with a separate picture for every size Windows asks for, so it never has to shrink a big one itself.
// Usage: node icon.mjs
import fs from 'node:fs/promises';
import sharp from 'sharp';
const pearl = '../web/public/art/pearl.webp';
/** Small icons come closer: at 16 pixels there's only room for a face and a blue turban. */
const crop = (size) => (size <= 32 ? { left: 78, top: 50, width: 420, height: 420 } : { left: 30, top: 14, width: 528, height: 528 });
const draw = (size) => sharp(pearl).extract(crop(size)).resize(size, size, { kernel: 'lanczos3' }).sharpen({ sigma: size <= 48 ? 0.6 : 0.4 }).ensureAlpha();

await draw(512).png().toFile('../web/public/icon.png');
const sizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256];
/** Windows wants the small ones as plain bitmaps, upside down and in BGRA, with an empty 1-bit mask behind them. */
async function bitmap(size) {
  const d = await draw(size).raw().toBuffer(), row = Math.ceil(size / 32) * 4, out = Buffer.alloc(40 + size * size * 4 + row * size);
  out.writeUInt32LE(40, 0); out.writeInt32LE(size, 4); out.writeInt32LE(size * 2, 8); out.writeUInt16LE(1, 12); out.writeUInt16LE(32, 14);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const from = (y * size + x) * 4, to = 40 + ((size - 1 - y) * size + x) * 4;
    out[to] = d[from + 2]; out[to + 1] = d[from + 1]; out[to + 2] = d[from]; out[to + 3] = d[from + 3];
  }
  return out;
}
const pictures = await Promise.all(sizes.map((s) => (s === 256 ? draw(s).png().toBuffer() : bitmap(s))));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let at = head.length;
pictures.forEach((p, i) => {
  const e = 6 + 16 * i;
  head[e] = head[e + 1] = sizes[i] % 256; head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); head.writeUInt32LE(p.length, e + 8); head.writeUInt32LE(at, e + 12);
  at += p.length;
});
await fs.writeFile('../launcher/icon.ico', Buffer.concat([head, ...pictures]));
