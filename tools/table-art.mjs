// Cuts the main menu's gallery, the big curtain, the mouse pointer and the prizes of a draft out of a painting and photographs of real objects.
// Nothing here is drawn: shapes are only used as masks. Usage: node table-art.mjs <folder with the originals>
// gallery.jpg: David Teniers the Younger, The Archduke Leopold Wilhelm in His Painting Gallery, c. 1651 (Prado, from Wikimedia Commons).
// The rest are open-access photographs from the Cleveland Museum of Art, named after their accession number:
// 1989.166.1: Candlestick, gilt metal, c. 1740. 1973.169.1: Candlestick Depicting the Triumph of Diana, painted enamel, c. 1565.
// 1915.573.1: Candlestick, carved and gilded wood, late 1400s. 1966.475: House of Fabergé, Clock, nephrite, 1908-17. 1966.476: the same, rhodonite, c. 1905-15.
// 1967.194.a: Brush with Carved Designs, bamboo, 1573-1619. 1916.1709: Stiletto, c. 1650. 1985.119.a: Katar, steel and gold, 1700s. 1978.25: Pin, gold and glass, c. 500 BC.
// back-6.jpg, back-7.jpg, back-9.jpg, back-10.jpg: The Peacock, 1896; wallpaper, c. 1880; silk with a dragon, 1800s; Flying Bats, stencil, about 1800 (Cooper Hewitt 1938-62-56, CH625, 1962-79-1, CHP6084).
// back-8.jpg: Brocaded velvet cushion cover with crescents, 1525-75 (Cleveland 2009.282).
// moran.jpg: Thomas Moran's Box of Palettes and Brushes (Smithsonian American Art Museum 1948.8.5A-O).
// lady.jpg: Sight, from The Lady and the Unicorn, c. 1500 (Musée de Cluny, from Wikimedia Commons; the picture of the card sense-sight).
// 1940.596: Silk Velvet with Gold in Pomegranate Pattern, 1450-1500. 1929.82: Two-color Velvet with Gold, 1450-1500. 1918.225: Velvet with gold discs, late 1200s.
import sharp from 'sharp';
const src = process.argv[2], out = new URL('../web/public/ui/', import.meta.url).pathname.slice(1).replace(/%20/g, ' ');
const load = async (s) => { const { data, info } = await s.removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true }); return { d: data, w: info.width, h: info.height }; };
const png = (d, w, h, channels = 4) => sharp(d, { raw: { width: w, height: h, channels } }).png().toBuffer();
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

// ---- the gallery ----
async function gallery() {
  await sharp(`${src}/gallery.jpg`).resize({ width: 2400 }).webp({ quality: 80 }).toFile(`${out}gallery.webp`);
}

