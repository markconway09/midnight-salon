// Cuts everything that isn't a card or a room out of photographs of real objects. Nothing here is drawn: shapes are only used as masks. Usage: node ui-art.mjs <folder with the originals>
// dial.jpg: Watch, c. 1790 (The Met, object 193401). stick.jpg: Pricket Candlestick, early 1500s (Cleveland 1974.185).
// magdalen.jpg: Georges de La Tour, The Penitent Magdalen, c. 1640 (The Met 436839). florin.jpg: Florin d'or of John the Good (The Met 469076).
// curtain.jpg: Adriaen van der Spelt, Trompe-l'Oeil Still Life with a Flower Garland and a Curtain, 1658 (Art Institute of Chicago 66042).
// stom.jpg: Matthias Stom, An Old Woman and a Boy by Candlelight (Birmingham Museums, from Wikimedia Commons).
// gate.jpg: Charles B. Atwood, elevator grille from the Fisher Building, 1895/96 (Art Institute of Chicago 47723).
// padlock.jpg: Vinaigrette in the Form of a Padlock, 1818/19 (Art Institute of Chicago 234144). velvet.jpg: Velvet, c. 1600 (Art Institute of Chicago 1992).
// linen.jpg: Cloth with a Border of Vegetal Pattern, 1800s (Cleveland 114056).
// back-0.jpg to back-5.jpg: William Morris, Kennet (Cleveland 117131); silks of 1575/1600 and the 1500s (Art Institute of Chicago 1908, 1890);
// William Morris, Snakeshead (Art Institute of Chicago 39170) and Strawberry Thief (Cleveland 117129); a lacquered bookbinding, 1700s (Art Institute of Chicago 13145).
import sharp from 'sharp';
const src = process.argv[2], out = new URL('../web/public/ui/', import.meta.url).pathname.slice(1).replace(/%20/g, ' ');
const load = async (s) => { const { data, info } = await s.removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true }); return { d: data, w: info.width, h: info.height }; };
const save = (d, w, h, name, resize) => { const s = sharp(d, { raw: { width: w, height: h, channels: 4 } }); return s.png().toBuffer().then((b) => sharp(b).resize(resize).webp({ quality: 88, alphaQuality: 90 }).toFile(out + name + '.webp')); };

