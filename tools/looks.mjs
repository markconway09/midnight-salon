// Cuts the borders and the floating effects for cards out of pictures the game already has: two carved frames, cloths, leather, oak and
// brass, and petals, leaves, stars, crows and sparks lifted out of the paintings. Nothing here is drawn: shapes are only used as masks,
// and dyes only recolour a photograph.
// The borders that move (web/src/ui/live.ts) are cut here too, as long strips: a snake, a dragon, a silk, a starry sky and a fire.
// Usage: node looks.mjs   Writes web/public/ui/rim/, motes/ and live/, and a close-up of each still one in web/public/ui/swatches/.
import fs from 'node:fs/promises';
import sharp from 'sharp';
const ui = decodeURIComponent(new URL('../web/public/ui/', import.meta.url).pathname.slice(1)), art = ui + '../art/';
for (const d of ['rim', 'motes', 'swatches', 'live']) await fs.mkdir(ui + d, { recursive: true });
/** How big a close-up is, and how much of a card it shows. The Studio uses these because a whole wall of the big pictures takes too long to unpack while the screen opens. */
const CLOSE = 128, SHOWS = 48;
const W = 360, H = 480, clear = { r: 0, g: 0, b: 0, alpha: 0 }, bare = (w = W, h = H) => sharp({ create: { width: w, height: h, channels: 4, background: clear } });
const png = (s) => s.png().toBuffer();

/** Borders are made at the size of a card, and once more larger, for the close-ups. */
async function borders(K) {
const W = 360 * K, H = 480 * K;
/** A photographed frame, taken apart and put together around a card. `from` is how wide its band is in the photo, `band` how wide it should be. */
async function fit(src, from, wide, w = W, h = H) {
  const band = wide * K;
  const { width: sw, height: sh } = await sharp(src).metadata(), xs = [[0, from, 0, band], [from, sw - 2 * from, band, w - 2 * band], [sw - from, from, w - band, band]], ys = [[0, from, 0, band], [from, sh - 2 * from, band, h - 2 * band], [sh - from, from, h - band, band]];
  const parts = [];
  for (const [i, [left, width, x, dw]] of xs.entries()) for (const [j, [top, height, y, dh]] of ys.entries()) {
    if (i === 1 && j === 1) continue;
    parts.push({ input: await png(sharp(src).extract({ left, top, width, height }).resize(dw, dh, { fit: 'fill' })), left: x, top: y });
  }
  return png(bare(w, h).composite(parts));
}
/** Recolour by brightness, from the shadows through the middle to the lights. */
async function dye(img, stops, push = 1) {
  const { data: d, info } = await sharp(img).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const lum = [], rgb = stops.map((c) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)));
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) lum.push(0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]);
  lum.sort((a, b) => a - b);
  const lo = lum[Math.floor(lum.length * 0.03)], hi = lum[Math.floor(lum.length * 0.985)];
  for (let i = 0; i < d.length; i += 4) {
    const t = Math.max(0, Math.min(1, (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2] - lo) / (hi - lo))) ** push * (rgb.length - 1), k = Math.min(rgb.length - 2, Math.floor(t));
    for (let c = 0; c < 3; c++) d[i + c] = rgb[k][c] + (rgb[k + 1][c] - rgb[k][c]) * (t - k);
  }
  return png(sharp(d, { raw: { width: info.width, height: info.height, channels: 4 } }));
}
/** Cloth, leather or wood stretched over the mount, with a gilt lip inside and out. */
async function mount(src, wide, size = {}) {
  const band = wide * K;
  const hole = Buffer.from(`<svg width="${W}" height="${H}"><path fill-rule="evenodd" d="M0 0H${W}V${H}H0zM${band} ${band}V${H - band}H${W - band}V${band}z"/></svg>`);
  const cloth = await png(sharp(await png(sharp(src).resize(W, H, { fit: 'cover', ...size }).ensureAlpha())).composite([{ input: hole, blend: 'dest-in' }]));
  const inner = await fit(plain, 27, 7, W - 2 * band + 8 * K, H - 2 * band + 8 * K), outer = await fit(plain, 27, 5);
  return png(sharp(cloth).composite([{ input: inner, left: band - 4 * K, top: band - 4 * K }, { input: outer, left: 0, top: 0 }]));
}
/** One long moulding, sawn at the corners. */
async function mitre(strip, wide) {
  const band = wide * K;
  const long = async (len) => png(sharp(strip).resize(len, band, { fit: 'fill' })), top = await long(W), side = await long(H), cut = (d, w, h) => Buffer.from(`<svg width="${w}" height="${h}"><path d="${d}"/></svg>`);
  const t = await png(sharp(top).ensureAlpha().composite([{ input: cut(`M0 0H${W}L${W - band} ${band}H${band}z`, W, band), blend: 'dest-in' }]));
  const s = await png(sharp(side).ensureAlpha().composite([{ input: cut(`M0 0H${H}L${H - band} ${band}H${band}z`, H, band), blend: 'dest-in' }]));
  return png(bare(W, H).composite([
    { input: await png(sharp(t).modulate({ brightness: 1.08 })), left: 0, top: 0 }, { input: await png(sharp(t).rotate(180).modulate({ brightness: 0.72 })), left: 0, top: H - band },
    { input: await png(sharp(s).rotate(270).modulate({ brightness: 0.95 })), left: 0, top: 0 }, { input: await png(sharp(s).rotate(90).modulate({ brightness: 0.82 })), left: W - band, top: 0 }]));
}