// ---- the pointer: the watch's own hour hand, which is an arrow already. Only its head and the start of its shaft are used, a little narrower, so it reads as a pointer. ----
async function pointer() {
  const hand = await sharp(`${out}hand-hour.webp`).ensureAlpha().extract({ left: 0, top: 0, width: 133, height: 118 }).resize(92, 118, { fit: 'fill' }).png().toBuffer();
  const turned = await sharp(await sharp(hand).extend({ top: 60, bottom: 60, left: 74, right: 74, background: '#0000' }).png().toBuffer()).rotate(-33, { background: '#0000' }).trim({ threshold: 1 }).png().toBuffer();
  await point('pointer', turned, 40, [[1.2, 1.16, 1.08], [18, 12, 2]], [[1.62, 1.44, 1.02], [18, 12, 2]]);
}
/** The four files of a pointer, plain and lit up, for normal and sharp screens. Prints where its tip is, which is what clicks: src/ui/prizes.ts has to know. */
async function point(file, turned, across, plain, lit) {
  for (const [name, [light, lift], rim] of [[file, plain, '#140a06'], [`${file}-lit`, lit, '#5a2c05']]) for (const [suffix, size] of [['', across], ['-2x', across * 2]]) {
    const pad = Math.round((size / across) * 2), body = await sharp(turned).linear([...light, 1], [...lift, 0]).resize({ height: size, width: size, fit: 'inside' }).extend({ top: pad, bottom: pad, left: pad, right: pad, background: '#0000' }).png().toBuffer(), { width, height } = await sharp(body).metadata();
    // Its own shadow, spread a little, so it can be seen on anything.
    const shade = await sharp(body).extractChannel(3).blur(size / across * 1.43).linear(3.2, 0).toColourspace('b-w').raw().toBuffer(), dark = await sharp({ create: { width, height, channels: 3, background: rim } }).joinChannel(shade, { raw: { width, height, channels: 1 } }).png().toBuffer();
    const done = await sharp(dark).composite([{ input: body }]).png().toBuffer();
    await sharp(done).toFile(`${out}${name}${suffix}.png`);
    if (name === file) { const { d, w, h } = await alpha(body); let best = [0, 0, 1e9]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[y * w + x] > 150 && x + y < best[2]) best = [x, y, x + y]; console.log(`${name}${suffix} ${w}x${h}, tip at ${best[0]} ${best[1]}`); }
  }
}
const alpha = async (b) => { const { data, info } = await sharp(b).extractChannel(3).raw().toBuffer({ resolveWithObject: true }); return { d: data, w: info.width, h: info.height }; };

/** Everything that isn't the object: a flood from the edges of the photograph, over ground that changes slowly. */
function flood({ d, w, h }, isGround) {
  const bare = new Uint8Array(w * h), todo = [];
  for (let x = 0; x < w; x++) todo.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) todo.push(y * w, y * w + w - 1);
  while (todo.length) {
    const i = todo.pop();
    if (bare[i] || !isGround(i)) continue;
    bare[i] = 1; const x = i % w, y = (i - x) / w;
    if (x) todo.push(i - 1); if (x < w - 1) todo.push(i + 1); if (y) todo.push(i - w); if (y < h - 1) todo.push(i + w);
  }
  return bare;
}
/** Cut an object out along the edge of the flood, a little inside it, with a soft edge. */
async function cut(s, bare, tight = 150) {
  const m = Buffer.from(bare.map((b) => (b ? 0 : 255))), soft = await sharp(m, { raw: { width: s.w, height: s.h, channels: 1 } }).median(5).blur(1.6).linear(255 / (255 - tight), (-tight * 255) / (255 - tight)).toColourspace('b-w').raw().toBuffer();
  return sharp(s.d, { raw: { width: s.w, height: s.h, channels: 3 } }).joinChannel(soft, { raw: { width: s.w, height: s.h, channels: 1 } }).png().toBuffer();
}

/** Put a thing together again from pieces of its length, [from, to, how long now], because at this size a whole one would be as thin as a hair. */
const shorten = async (thing, wide, pieces) => {
  const { width, height } = await sharp(thing).metadata(), parts = []; let top = 0;
  for (const [from, to, long] of pieces) { parts.push({ input: await sharp(thing).extract({ left: 0, top: Math.round(from * height), width, height: Math.round(to * height) - Math.round(from * height) }).resize(wide, long, { fit: 'fill' }).png().toBuffer(), left: 0, top }); top += long; }
  return sharp({ create: { width: wide, height: top, channels: 4, background: '#0000' } }).composite(parts).png().toBuffer();
};
const turn = async (thing, by) => { const b = await sharp(thing).extend({ top: 20, bottom: 20, left: 20, right: 20, background: '#0000' }).png().toBuffer(); return sharp(await sharp(b).rotate(by, { background: '#0000' }).png().toBuffer()).trim({ threshold: 1 }).png().toBuffer(); };
const make = async (id, thing, by, across, plain, lit) => { const t = await turn(thing, by); await sharp(t).resize({ width: 320, height: 320, fit: 'inside', withoutEnlargement: true }).webp({ quality: 88, alphaQuality: 92 }).toFile(`${out}pointer-${id}.webp`); await point(`pointer-${id}`, t, across, plain, lit); };