// ---- watch: take the hands off, so the game can turn them ----
{
  const N = 800, { d } = await load(sharp(`${src}/dial.jpg`).extract({ left: 1000, top: 1216, width: 1988, height: 1988 }).resize(N, N));
  const px = (x, y) => { const i = (Math.round(y) * N + Math.round(x)) * 3; return [d[i], d[i + 1], d[i + 2]]; };
  const put = (x, y, c) => { const i = (y * N + x) * 3; for (let k = 0; k < 3; k++) d[i + k] = c[k]; };
  const hub = [407, 388], lum = (c) => (c[0] + c[1] + c[2]) / 3;
  // The 2 sits under the hour hand's arrow, so borrow the 2 from the 12.
  const spare = [];
  for (let y = 112; y < 162; y++) for (let x = 402; x < 432; x++) spare.push([x, y, px(x, y)]);
  const erase = (x1, y1, half, from = 0) => {
    const dx = x1 - hub[0], dy = y1 - hub[1], len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, todo = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const a = (x - hub[0]) * ux + (y - hub[1]) * uy, b = -(x - hub[0]) * uy + (y - hub[1]) * ux;
      const w = typeof half === 'function' ? half(a / len) : half;
      if (a < from || a > len + 6 || Math.abs(b) > w) continue;
      const side = (s) => { let best = null; for (let k = 3; k < 16; k++) { const c = px(x + (-uy) * (s * (w + k) - b), y + ux * (s * (w + k) - b)); if (!best || lum(c) > lum(best)) best = c; } return best; };
      const p = side(-1), q = side(1), t = (b + w) / (2 * w);
      todo.push([x, y, p.map((v, i) => v * (1 - t) + q[i] * t)]);
    }
    for (const [x, y, c] of todo) put(x, y, c);
  };
  erase(176, 194, (t) => (t > 0.86 ? 13 : 9), 30);
  // Wipe the hour hand and the 2 under it, blending the bare enamel on either side.
  const polar = (r, t) => px(hub[0] + r * Math.cos(t), hub[1] + r * Math.sin(t)), patch = [];
  for (let y = 180; y < 390; y++) for (let x = 415; x < 700; x++) {
    const r = Math.hypot(x - hub[0], y - hub[1]), t = Math.atan2(y - hub[1], x - hub[0]), half = Math.max(0.19, 15 / r), t0 = -0.565 - half, t1 = -0.565 + half;
    if (r < 37 || r > 284 || t < t0 || t > t1) continue;
    const k = (t - t0) / (t1 - t0), p = polar(r, t0 - 0.01), q = polar(r, t1 + 0.01);
    patch.push([x, y, p.map((v, i) => v * (1 - k) + q[i] * k)]);
  }
  for (const [x, y, c] of patch) put(x, y, c);
  const lums = spare.map((p) => lum(p[2])).sort((m, n) => m - n), ink = lums[Math.floor(lums.length * 0.01)], bare = lums[Math.floor(lums.length * 0.6)] - 8;
  const ang = Math.PI / 3, target = [hub[0] + 0, hub[1]];
  const enamel = (x, y) => px(x, y);
  for (let y = 215; y < 310; y++) for (let x = 580; x < 675; x++) {
    // Turn this point back by 60 degrees about the hub to see which part of the borrowed 2 lands here.
    const rx = x - target[0], ry = y - target[1], sx = hub[0] + rx * Math.cos(-ang) - ry * Math.sin(-ang) + 11, sy = hub[1] + rx * Math.sin(-ang) + ry * Math.cos(-ang);
    if (sx < 404 || sx > 431 || sy < 113 || sy > 161) continue;
    const s = spare.find((p) => p[0] === Math.round(sx) && p[1] === Math.round(sy));
    const dark = Math.max(0, Math.min(1, (bare - lum(s[2])) / (bare - ink) * 1.35));
    if (dark > 0.02) put(x, y, enamel(x, y).map((v, i) => v * (1 - dark) + [38, 40, 48][i] * dark));
  }
  const o = Buffer.alloc(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, r = Math.hypot(x - 400, y - 400), a = Math.max(0, Math.min(1, 397 - r));
    o[i * 4] = d[i * 3]; o[i * 4 + 1] = d[i * 3 + 1]; o[i * 4 + 2] = d[i * 3 + 2]; o[i * 4 + 3] = a * 255;
  }
  await save(o, N, N, 'watch', { width: 400 });
}

/** Keep only the gold parts, one solid run per line. Works for turned and struck metal on a grey backdrop. */
function cutGold({ d, w, h }, need, both) {
  const o = Buffer.alloc(w * h * 4), gold = (x, y) => { const i = (y * w + x) * 3; return d[i] - d[i + 2]; };
  const span = (n, f) => { let a = -1, b = -1, run = 0; for (let k = 0; k < n; k++) { run = f(k) > need ? run + 1 : 0; if (run === 5) { if (a < 0) a = k - 4; b = k; } else if (run > 5) b = k; } return [a, b]; };
  const rows = Array.from({ length: h }, (_, y) => span(w, (x) => gold(x, y))), cols = both ? Array.from({ length: w }, (_, x) => span(h, (y) => gold(x, y))) : null;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, [a, b] = rows[y];
    let v = a < 0 ? 0 : Math.max(0, Math.min(1, Math.min(x - a - 1, b - x - 1) / 3));
    if (cols) { const [c, e] = cols[x]; v = Math.min(v, c < 0 ? 0 : Math.max(0, Math.min(1, Math.min(y - c - 1, e - y - 1) / 3))); }
    o[i * 4] = d[i * 3]; o[i * 4 + 1] = d[i * 3 + 1]; o[i * 4 + 2] = d[i * 3 + 2]; o[i * 4 + 3] = v * 255;
  }
  return o;
}