const plain = await png(sharp(ui + 'frame-plain.webp').rotate(90)), carved = await png(sharp(ui + 'frame-carved.webp').rotate(90));
const moulding = await fit(plain, 27, 20), carving = await fit(carved, 98, 37);
const DYES = {
  silver: ['#2e343c', '#97a2af', '#f7fbff'], ebony: ['#0b080a', '#2f262b', '#8d7f86'], rose: ['#4f211d', '#c9827a', '#ffe3da'],
  verdigris: ['#12362d', '#4f9d86', '#cdf3e4'], lapis: ['#0b1540', '#2f57c4', '#b9ccff'], gilt: ['#3f2408', '#c08c34', '#fff0bd'],
};
const rims = Object.fromEntries(await Promise.all(Object.entries(DYES).map(async ([id, c]) => [id, await dye(moulding, c)])));
Object.assign(rims, {
  kennet: await mount(ui + 'back-0.webp', 27), 'green-silk': await mount(ui + 'back-1.webp', 27), 'crimson-silk': await mount(ui + 'back-2.webp', 27), snakeshead: await mount(ui + 'back-3.webp', 27),
  velvet: await mount(await png(sharp(ui + 'velvet.webp').rotate(90)), 27),
  leather: await mount(await png(sharp(ui + 'books/1.webp').extract({ left: 6, top: 200, width: 138, height: 184 })), 27),
  lacquer: await fit(await png(sharp(ui + 'back-5.webp').extract({ left: 0, top: 0, width: 330, height: 440 })), 34, 30),
  oak: await mitre(await png(sharp(ui + 'oak.webp').extract({ left: 0, top: 200, width: 600, height: 90 }).rotate(90).resize(600, 90, { fit: 'fill' })), 24), brass: await mitre(ui + 'brass.webp', 18),
  'carved-silver': await dye(carving, ['#1f242b', '#8f9aa8', '#ffffff']), 'carved-ebony': await dye(carving, ['#050304', '#2a2125', '#9b8b92']), 'carved-gilt': await dye(carving, ['#341c05', '#b27a26', '#ffe9a8']),
  shining: await dye(carving, ['#5c3000', '#e39a16', '#ffd75e', '#fffbe0'], 0.9),
});
return rims;
}
const rims = await borders(1), large = await borders(3);
for (const [id, img] of Object.entries(rims)) await sharp(img).webp({ quality: 84, alphaQuality: 90 }).toFile(`${ui}rim/${id}.webp`);
for (const [id, img] of Object.entries(large)) await sharp(img).extract({ left: 0, top: 0, width: 3 * SHOWS, height: 3 * SHOWS }).resize(CLOSE, CLOSE).webp({ quality: 88, alphaQuality: 92 }).toFile(`${ui}swatches/${id}.webp`);