// ---- pointers: real things with a point. They're photographed standing on it, so they're turned over to point up and to the left. ----
async function pointers() {
  /** Where a thing isn't its backdrop, which is smooth: compare every row with the backdrop on both sides of it. `solid` says from which row on everything between the edges belongs to the thing,
   *  and `edges` follows both edges by hand, [y, left, right] in the photograph, where steel has the same grey as the backdrop. */
  const lift = async (file, box, scale, { min = 14, solid = 0, edges = [] }) => {
    const s = await load(sharp(`${src}/${file}.jpg`).extract(box).resize({ width: Math.round(box.width * scale) })), { d, w, h } = s, on = new Uint8Array(w * h), edge = 6;
    for (let y = 0; y < h; y++) {
      const side = (x0) => [0, 1, 2].map((k) => { let t = 0; for (let x = x0; x < x0 + edge; x++) t += d[(y * w + x) * 3 + k]; return t / edge; }), a = side(0), b = side(w - edge);
      for (let x = 0; x < w; x++) { const t = x / (w - 1); if ([0, 1, 2].reduce((n, k) => n + Math.abs(d[(y * w + x) * 3 + k] - a[k] - (b[k] - a[k]) * t), 0) > min) on[y * w + x] = 1; }
    }
    // Specks of dust in the photograph go before the edges are looked for.
    const clean = await sharp(Buffer.from(on.map((v) => v * 255)), { raw: { width: w, height: h, channels: 1 } }).median(5).toColourspace('b-w').raw().toBuffer();
    for (let y = Math.round(solid * h); y < h; y++) { let a = -1, b = -1; for (let x = 0; x < w; x++) if (clean[y * w + x] > 127) { if (a < 0) a = x; b = x; } if (a >= 0) clean.fill(255, y * w + a, y * w + b + 1); }
    for (let i = 1; i < edges.length; i++) {
      const at = (y) => Math.round((y - box.top) * scale), [[y0, a0, b0], [y1, a1, b1]] = [edges[i - 1], edges[i]];
      for (let y = at(y0); y < at(y1); y++) { const t = (y - at(y0)) / (at(y1) - at(y0)), x = (p, q) => Math.round((p + (q - p) * t - box.left) * scale); clean.fill(0, y * w, (y + 1) * w); clean.fill(255, y * w + x(a0, a1), y * w + x(b0, b1) + 1); }
    }
    return sharp(await cut(s, clean.map((v) => (v > 127 ? 0 : 1)))).trim({ threshold: 1 }).png().toBuffer();
  };
  const brush = await lift('1967.194.a', { left: 560, top: 260, width: 430, height: 2960 }, 0.6, { min: 16 });
  const dagger = await lift('1916.1709', { left: 1130, top: 300, width: 460, height: 2900 }, 0.8, { min: 26 });
  const katar = await lift('1985.119.a', { left: 560, top: 260, width: 700, height: 2980 }, 0.6, { min: 40, solid: 0.5, edges: [[1800, 717, 1068], [2000, 735, 1049], [2160, 756, 1033], [2400, 780, 1013], [2560, 792, 1000], [2700, 804, 985], [2780, 813, 978], [2920, 831, 958], [3020, 846, 941], [3100, 866, 924], [3150, 882, 906], [3178, 892, 894]] });
  const pin = await lift('1978.25', { left: 600, top: 420, width: 540, height: 2160 }, 0.7, { min: 40 });
  await make('brush', await shorten(brush, 122, [[0, 0.06, 56], [0.42, 0.8, 500], [0.8, 1, 330]]), 138, 54, [[1.5, 1.4, 1.3], [10, 8, 6]], [[2, 1.75, 1.35], [18, 12, 4]]);
  await make('dagger', await shorten(dagger, 210, [[0, 0.335, 420], [0.335, 1, 420]]), 140, 50, [[1.2, 1.18, 1.12], [10, 8, 4]], [[1.6, 1.44, 1.1], [18, 12, 2]]);
  await make('katar', await shorten(katar, 250, [[0, 0.3, 120], [0.3, 0.5, 170], [0.5, 1, 420]]), 142, 52, [[1.2, 1.18, 1.12], [10, 8, 4]], [[1.6, 1.44, 1.1], [18, 12, 2]]);
  await make('pin', await shorten(pin, 190, [[0, 0.2, 190], [0.2, 1, 470]]), 140, 48, [[1.2, 1.16, 1.08], [10, 8, 2]], [[1.55, 1.36, 1.05], [18, 12, 2]]);
}