// ---- candlestick, shortened by one ring so it reads at a small size, with a wax candle standing in the pan ----
{
  const s = await load(sharp(`${src}/stick.jpg`).extract({ left: 760, top: 950, width: 1000, height: 2300 }));
  const cut = await sharp(cutGold(s, 26), { raw: { width: s.w, height: s.h, channels: 4 } }).png().toBuffer();
  const top = await sharp(cut).extract({ left: 0, top: 0, width: 1000, height: 1130 }).png().toBuffer(), foot = await sharp(cut).extract({ left: 0, top: 1700, width: 1000, height: 600 }).png().toBuffer();
  // The wax is a candle Matthias Stom painted, cut to stand up straight. The candlestick's own iron spike is the wick.
  const W = 330, H = 700, body = await sharp(`${src}/stom.jpg`).extract({ left: 2938, top: 2500, width: 130, height: 330 }).resize(W, H, { fit: 'fill' }).modulate({ saturation: 0.42 }).linear([1.62, 1.55, 1.3], [40, 34, 22]).png().toBuffer();
  const lid = await sharp(body).extract({ left: 0, top: 0, width: W, height: 62 }).linear(1.18, 14).png().toBuffer(), mask = (d, h) => Buffer.from(`<svg width="${W}" height="${h}"><path d="${d}"/></svg>`);
  const oval = await sharp(lid).composite([{ input: mask(`M0 31a${W / 2} 31 0 0 1 ${W} 0a${W / 2} 31 0 0 1-${W} 0z`, 62), blend: 'dest-in' }]).png().toBuffer();
  const tube = await sharp(body).composite([{ input: mask(`M0 31a${W / 2} 31 0 0 1 ${W} 0V${H - 26}a${W / 2} 26 0 0 1-${W} 0z`, H), blend: 'dest-in' }]).png().toBuffer();
  const spike = await load(sharp(`${src}/stick.jpg`).extract({ left: 1170, top: 165, width: 70, height: 150 })), iron = Buffer.alloc(spike.w * spike.h * 4);
  for (let i = 0; i < spike.w * spike.h; i++) { const l = (spike.d[i * 3] + spike.d[i * 3 + 1] + spike.d[i * 3 + 2]) / 3; for (let k = 0; k < 3; k++) iron[i * 4 + k] = spike.d[i * 3 + k]; iron[i * 4 + 3] = 255 * Math.max(0, Math.min(1, (135 - l) / 45)); }
  const wick = await sharp(iron, { raw: { width: spike.w, height: spike.h, channels: 4 } }).resize(70, 100, { fit: 'fill' }).png().toBuffer();
  const wax = await sharp({ create: { width: 1000, height: 760, channels: 4, background: '#0000' } }).composite([{ input: tube, left: 335, top: 34 }, { input: oval, left: 335, top: 34 }, { input: wick, left: 465, top: 0 }]).png().toBuffer();
  const full = await sharp({ create: { width: 1000, height: 2430, channels: 4, background: '#0000' } }).composite([{ input: top, left: 0, top: 700 }, { input: foot, left: 0, top: 1830 }, { input: wax, left: 0, top: 0 }]).png().toBuffer();
  await sharp(full).trim({ threshold: 1 }).resize({ width: 120 }).webp({ quality: 90, alphaQuality: 92 }).toFile(out + 'candle.webp');
}

// ---- La Tour's flame: brightness becomes transparency ----
{
  const s = await load(sharp(`${src}/magdalen.jpg`).extract({ left: 2030, top: 1150, width: 80, height: 258 }).blur(1.1)), o = Buffer.alloc(s.w * s.h * 4);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    const i = y * s.w + x, c = [s.d[i * 3], s.d[i * 3 + 1], s.d[i * 3 + 2]], l = Math.max(...c);
    o[i * 4] = Math.min(255, c[0] * 1.25 + 20); o[i * 4 + 1] = Math.min(255, c[1] * 1.12 + 6); o[i * 4 + 2] = c[2] * 0.85;
    o[i * 4 + 3] = 255 * Math.max(0, Math.min(1, (l - 62) / 70)) * Math.min(1, y / 70);
  }
  await save(o, s.w, s.h, 'flame', { width: 80 });
}

// ---- florin ----
{
  const s = await load(sharp(`${src}/florin.jpg`));
  const b = await sharp(cutGold(s, 60, true), { raw: { width: s.w, height: s.h, channels: 4 } }).png().toBuffer();
  await sharp(b).trim({ threshold: 1 }).resize({ width: 160 }).webp({ quality: 88, alphaQuality: 90 }).toFile(out + 'florin.webp');
}