// ---- floating effects: little things lifted out of paintings and scattered over a tile that repeats without a seam ----
const clamp = (x) => Math.max(0, Math.min(1, x)), light = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;
let seed = 7;
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
/** A piece of a painting as numbers. `see` says how solid each pixel is, from its colour and place. */
async function lift(file, [left, top, width, height], see) {
  const { data: d } = await sharp(file).extract({ left, top, width, height }).removeAlpha().raw().toBuffer({ resolveWithObject: true }), out = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x, c = [d[i * 3], d[i * 3 + 1], d[i * 3 + 2]], a = see(c, x, y);
    out.set(c.map((v) => Math.max(0, Math.min(255, v))), i * 4); out[i * 4 + 3] = 255 * clamp(a);
  }
  return { w: width, h: height, d: out };
}
/** Every separate spot in a piece, between two sizes, each as its own cut-out with soft edges. */
function spots(p, least, most) {
  const seen = new Uint8Array(p.w * p.h), out = [];
  for (let s = 0; s < seen.length; s++) {
    if (seen[s] || p.d[s * 4 + 3] < 128) continue;
    const todo = [s], own = new Set([s]); seen[s] = 1;
    for (const i of todo) for (const n of [i - 1, i + 1, i - p.w, i + p.w]) if (n >= 0 && n < seen.length && Math.abs((n % p.w) - (i % p.w)) <= 1 && !seen[n] && p.d[n * 4 + 3] >= 128) { seen[n] = 1; own.add(n); todo.push(n); }
    if (own.size < least || own.size > most) continue;
    const xs = todo.map((i) => i % p.w), ys = todo.map((i) => Math.floor(i / p.w)), x0 = Math.min(...xs) - 1, y0 = Math.min(...ys) - 1, w = Math.max(...xs) - x0 + 2, h = Math.max(...ys) - y0 + 2;
    // Something that runs off the edge of the piece is only half there.
    if (x0 < 0 || y0 < 0 || x0 + w > p.w || y0 + h > p.h) continue;
    const d = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y + y0) * p.w + x + x0; p.d.copy(d, (y * w + x) * 4, i * 4, i * 4 + 3); if (own.has(i) || [i - 1, i + 1, i - p.w, i + p.w].some((n) => own.has(n))) d[(y * w + x) * 4 + 3] = p.d[i * 4 + 3]; }
    out.push({ w, h, d });
  }
  return out;
}
const within = (shape) => (x, y) => { let inside = false; for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) { const [a, b] = shape[i], [c, e] = shape[j]; if (b > y !== e > y && x < ((c - a) * (y - b)) / (e - b) + a) inside = !inside; } return inside; };
const sized = async (p, w, h = Math.round((w * p.h) / p.w)) => ({ w, h, d: await sharp(p.d, { raw: { width: p.w, height: p.h, channels: 4 } }).resize(w, h, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer() });
/** What the Studio shows of an effect: its best piece, large, and two more behind it. Small things come as a handful. Dark ones get a scrap of their painting to stand out against. */
async function closeUp(id, pieces, under) {
  const full = (p) => { let n = 0; for (let i = 3; i < p.d.length; i += 4) n += p.d[i] / 255; return n / (p.w * p.h); }, small = Math.max(...pieces.map((p) => Math.min(p.w, p.h))) < 26;
  const worth = new Map(pieces.map((p) => [p, Math.min(p.w, p.h) * full(p) ** 2])), best = pieces.slice().sort((a, b) => worth.get(b) - worth.get(a)), laid = [];
  for (const [k, x, y, long] of small ? [[6, 66, 14, 18], [5, 18, 66, 20], [4, 112, 74, 24], [3, 70, 112, 26], [2, 26, 24, 32], [1, 100, 34, 36], [0, 56, 66, 50]] : [[2, 104, 24, 26], [1, 22, 104, 34], [0, 62, 60, 82]]) {
    const p = best[Math.min(k, best.length - 1)], w = Math.max(1, Math.round((long * p.w) / Math.max(p.w, p.h))), q = await sized(p, w);
    laid.push({ input: await png(sharp(q.d, { raw: { width: q.w, height: q.h, channels: 4 } })), left: Math.round(x - q.w / 2), top: Math.round(y - q.h / 2) });
  }
  const ground = under ? sharp(await png(sharp(under[0]).extract(under[1]).resize(CLOSE, CLOSE, { fit: 'cover' }).ensureAlpha())) : bare(CLOSE, CLOSE);
  await sharp(await png(ground.composite(laid))).webp({ quality: 88, alphaQuality: 92 }).toFile(`${ui}swatches/${id}.webp`);
}
/** Scatter `n` pieces, evenly but not in rows. Whatever leaves the tile on one side comes in on the other. */
async function scatter(id, pieces, n, [small, large], { spin = 180, squash = [1], under } = {}) {
  await closeUp(id, pieces, under);
  const tile = new Float32Array(W * H * 4), put = [];
  for (let k = 0; k < n; k++) {
    let best = [0, 0], room = -1;
    for (let t = 0; t < 24; t++) { const q = [rnd() * W, rnd() * H], near = Math.min(...put.map(([x, y]) => { const dx = Math.abs(x - q[0]), dy = Math.abs(y - q[1]); return Math.hypot(Math.min(dx, W - dx), Math.min(dy, H - dy)); })); if (near > room) { best = q; room = near; } }
    put.push(best);
    const from = pieces[k % pieces.length], long = small + (large - small) * rnd() ** 1.6, scale = long / Math.max(from.w, from.h);
    const p = await sized(from, Math.max(1, Math.round(from.w * scale)), Math.max(1, Math.round(from.h * scale * squash[k % squash.length]))), turn = ((rnd() * 2 - 1) * spin * Math.PI) / 180, cos = Math.cos(turn), sin = Math.sin(turn), reach = Math.ceil(Math.hypot(p.w, p.h) / 2) + 1;
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
      const sx = cos * dx + sin * dy + p.w / 2 - 0.5, sy = -sin * dx + cos * dy + p.h / 2 - 0.5, x0 = Math.floor(sx), y0 = Math.floor(sy), v = [0, 0, 0, 0];
      for (const [i, j, f] of [[x0, y0, (1 - sx + x0) * (1 - sy + y0)], [x0 + 1, y0, (sx - x0) * (1 - sy + y0)], [x0, y0 + 1, (1 - sx + x0) * (sy - y0)], [x0 + 1, y0 + 1, (sx - x0) * (sy - y0)]]) {
        if (i < 0 || j < 0 || i >= p.w || j >= p.h) continue;
        const o = (j * p.w + i) * 4, a = (p.d[o + 3] / 255) * f;
        v[0] += p.d[o] * a; v[1] += p.d[o + 1] * a; v[2] += p.d[o + 2] * a; v[3] += a;
      }
      if (v[3] < 0.004) continue;
      const o = ((((Math.round(best[1]) + dy) % H + H) % H) * W + (((Math.round(best[0]) + dx) % W + W) % W)) * 4;
      for (let c = 0; c < 4; c++) tile[o + c] = v[c] + tile[o + c] * (1 - v[3]);
    }
  }
  const o = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) { const a = tile[i * 4 + 3]; if (a) for (let c = 0; c < 3; c++) o[i * 4 + c] = Math.min(255, tile[i * 4 + c] / a); o[i * 4 + 3] = 255 * Math.min(1, a); }
  await sharp(o, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 82, alphaQuality: 88 }).toFile(`${ui}motes/${id}.webp`);
}