// ---- the classic paintbrush: one of Thomas Moran's own, with a wooden handle, a tin ferrule and hog bristle ----
async function moran() {
  // It lies at an angle in a photograph with all his things, so it's read along its length: across is x, and y runs from the bristles down.
  const s = await load(sharp(`${src}/moran.jpg`)), px = reader(s), tip = [2493.6, 1247.8], foot = [1250.8, 1968.8], long = Math.hypot(foot[0] - tip[0], foot[1] - tip[1]), W = 320, H = Math.round((long + 60) * 2);
  const along = [(foot[0] - tip[0]) / long, (foot[1] - tip[1]) / long], d = Buffer.alloc(W * H * 3), at = (x, y) => { const a = y / 2 - 30, b = x / 2 - W / 4; return px(tip[0] + along[0] * a + along[1] * b, tip[1] + along[1] * a - along[0] * b); };
  // The ferrule is as grey as the table it lies on, so the edges are followed by hand: [y, left, right].
  const edges = [[50, 148, 162], [60, 128, 165], [80, 111, 175], [100, 103, 181], [130, 96, 188], [160, 93, 191], [180, 90, 193], [220, 89, 194], [250, 90, 192], [280, 94, 190], [320, 98, 188], [370, 102, 185], [430, 104, 182], [480, 104, 181], [520, 104, 178], [537, 106, 178], [555, 105, 180], [575, 106, 180], [582, 103, 181], [620, 98, 185], [800, 99, 192], [980, 103, 193], [1160, 107, 194], [1520, 114, 194], [1880, 121, 197], [2240, 128, 200], [2600, 134, 202], [2860, 140, 204], [2895, 143, 203], [2938, 168, 182]];
  const bare = new Uint8Array(W * H).fill(1);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) at(x, y).forEach((v, k) => { d[(y * W + x) * 3 + k] = v; });
  for (let y = 0; y < H; y++) {
    const i = edges.findIndex(([y1]) => y1 > y);
    if (i < 1) continue;
    const [y0, a0, b0] = edges[i - 1], [y1, a1, b1] = edges[i], t = (y - y0) / (y1 - y0);
    for (let x = Math.round(a0 + (a1 - a0) * t); x <= b0 + (b1 - b0) * t; x++) bare[y * W + x] = 0;
  }
  // It has just been in the paint: the crimson of the coat in Sargent's Dr. Pozzi, as thick as the bristles let it be, and further up along some hairs than along others.
  const coat = await load(sharp(new URL('../web/public/art/collector.webp', import.meta.url).pathname.slice(1).replace(/%20/g, ' '))), dip = reader(coat), lum = (j) => (d[j] + d[j + 1] + d[j + 2]) / 3;
  for (let x = 80; x < 200; x++) {
    const hair = [0, 1, 2, 3, 4].reduce((n, k) => n + lum(((100 + k * 10) * W + x) * 3), 0) / 5, end = 128 + (hair - 165) * 0.5;
    for (let y = 40; y < 175; y++) { const j = (y * W + x) * 3, t = 0.94 * (1 - smoothstep(end - 16, end + 6, y)), c = dip(coat.w * 0.42 + (x - 80) * 0.7, coat.h * 0.66 + y * 0.7), shine = clamp(0.62 + ((lum(j) - 150) / 150) * 0.9, 0.35, 1.5); for (let k = 0; k < 3; k++) d[j + k] = clamp(d[j + k] * (1 - t) + (c[k] * 1.5 + (k ? 0 : 34)) * shine * t, 0, 255); }
  }
  const brush = await sharp(await cut({ d, w: W, h: H }, bare)).trim({ threshold: 1 }).png().toBuffer();
  // Bristles and ferrule nearly as long as they are, and a good deal less of the handle.
  await make('moran', await shorten(brush, 128, [[0, 0.041, 150], [0.041, 0.19, 270], [0.19, 0.72, 270], [0.72, 1, 190]]), -42, 60, [[1.16, 1.14, 1.1], [8, 6, 4]], [[1.5, 1.38, 1.08], [18, 12, 2]]);
}

