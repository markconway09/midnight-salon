// The cracks a restorer can give a card, and the small silver coin visitors pay with. Nothing here is drawn, and nothing had to be fetched:
// the cracks are the real ones on the cheek of Vermeer's Girl with a Pearl Earring, lifted off the paint, and the soldo is the photograph of the florin,
// dyed silver. Varnish and gold leaf need no picture: they're in style.css.
// Usage: node finishes.mjs   Writes web/public/ui/finish/cracks.webp and web/public/ui/soldo.webp.
import fs from 'node:fs/promises';
import sharp from 'sharp';
const ui = decodeURIComponent(new URL('../web/public/ui/', import.meta.url).pathname.slice(1)), art = ui + '../art/';
await fs.mkdir(ui + 'finish', { recursive: true });
const clamp = (x) => Math.max(0, Math.min(1, x)), png = (s) => s.png().toBuffer();
/** Four of a piece, turned over at every edge, so it repeats without a seam. */
async function mirrored(piece) {
  const { width: w, height: h } = await sharp(piece).metadata(), across = await png(sharp(piece).flop()), down = await png(sharp(piece).flip()), both = await png(sharp(across).flip());
  return png(sharp({ create: { width: 2 * w, height: 2 * h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: piece, left: 0, top: 0 }, { input: across, left: w, top: 0 }, { input: down, left: 0, top: h }, { input: both, left: w, top: h }]));
}
/** Two photographs are never lit the same way, so each colour is taken from how light the spot is. */
async function dye(file, stops, gamma = 1) {
  const { data: d, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), rgb = stops.map((s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)));
  const l = (i) => (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255, seen = []; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) seen.push(l(i));
  seen.sort((a, b) => a - b); const low = seen[Math.floor(seen.length * 0.02)], high = seen[Math.floor(seen.length * 0.985)];
  for (let i = 0; i < d.length; i += 4) { const t = clamp((l(i) - low) / (high - low)) ** gamma * (rgb.length - 1), k = Math.min(rgb.length - 2, Math.floor(t)); for (let c = 0; c < 3; c++) d[i + c] = rgb[k][c] + (rgb[k + 1][c] - rgb[k][c]) * (t - k); }
  return png(sharp(d, { raw: { width: info.width, height: info.height, channels: 4 } }));
}

// ---- fine cracks: thin dark lines on the paint. Each spot looks along sixteen directions for the line it's on, so a crack stays whole where the photograph loses it ----
{
  const K = 4, box = { left: 257, top: 337, width: 76, height: 101 }, big = await png(sharp(await png(sharp(art + 'pearl.webp').extract(box))).resize(box.width * K, box.height * K, { kernel: 'cubic' }).greyscale());
  const { data: a, info: { width: w, height: h } } = await sharp(big).greyscale().raw().toBuffer({ resolveWithObject: true }), b = await sharp(big).greyscale().blur(9).raw().toBuffer(), o = Buffer.alloc(w * h * 4);
  const at = (x, y) => { const X = Math.round(x), Y = Math.round(y); return X < 0 || Y < 0 || X >= w || Y >= h ? 0 : b[Y * w + X] - a[Y * w + X]; }, line = new Float32Array(w * h), R = 11, ways = Array.from({ length: 16 }, (_, i) => [Math.cos((i * Math.PI) / 16), Math.sin((i * Math.PI) / 16)]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let best = 0;
    for (const [c, s] of ways) { let on = 0, off = 0; for (let k = -R; k <= R; k += 2) { on += at(x + c * k, y + s * k); off += at(x + c * k - s * 5, y + s * k + c * 5) + at(x + c * k + s * 5, y + s * k - c * 5); } best = Math.max(best, (on - off / 2) / (R + 1)); }
    line[y * w + x] = best;
  }
  const sorted = Float32Array.from(line).sort(), low = sorted[Math.floor(w * h * 0.83)], high = sorted[Math.floor(w * h * 0.965)], deep = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : clamp((line[y * w + x] - low) / (high - low)));
  // Beside each crack lies a lighter edge, where the paint stands up a little.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, dark = deep(x, y), edge = clamp(deep(x - 3, y - 3) - dark) * 0.45; o.set(dark >= edge ? [20, 11, 6, 200 * dark] : [255, 246, 220, 150 * edge], i); }
  await sharp(await mirrored(await png(sharp(o, { raw: { width: w, height: h, channels: 4 } })))).resize(520).webp({ quality: 74, alphaQuality: 78 }).toFile(ui + 'finish/cracks.webp');
}

// ---- the soldo ----
await sharp(await dye(ui + 'florin.webp', ['#1d2126', '#767d85', '#c9ced3', '#ffffff'])).webp({ quality: 88, alphaQuality: 90 }).toFile(ui + 'soldo.webp');