// Snow: the white dabs of paint in Van Gogh's orchard.
await scatter('snow', spots(await lift(art + 'room.almond-orchard.webp', [150, 0, 640, 390], (c) => (light(...c) - 176) / 34 - Math.max(0, Math.max(...c) - Math.min(...c) - 46) / 20).then((p) => { for (let i = 0; i < p.d.length; i += 4) for (let k = 0; k < 3; k++) p.d[i + k] = 215 + p.d[i + k] * 0.16; return p; }), 10, 70).filter((p) => Math.max(p.w, p.h) < 1.7 * Math.min(p.w, p.h)), 80, [5, 18]);
// Rose petals from The Roses of Heliogabalus.
await scatter('petals', spots(await lift(art + 'rose-banquet.webp', [280, 240, 190, 190], ([r, g, b]) => Math.min((r - 128) / 40, (r - g - 8) / 22, (b - 78) / 30)), 20, 95), 46, [12, 27]);
// Leaves from Merian's plate. The paper is left behind.
{
  const paper = ([r, g, b]) => (232 - light(r, g, b)) / 46, from = art + 'caterpillar.webp';
  const leaves = await Promise.all([[[80, 190], [158, 188], [221, 233], [223, 287], [204, 330], [190, 330], [128, 270]], [[288, 272], [313, 213], [398, 166], [514, 188], [510, 202], [440, 248], [322, 271]], [[266, 312], [321, 312], [328, 393], [280, 396], [266, 340]], [[312, 575], [372, 590], [392, 632], [362, 727], [338, 727], [308, 592]], [[240, 326], [268, 262], [322, 246], [414, 264], [420, 277], [348, 318], [238, 331]]].map(async (shape) => {
    const xs = shape.map((p) => p[0]), ys = shape.map((p) => p[1]), left = Math.min(...xs), top = Math.min(...ys), inside = within(shape);
    return lift(from, [left, top, Math.max(...xs) - left, Math.max(...ys) - top], (c, x, y) => (inside(x + left, y + top) ? paper(c) : 0));
  }));
  await scatter('leaves', leaves, 15, [26, 50]);
}
// Manet's soap bubble. The dark room behind it becomes see-through.
{
  const b = await lift(art + 'bubble-blower.webp', [21, 88, 82, 82], (c, x, y) => (40.5 - Math.hypot(x - 41, y - 41)) / 2.5);
  for (let i = 0; i < b.d.length; i += 4) { const top = Math.max(b.d[i], b.d[i + 1], b.d[i + 2]), a = clamp(top / 205 - 0.1); for (let k = 0; k < 3; k++) b.d[i + k] = Math.min(255, 70 + (b.d[i + k] / Math.max(1, top)) * 200); b.d[i + 3] *= a; }
  await scatter('bubbles', [b], 16, [14, 54]);
}
// The crows over Van Gogh's wheatfield. They fly on across the picture.
await scatter('crows', spots(await lift(art + 'room.field-of-crows.webp', [480, 120, 420, 146], (c) => (98 - Math.max(...c)) / 34), 45, 900), 18, [22, 46], { spin: 14, under: [art + 'room.field-of-crows.webp', { left: 60, top: 400, width: 170, height: 170 }] });
// Nicolaas Struyk's moth, painted on plain paper. It gets a few brothers.
{
  const m = await lift(art + 'emperor-moth.webp', [84, 180, 430, 470], ([r, g, b]) => (Math.hypot(238 - r, 230 - g, 212 - b) - 34) / 38), [moth] = spots(m, 20000, 1e9);
  await scatter('moths', [moth], 9, [32, 60]);
}
// Stars out of The Starry Night, with the night around them fading away.
await scatter('stars', await Promise.all([[221, 113, 38], [310, 234, 28], [122, 353, 30], [340, 393, 60], [685, 160, 42], [593, 46, 44], [35, 334, 20]].map(([x, y, r]) =>
  lift(art + 'room.starry-village.webp', [x - r, y - r, 2 * r, 2 * r], (c, px, py) => { const far = Math.hypot(px - r, py - r) / r; return clamp(1.25 - 1.25 * far) * clamp(0.25 + (light(...c) - 70) / 110 + (0.4 - far)); }))), 18, [20, 62]);