// ---- candlesticks, each with the painted wax candle the game's own candlestick has ----
async function candlesticks() {
  const W = 240, H = 642, own = sharp(`${out}candle.webp`).ensureAlpha(), wax = await sharp(await own.clone().extract({ left: 0, top: 0, width: 120, height: 98 }).png().toBuffer()).trim({ threshold: 1 }).png().toBuffer();
  const make = async (name, stick, { tall, sink = 10, wide = 74, x = 0.5 }) => {
    const clean = await sharp(stick).trim({ threshold: 1 }).resize({ width: W, height: tall, fit: 'inside' }).png().toBuffer(), m = await sharp(clean).metadata(), left = Math.round((W - m.width) / 2);
    const candle = await sharp(wax).resize({ width: wide, height: H - m.height + sink, fit: 'fill' }).png().toBuffer();
    // The candle stands in the holder, so the holder's front edge goes over its foot.
    await sharp({ create: { width: W, height: H, channels: 4, background: '#0000' } }).composite([{ input: candle, left: clamp(Math.round(left + m.width * x - wide / 2), 0, W - wide), top: 0 }, { input: clean, left, top: H - m.height }]).webp({ quality: 88, alphaQuality: 92 }).toFile(`${out}candle-${name}.webp`);
  };
  const gold = await load(sharp(`${src}/1989.166.1.jpg`).extract({ left: 880, top: 360, width: 1560, height: 2560 }).resize({ width: 780 }));
  const enamel = await load(sharp(`${src}/1973.169.1.jpg`).extract({ left: 340, top: 320, width: 1580, height: 2960 }).resize({ width: 790 }));
  const wood = await load(sharp(`${src}/1915.573.1.jpg`).extract({ left: 130, top: 430, width: 1260, height: 2790 }).resize({ width: 840 }));
  // Gold is warm and its backdrop isn't. The enamel has a gold rim and hard edges on a smooth grey. The wood stands on pale paper.
  const warm = (s, n) => (i) => s.d[i * 3] - s.d[i * 3 + 2] < n;
  const smooth = await sharp(enamel.d, { raw: { width: enamel.w, height: enamel.h, channels: 3 } }).greyscale().blur(1.2).toColourspace('b-w').raw().toBuffer();
  const still = (i) => { const x = i % enamel.w, k = 3; if (x < k || x >= enamel.w - k || i < enamel.w * k || i >= enamel.w * (enamel.h - k)) return true; return Math.abs(smooth[i - k] - smooth[i + k]) + Math.abs(smooth[i - k * enamel.w] - smooth[i + k * enamel.w]) < 9 && enamel.d[i * 3] - enamel.d[i * 3 + 2] < 14; };
  const pale = (i) => { const [r, g, b] = [wood.d[i * 3], wood.d[i * 3 + 1], wood.d[i * 3 + 2]]; return (r + g + b) / 3 > 158 && r - b < 18; };
  await make('rococo', await cut(gold, flood(gold, warm(gold, 24))), { tall: 430, sink: 6, wide: 66, x: 0.475 });
  await make('enamel', await cut(enamel, flood(enamel, still), 238), { tall: 446, sink: 12, wide: 62, x: 0.5 });
  await make('gothic', await cut(wood, flood(wood, pale)), { tall: 470, sink: 4, wide: 70, x: 0.5 });
}