// ---- curtain ----
await sharp(`${src}/curtain.jpg`).extract({ left: 1160, top: 6, width: 480, height: 334 }).webp({ quality: 86 }).toFile(out + 'curtain.webp');

/** Photographs taken on a pale ground: whatever is connected to the ground, starting from the given points, becomes see-through. */
function offGround({ d, w, h }, seeds, isGround) {
  const out = new Uint8Array(w * h), todo = seeds.map(([x, y]) => y * w + x);
  while (todo.length) {
    const i = todo.pop();
    if (out[i] || !isGround(d[i * 3], d[i * 3 + 1], d[i * 3 + 2])) continue;
    out[i] = 1; const x = i % w, y = (i - x) / w;
    if (x) todo.push(i - 1); if (x < w - 1) todo.push(i + 1); if (y) todo.push(i - w); if (y < h - 1) todo.push(i + w);
  }
  const o = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) { o[i * 4] = d[i * 3]; o[i * 4 + 1] = d[i * 3 + 1]; o[i * 4 + 2] = d[i * 3 + 2]; o[i * 4 + 3] = out[i] ? 0 : 255; }
  return o;
}

// ---- padlock ----
{
  const s = await load(sharp(`${src}/padlock.jpg`).resize(1000)), o = offGround(s, [[4, 4], [990, 4], [4, 1060], [990, 1060], [500, 270]], (r, g, b) => r - b < 8 && (r + g + b) / 3 > 128);
  const png = await sharp(o, { raw: { width: s.w, height: s.h, channels: 4 } }).png().toBuffer(), soft = await sharp(png).extractChannel(3).blur(1.4).linear(2, -160).raw().toBuffer();
  for (let i = 0; i < s.w * s.h; i++) o[i * 4 + 3] = Math.min(o[i * 4 + 3], soft[i]);
  // Its shadow is as warm as the metal, so the body is cut along its edge.
  const edge = Buffer.from(`<svg width="${s.w}" height="${s.h}"><path d="M0 0H${s.w}V380H752L775 405 793 445 799 480 800 530 805 600 805 650 799 678 803 738 787 710 771 733 753 768 718 812 678 847 638 875 598 897 550 911 505 916 450 911 400 897 350 869 302 823 272 778 254 733 242 700 226 695 213 678 206 640 203 560 206 500 219 475 230 468 234 450 247 415 263 380H0z"/></svg>`);
  const cut = await sharp(o, { raw: { width: s.w, height: s.h, channels: 4 } }).composite([{ input: edge, blend: 'dest-in' }]).png().toBuffer();
  await sharp(cut).trim({ threshold: 1 }).resize({ height: 300 }).webp({ quality: 88, alphaQuality: 92 }).toFile(out + 'padlock.webp');
}

// ---- gate: two bays of the grille, which repeat, gilded so it can be seen on a dark wall ----
{
  const bay = { left: 248, width: 237 }, top = await sharp(`${src}/gate.jpg`).extract({ ...bay, top: 54, height: 330 }).png().toBuffer(), foot = await sharp(`${src}/gate.jpg`).extract({ ...bay, top: 860, height: 178 }).png().toBuffer();
  const s = await load(sharp(await sharp({ create: { width: 237, height: 508, channels: 3, background: '#fff' } }).composite([{ input: top, left: 0, top: 0 }, { input: foot, left: 0, top: 330 }]).png().toBuffer()));
  const o = Buffer.alloc(s.w * s.h * 4), dark = [58, 34, 14], light = [246, 205, 128];
  for (let i = 0; i < s.w * s.h; i++) {
    const l = s.d[i * 3], t = Math.max(0, Math.min(1, (l - 30) / 85));
    for (let k = 0; k < 3; k++) o[i * 4 + k] = dark[k] + (light[k] - dark[k]) * t;
    o[i * 4 + 3] = 255 * Math.max(0, Math.min(1, (190 - l) / 60));
  }
  await save(o, s.w, s.h, 'gate', { height: 340 });
}