// Falling gold coins: the florin that lies on the stake tray.
{
  const { data: d, info: i } = await sharp(ui + 'florin.webp').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  await scatter('florins', [{ w: i.width, h: i.height, d }], 17, [18, 36], { squash: [1, 0.35, 0.75, 0.15, 0.55] });
}
// Whistler's sparks, lifted off the night: brightness becomes transparency. The same sparks, dyed redder, fly up from a fire.
{
  const box = [30, 0, 900, 440], [left, top, width, height] = box, far = await sharp(await sharp(art + 'room.falling-rocket.webp').extract({ left, top, width, height }).removeAlpha().png().toBuffer()).blur(6).raw().toBuffer();
  for (const [id, dye] of [['rocket', (g, b) => [255, 160 + g * 0.5, 70 + b * 0.7]], ['embers', (g, b) => [255, 78 + g * 0.45, 16 + b * 0.25]]]) {
    const night = await lift(art + 'room.falling-rocket.webp', box, (c, x, y) => { const i = (y * width + x) * 3; return (c[0] - far[i] + 0.5 * (c[1] - far[i + 1]) - 20) / 46; });
    for (let i = 0; i < night.d.length; i += 4) { const c = dye(night.d[i + 1], night.d[i + 2]); for (let k = 0; k < 3; k++) night.d[i + k] = Math.min(255, c[k]); }
    await scatter(id, spots(night, 7, 130), 150, [3, 19]);
  }
}