// ---- two clocks by Fabergé, with their hands taken off so the game can turn its own ----
const N = 480, polar = (x, y) => [Math.hypot(x, y), (Math.atan2(x, -y) * 180) / Math.PI];
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** How much of a turned copy to lay over a point: full inside the sector, nothing outside it. */
const within = (t, mid, half, soft) => { const off = Math.abs(((t - mid + 540) % 360) - 180); return 1 - smoothstep(half - soft, half, off); };
function reader({ d, w, h }) {
  return (x, y) => { const x0 = clamp(Math.floor(x), 0, w - 2), y0 = clamp(Math.floor(y), 0, h - 2), a = clamp(x - x0), b = clamp(y - y0), at = (i, j, k) => d[((y0 + j) * w + x0 + i) * 3 + k]; return [0, 1, 2].map((k) => (at(0, 0, k) * (1 - a) + at(1, 0, k) * a) * (1 - b) + (at(0, 1, k) * (1 - a) + at(1, 1, k) * a) * b); };
}
const mix = (p, q, t) => p.map((v, k) => v * (1 - t) + q[k] * t);
/** Draw a round face: `at` gives the colour for a point, with 1 as the edge. */
async function face(name, at) {
  const o = Buffer.alloc(N * N * 4), half = N / 2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + 0.5 - half) / (half - 1), v = (y + 0.5 - half) / (half - 1), r = Math.hypot(u, v), i = (y * N + x) * 4, c = r < 1.02 ? at(u, v, r) : [0, 0, 0];
    for (let k = 0; k < 3; k++) o[i + k] = clamp(c[k], 0, 255);
    o[i + 3] = 255 * clamp((1 - r) * (half - 1) / 1.5);
  }
  await sharp(await png(o, N, N)).webp({ quality: 88, alphaQuality: 92 }).toFile(`${out}watch-${name}.webp`);
}
async function clocks() {
  // Rhodonite: white enamel in a ring of diamonds.
  {
    const s = await load(sharp(`${src}/1966.476.jpg`).extract({ left: 1200, top: 1200, width: 1080, height: 1040 }).resize(900).blur(0.6)), px = reader(s), R = 377, mid = [418, 425];
    const at = (r, t) => px(mid[0] + r * Math.sin((t * Math.PI) / 180), mid[1] - r * Math.cos((t * Math.PI) / 180));
    // The tips of the hands lay between two numbers each: [from, to] in degrees, out to a distance. The enamel on either side of them is drawn across.
    const inner = 208, tips = [[37, 51, 292], [127.5, 139, 246]], near = [[36, 63], [121, 143]];
    const across = (r, t, a, b) => mix(at(r, a), at(r, b), smoothstep(a, b, t));
    const clean = (r, t) => { for (const [a, b, far] of tips) if (t > a && t < b && r < far) return across(r, t, a, b); return at(r, t); };
    // Inside the numbers there's nothing but enamel, so where the hands were it's filled in smoothly from the rim of that circle. The maker's name stays.
    const rim = Array.from({ length: 180 }, (_, k) => { const t = k * 2, gap = near.find(([a, b]) => t > a && t < b), cs = [-3, 0, 3].map((d) => (gap ? across(inner + d, t, ...gap) : at(inner + d, t))); return [0, 1, 2].map((j) => cs.reduce((n, c) => n + c[j], 0) / cs.length); });
    await face('rhodonite', (u, v) => {
      const [r, t0] = polar(u * R, v * R), t = (t0 + 360) % 360, bare = Math.max(1 - smoothstep(70, 86, r), within(t, 89, 64, 8)) * (1 - smoothstep(inner - 4, inner + 5, r));
      if (!bare) return clean(r, t);
      const q = Math.min(r / inner, 0.985), sum = [0, 0, 0]; let all = 0;
      rim.forEach((c, k) => { const w = (1 - q * q) / (1 - 2 * q * Math.cos(((t - k * 2) * Math.PI) / 180) + q * q); all += w; for (let j = 0; j < 3; j++) sum[j] += c[j] * w; });
      return mix(clean(r, t), sum.map((x) => x / all), bare);
    });
  }
  // Nephrite: twelve enamel roses for the hours. It was photographed at an angle, so it's turned to face us first.
  {
    const s = await load(sharp(`${src}/1966.475.jpg`).extract({ left: 1130, top: 680, width: 1020, height: 1040 }).resize(900).blur(0.6)), px = reader(s), G = 1.3;
    // The angle it was photographed at, worked out from the places and sizes of all twelve roses. The middle of the ring is 0, 0 and the middles of the roses are 1 away from it.
    const seen = (u, v) => { const q = 1 + 0.0263 * u + 0.0106 * v; return [(444.74 + 284.27 * u + 6.62 * v) / q, (478.08 - 9.51 * u + 305.54 * v) / q]; };
    // Every rose was set by hand, so each is still a little off: where it really is in the photograph from 12 o'clock on, and how wide and high.
    const roses = [[441, 175, 116, 126], [579, 205, 110, 125], [675, 310, 101, 122], [708, 456, 95, 121], [675, 605, 93, 118], [582, 728, 99, 118], [448, 776, 109, 118], [306, 743, 121, 125], [205, 652, 119, 118], [165, 501, 127, 129], [199, 343, 124, 133], [307, 226, 137, 135]].map(([x, y, w, h], k) => {
      const a = (k * Math.PI) / 6, [sin, cos] = [Math.sin(a), Math.cos(a)], [x0, y0] = seen(sin, -cos), out = seen(1.206 * sin, -1.206 * cos), into = seen(0.794 * sin, -0.794 * cos);
      return [x - x0, y - y0, Math.hypot(w * sin, h * cos) / Math.hypot(out[0] - into[0], out[1] - into[1])];
    });
    const flat = (u, v) => {
      const r = Math.hypot(u, v) * G, t = ((polar(u, v)[1] + 360) % 360) / 30, k = Math.floor(t) % 12, [dx, dy, size] = mix(roses[k], roses[(k + 1) % 12], smoothstep(0.35, 0.65, t - Math.floor(t))), near = smoothstep(0.5, 0.74, r), f = r ? ((1 + (r - 1) * (1 + (size - 1) * near)) / r) * G : G, [x, y] = seen(u * f, v * f);
      return px(x + dx * near, y + dy * near);
    };
    const turn = (u, v, by) => { const a = (by * Math.PI) / 180; return flat(u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a)); };
    await face('nephrite', (u, v, r) => {
      const t = (polar(u, v)[1] + 360) % 360, q = r * G;
      let c = flat(u, v);
      if (q > 0.72) {
        // The tips of the hands lay over the leaves between 1 and 2, and over the rose of 7. Their neighbours lend a clean copy.
        c = mix(c, turn(u, v, -30), within(t, 46, 10, 3) * (1 - smoothstep(1.06, 1.12, q))); c = mix(c, turn(u, v, 30), within(t, 202, 12, 3) * (1 - smoothstep(0.98, 1.06, q)));
      }
      // Inside the ring there's only polished stone. The half without hands or reflections covers the rest.
      const stone = q < 0.3 ? turn((u / (r || 1)) * 0.3 / G, (v / (r || 1)) * 0.3 / G, 285 - t) : turn(u, v, 255 + (((t % 60) + 60) % 60) * 0.9 - t);
      return mix(stone, c, smoothstep(0.7, 0.76, q));
    });
  }
}