// ---- the watch's own hands, turned to point straight up, and the disc they turn on ----
await sharp(await sharp(await sharp(`${src}/dial.jpg`).extract({ left: 1919, top: 2088, width: 184, height: 184 }).png().toBuffer()).composite([{ input: Buffer.from('<svg width="184" height="184"><circle cx="92" cy="92" r="90"/></svg>'), blend: 'dest-in' }]).png().toBuffer()).resize(92).webp({ quality: 90 }).toFile(out + 'hand-hub.webp');
for (const [name, tip, body] of [['hand-minute', [1454, 1721], 0], ['hand-hour', [2477, 1863], 12]]) {
  const s = await load(sharp(`${src}/dial.jpg`)), hub = [2011.4, 2180.2], len = Math.hypot(tip[0] - hub[0], tip[1] - hub[1]), ux = (tip[0] - hub[0]) / len, uy = (tip[1] - hub[1]) / len;
  const half = 100, w = half * 2, h = Math.round(len + 10 + half), o = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const along = len + 10 - y, side = x - half, px = hub[0] + ux * along - uy * side, py = hub[1] + uy * along + ux * side, j = (Math.round(py) * s.w + Math.round(px)) * 3, c = [s.d[j], s.d[j + 1], s.d[j + 2]];
    const copper = (c[0] - c[2] - 10) / 22, ink = name === 'hand-minute' && along > len * 0.86 && Math.abs(side) < 48 ? (120 - (c[0] + c[1] + c[2]) / 3) / 40 : 0, i = (y * w + x) * 4;
    const shaft = along > 0 && along < len * 0.84 && Math.abs(side) < body * 0.55 ? 1 : 0, near = along > 20 && Math.abs(side) < (along > len * 0.81 ? 70 : 34) ? Math.max(copper, ink, shaft) : 0;
    for (let k = 0; k < 3; k++) o[i + k] = c[k];
    o[i + 3] = 255 * Math.max(0, Math.min(1, near));
  }
  await save(o, w, h, name, { height: Math.round(h / 3), width: Math.round(w / 1.5), fit: 'fill' });
}

// ---- the watch as it was photographed, for the app icon ----
{
  const pic = await sharp(`${src}/dial.jpg`).extract({ left: 1000, top: 1216, width: 1988, height: 1988 }).resize(512, 512).png().toBuffer();
  await sharp(pic).composite([{ input: Buffer.from('<svg width="512" height="512"><circle cx="256" cy="256" r="254"/></svg>'), blend: 'dest-in' }]).png().toFile(out + '../icon.png');
}

// ---- polished brass from the shaft of the candlestick, laid on its side: a strip for buttons and a piece for round things ----
for (const [name, box, size, brightness, saturation, hue = 0] of [['brass', { left: 1142, top: 2130, width: 200, height: 150 }, [480, 96], 1.2, 1.05], ['brass-coin', { left: 1150, top: 2480, width: 170, height: 170 }, [128, 128], 1.34, 1.35, 7]]) {
  const cut = await sharp(`${src}/stick.jpg`).extract(box).png().toBuffer(), laid = await sharp(cut).rotate(270).png().toBuffer();
  await sharp(laid).resize(...size, { fit: 'fill' }).modulate({ brightness, saturation, hue }).webp({ quality: 88 }).toFile(`${out}${name}.webp`);
}

// ---- cloth and leather: card backs, the lining of the stake tray, and bare canvas ----
for (const [name, box, size] of [
  ['back-0', { left: 420, top: 300, width: 1380, height: 1840 }], ['back-1', { left: 60, top: 60, width: 720, height: 960 }], ['back-2', { left: 210, top: 24, width: 351, height: 468 }],
  ['back-3', { left: 400, top: 90, width: 780, height: 1040 }], ['back-4', { left: 950, top: 500, width: 1500, height: 2000 }], ['back-5', { left: 52, top: 16, width: 336, height: 512 }],
  ['velvet', { left: 120, top: 700, width: 600, height: 450 }, [400, 300]], ['linen', { left: 1400, top: 800, width: 450, height: 600 }],
]) {
  await sharp(`${src}/${name}.jpg`).extract(box).resize(...(size ?? [330, 440]), { fit: 'fill' }).modulate(name === 'velvet' ? { brightness: 1.25, saturation: 1.35 } : {}).webp({ quality: 84 }).toFile(`${out}${name}.webp`);
}