// Snowflakes grow six arms that are all alike. These are the seed heads of the grasses in Dürer's Great Piece of Turf, each mirrored down its stem, turned round six times and bleached to ice.
{
  const heads = [[224, 0, 94, 25], [177, 66, 88, 16], [333, 145, 80, 15], [387, 86, 74, 14], [533, 193, 72, 13]], R = 4, flakes = [];
  for (const [k, [x, top, tall, wide]] of heads.entries()) {
    const left = x - wide, width = 2 * wide, piece = await lift(art + 'piece-of-turf.webp', [left, top, width, tall], (c) => (206 - light(...c)) / 62);
    const big = await sized(piece, width * R, tall * R), arm = tall * R, half = wide * R, side = 2 * arm + 8, d = Buffer.alloc(side * side * 4), hub = [0.1, 0.02, 0.16, 0.06, 0.12][k] * arm;
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
      const dx = i - side / 2 + 0.5, dy = j - side / 2 + 0.5, far = Math.hypot(dx, dy), turn = Math.PI / 3, a = Math.atan2(dx, -dy), off = Math.abs(a - Math.round(a / turn) * turn);
      // Along the arm from the middle, and away from its stem.
      const up = far * Math.cos(off) - hub, out = far * Math.sin(off), sx = Math.round(half + out), sy = Math.round(arm - 1 - up), o = (j * side + i) * 4;
      const seed = up >= 0 && sx < big.w && sy >= 0 && sy < big.h ? big.d[(sy * big.w + sx) * 4 + 3] / 255 : 0, stem = far < arm * 0.96 ? clamp((arm * 0.017 + 0.8 - out) / 1.6) : 0, solid = Math.max(seed, stem);
      const shine = 0.62 + 0.38 * clamp(1.15 - out / (half * 0.7)) - 0.1 * clamp((dx + dy) / arm);
      d[o] = 255 * clamp(0.7 + 0.32 * shine); d[o + 1] = 255 * clamp(0.82 + 0.2 * shine); d[o + 2] = 255; d[o + 3] = 255 * clamp(solid);
    }
    flakes.push(await sized({ w: side, h: side, d }, 190));
  }
  await scatter('snowflakes', flakes, 26, [16, 52], { spin: 30 });
}