// ---- cloths for the stake tray ----
async function cloths() {
  for (const [name, file, box, light] of [['pomegranate', '1940.596', { left: 380, top: 560, width: 1440, height: 1080 }, 0.86], ['garden', '1929.82', { left: 120, top: 700, width: 1760, height: 1320 }, 0.92], ['discs', '1918.225', { left: 620, top: 420, width: 2000, height: 1500 }, 1.02]])
    await sharp(`${src}/${file}.jpg`).extract(box).resize(560, 420).modulate({ brightness: light, saturation: 1.08 }).webp({ quality: 84 }).toFile(`${out}cloth-${name}.webp`);
}

// ---- card backs: wallpapers, a silk, a velvet and a stencil. The first six come from tools/ui-art.mjs. ----
async function backs() {
  for (const [name, box, tone, paper = [1, 1, 1]] of [
    ['back-6', { left: 58, top: 110, width: 1088, height: 1450 }, { brightness: 0.86 }], ['back-7', { left: 270, top: 330, width: 660, height: 880 }, { brightness: 0.92, saturation: 1.15 }], ['back-8', { left: 50, top: 478, width: 1530, height: 2040 }, {}],
    ['back-9', { left: 692, top: 300, width: 694, height: 925 }, { brightness: 1.05, saturation: 1.15 }], ['back-10', { left: 1080, top: 130, width: 750, height: 1000 }, { saturation: 1.2 }, [0.88, 0.79, 0.63]],
  ]) await sharp(`${src}/${name}.jpg`).removeAlpha().toColourspace('srgb').extract(box).resize(330, 440, { fit: 'fill' }).modulate(tone).linear(paper, [0, 0, 0]).webp({ quality: 84 }).toFile(`${out}${name}.webp`);
}

