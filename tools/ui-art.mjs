// Cuts the clock, candle, coin and curtain out of the original museum pictures. Usage: node ui-art.mjs <folder with the originals>
// dial.jpg: Watch, c. 1790 (The Met, object 193401). stick.jpg: Pricket Candlestick, early 1500s (Cleveland 1974.185).
// magdalen.jpg: Georges de La Tour, The Penitent Magdalen, c. 1640 (The Met 436839). florin.jpg: Florin d'or of John the Good (The Met 469076).
// curtain.jpg: Adriaen van der Spelt, Trompe-l'Oeil Still Life with a Flower Garland and a Curtain, 1658 (Art Institute of Chicago 66042).
import sharp from 'sharp';
const src = process.argv[2], out = new URL('../web/public/ui/', import.meta.url).pathname.slice(1).replace(/%20/g, ' ');
const load = async (s) => { const { data, info } = await s.removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true }); return { d: data, w: info.width, h: info.height }; };
const save = (d, w, h, name, resize) => { const s = sharp(d, { raw: { width: w, height: h, channels: 4 } }); return s.png().toBuffer().then((b) => sharp(b).resize(resize).webp({ quality: 88, alphaQuality: 90 }).toFile(out + name + '.webp')); };

// ---- watch: take the hands off, so the game can draw moving ones ----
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
  const wax = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="760"><defs>
    <linearGradient id="a"><stop offset="0" stop-color="#8d7350"/><stop offset=".22" stop-color="#efe0bd"/><stop offset=".5" stop-color="#fff6dc"/><stop offset=".78" stop-color="#d9c194"/><stop offset="1" stop-color="#7d623f"/></linearGradient>
    <linearGradient id="b" x2="0" y2="1"><stop offset="0" stop-color="#ffb347" stop-opacity=".85"/><stop offset=".35" stop-color="#ffb347" stop-opacity="0"/><stop offset="1" stop-color="#3a2410" stop-opacity=".35"/></linearGradient></defs>
    <path id="w" d="M335 60C335 25 665 25 665 60V740H335Z" fill="url(#a)"/><path d="M335 60C335 25 665 25 665 60V740H335Z" fill="url(#b)"/>
    <path d="M345 70c10 120 0 190 26 215s44-20 40-90 4-90 20-120M560 80c14 50 8 240 40 262s52-40 48-130-4-110-2-140" fill="url(#a)" stroke="#a88a5c" stroke-width="7"/>
    <ellipse cx="500" cy="58" rx="164" ry="30" fill="#fff0c2"/><path d="M500 62V8" stroke="#2a1a10" stroke-width="22" stroke-linecap="round"/></svg>`);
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