// ---- borders that move: bodies unrolled into straight strips, which the game lays around a card and bends ----
/** A painting that can be read between its pixels. */
async function open(id) {
  const { data: d, info: { width: w, height: h } } = await sharp(`${art}${id}.webp`).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return (x, y) => { x = Math.max(0, Math.min(w - 1.001, x)); y = Math.max(0, Math.min(h - 1.001, y)); const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, g = (i, j, c) => d[(j * w + i) * 3 + c]; return [0, 1, 2].map((c) => (g(a, b, c) * (1 - u) + g(a + 1, b, c) * u) * (1 - v) + (g(a, b + 1, c) * (1 - u) + g(a + 1, b + 1, c) * u) * v); };
}
/** Straighten a body that runs through [x, y, half its width] points. With `even` it's made equally wide all along, so it can repeat; otherwise it keeps its outline. */
async function unroll(id, see, pts, half, even, tone) {
  const R = 4, fine = [], line = [];
  for (let i = 0; i < pts.length - 1; i++) for (let t = 0; t < 1; t += 0.01) { const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map((k) => pts[Math.max(0, Math.min(pts.length - 1, k))]); fine.push(a.map((_, q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3))); }
  for (let i = 1, left = 0; i < fine.length; i++) { left -= Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]); if (left <= 0) { line.push(fine[i]); left += 1 / R; } }
  const w = line.length, h = 2 * half * R, out = Buffer.alloc(w * h * 4);
  line.forEach(([x, y, hw], i) => {
    const a = line[Math.max(0, i - 3)], b = line[Math.min(w - 1, i + 3)], n = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (a[1] - b[1]) / n, ny = (b[0] - a[0]) / n;
    for (let j = 0; j < h; j++) { const v = (j + 0.5) / R - half, k = even ? (v * hw) / half : v; out.set(tone(see(x + nx * k, y + ny * k)).map((c) => Math.max(0, Math.min(255, c))), (j * w + i) * 4); out[(j * w + i) * 4 + 3] = even ? 255 : 255 * clamp((hw - Math.abs(v)) / 1.1); }
  });
  await sharp(out, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 88, alphaQuality: 95 }).toFile(`${ui}live/${id}.webp`);
}
{
  // The snake that hangs lowest from Caravaggio's Medusa. A little is shaved off its sides, where the green shield shows.
  const see = await open('medusa'), lift = (g, m) => (c) => c.map((x) => 255 * (x / 255) ** g * m);
  const snake = [[163, 789, 2.7], [169, 776, 8.7], [178, 765, 12], [188, 755, 13], [196, 744, 11], [198, 731, 9.5], [193, 717, 9.5], [181, 708, 9.5], [166, 707, 9.5], [151, 706, 9], [138, 697, 10.5], [129, 684, 11], [125, 669, 11.5], [126, 654, 12], [132, 639, 13.5], [141, 624, 15], [144, 609, 16.5], [139, 594, 16.5], [127, 581, 16], [113, 568, 16], [101, 553, 15.5], [94, 540, 15]];
  await unroll('serpent-head', see, snake.slice(0, 11), 16, false, lift(0.82, 1.08)); await unroll('serpent-body', see, snake.slice(9), 14, true, lift(0.68, 1.16));
}
{
  // Chen Rong's ink dragon, in gold: the ink stays dark, and what he left light keeps its own light.
  const see = await open('cloud-dragon'), stops = [[46, 22, 6], [150, 92, 24], [232, 184, 92], [255, 244, 206]], gold = (c) => { const l = Math.max(0, Math.min(0.999, (light(...c) - 45) / 165)) * 3, k = Math.floor(l); return stops[k].map((x, i) => x + (stops[k + 1][i] - x) * (l - k)); };
  await unroll('dragon-body', see, [[284, 298, 21], [300, 300, 26], [320, 299, 28], [340, 296, 28], [360, 294, 28], [380, 292, 26], [400, 290, 23], [414, 290, 20]], 26, true, gold);
  const R = 3, whole = async (id, [x, y, w, h], from, to, shape) => {
    const d = `M${shape.map(([a, b]) => `${(a - x) * R} ${(b - y) * R}`).join('L')}z`, mask = async (inner, soft) => sharp(Buffer.from(`<svg width="${w * R}" height="${h * R}"><path fill="#fff" ${inner} d="${d}"/></svg>`)).flatten({ background: '#000' }).blur(soft).extractChannel(0).raw().toBuffer();
    // Spikes and whiskers stand free at the edge. Further in it's solid.
    const edge = await mask('', 4), solid = await mask('stroke="#000" stroke-width="15" stroke-linejoin="round"', 3), out = Buffer.alloc(w * h * R * R * 4);
    for (let j = 0; j < h * R; j++) for (let i = 0; i < w * R; i++) { const c = see(x + i / R, y + j / R), k = j * w * R + i; out.set(gold(c), k * 4); out[k * 4 + 3] = Math.max(edge[k] * clamp((light(...c) - from) / (to - from)), solid[k]); }
    await sharp(out, { raw: { width: w * R, height: h * R, channels: 4 } }).webp({ quality: 88, alphaQuality: 95 }).toFile(`${ui}live/${id}.webp`);
  };
  await whole('dragon-head', [48, 126, 296, 162], 48, 96, [[52, 150], [70, 136], [110, 138], [150, 150], [170, 134], [200, 138], [232, 146], [300, 136], [322, 142], [300, 152], [250, 158], [262, 182], [300, 205], [338, 234], [326, 242], [290, 236], [262, 222], [270, 246], [240, 250], [215, 246], [196, 238], [198, 282], [186, 262], [172, 250], [150, 240], [128, 222], [112, 206], [80, 194], [58, 178]]);
  await whole('dragon-claw', [298, 312, 126, 138], 58, 104, [[372, 318], [420, 320], [404, 350], [402, 392], [404, 428], [392, 424], [382, 414], [378, 444], [366, 446], [346, 418], [350, 412], [336, 404], [312, 402], [304, 376], [312, 372], [326, 392], [346, 384], [356, 362], [368, 340]]);
}
// The crimson silk, one side of its border.
await sharp(large['crimson-silk']).extract({ left: 186, top: 0, width: 708, height: 81 }).webp({ quality: 90 }).toFile(ui + 'live/ripple.webp');
// The wind in The Starry Night, which the game colours and lets blow around the card.
await sharp(art + 'room.starry-village.webp').extract({ left: 330, top: 132, width: 300, height: 170 }).resize(900, 510).greyscale().normalise().webp({ quality: 86 }).toFile(ui + 'live/cosmos.webp');
await fs.copyFile(ui + 'motes/stars.webp', ui + 'live/cosmos-stars.webp');
// The flames on the head of Arcimboldo's Fire, drawn out upwards. Only the brushwork is kept, evenly light all over and without a seam, and the game lets it climb and gives it its colours.
{
  const N = 384, fade = 96, M = N + fade, cut = sharp(await sharp(art + 'bonfire-king.webp').extract({ left: 178, top: 26, width: 250, height: 76 }).greyscale().toBuffer()).resize(M, M, { fit: 'fill', kernel: 'cubic' }).extractChannel(0);
  const fine = await cut.clone().raw().toBuffer(), wide = await sharp(fine, { raw: { width: M, height: M, channels: 1 } }).blur(44).extractChannel(0).raw().toBuffer(), n = Float32Array.from(fine, (v, i) => v - wide[i]), at = (x, y) => n[y * M + x], o = new Float32Array(N * N);
  // The strip that is left over on each side fades into the other side.
  const mix = (x, y) => { const u = x < fade ? x / fade : 1; return at(x, y) * u + (u < 1 ? at(x + N, y) * (1 - u) : 0); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const v = y < fade ? y / fade : 1; o[y * N + x] = mix(x, y) * v + (v < 1 ? mix(x, y + N) * (1 - v) : 0); }
  const sorted = Float32Array.from(o).sort(), lo = sorted[Math.floor(N * N * 0.02)], hi = sorted[Math.floor(N * N * 0.98)];
  await sharp(Buffer.from(o.map((v) => 255 * clamp((v - lo) / (hi - lo)))), { raw: { width: N, height: N, channels: 1 } }).webp({ quality: 86 }).toFile(ui + 'live/fire.webp');
}
await fs.copyFile(ui + 'motes/embers.webp', ui + 'live/fire-sparks.webp');
console.log(Object.keys(rims).length, 'borders,', (await fs.readdir(ui + 'motes')).length, 'effects');