// ---- the big curtain that closes before a match: the silk of the one that hangs in the rooms, without its rail, with a real weave laid over it ----
async function curtain() {
  const W = 960, H = 1100, weave = await sharp(`${out}linen.webp`).resize({ width: 700 }).greyscale().normalise().linear(0.12, 112).toColourspace('srgb').png().toBuffer();
  await sharp(await sharp(`${out}curtain.webp`).extract({ left: 6, top: 82, width: 452, height: 246 }).resize(W, H, { fit: 'fill', kernel: 'cubic' }).modulate({ brightness: 0.74, saturation: 1.1 }).png().toBuffer())
    .composite([{ input: weave, tile: true, blend: 'soft-light' }]).webp({ quality: 80 }).toFile(`${out}curtain-big.webp`);
}

// ---- the wall behind the match table: a strip of the same gallery, out of focus, because you're looking at the cards ----
async function far() {
  const g = sharp(`${out}gallery.webp`), { width: W, height: H } = await g.metadata();
  await g.extract({ left: 0, top: Math.round(H * 0.43), width: W, height: Math.round(H * 0.17) }).resize(1600).blur(1.6).modulate({ brightness: 0.8 }).webp({ quality: 76 }).toFile(`${out}far-wall.webp`);
}

// ---- the unicorn on a room that's won whatever the Power there ----
async function unicorn() {
  const s = sharp(`${src}/lady.jpg`), { width: W } = await s.metadata(), side = Math.round(W * 0.4);
  await s.extract({ left: Math.round(W * 0.565), top: Math.round(W * 0.41), width: side, height: side }).resize(192).webp({ quality: 88 }).toFile(`${out}unicorn.webp`);
}

// Name the parts to make only those, such as: node table-art.mjs <folder> pointers
const all = { gallery, far, curtain, pointer, pointers, moran, candlesticks, clocks, cloths, backs, unicorn }, only = process.argv.slice(3);
if (!only.length) await gallery();
await Promise.all(Object.entries(all).filter(([name]) => (only.length ? only.includes(name) : name !== 'gallery')).map(([, make]) => make()));
