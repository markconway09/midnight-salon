// Three sheets the animations of cards are drawn with. They hold no pictures: one is smooth noise, and one says when something gets where, in three colours:
// ice ferns in red, cracks in green and lightning in blue, with dark first. The third is the ferns as they stay on a frozen card.
// Usage: node acts.mjs   Writes noise.webp, maps.webp and ferns.webp in web/public/ui/acts/.
import fs from 'node:fs/promises';
import sharp from 'sharp';
const out = decodeURIComponent(new URL('../web/public/ui/acts/', import.meta.url).pathname.slice(1));
await fs.mkdir(out, { recursive: true });
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, smooth = (k) => k * k * (3 - 2 * k), step = (a, b, x) => smooth(clamp((x - a) / (b - a)));
/** The same numbers every time, as in src/ui/acts/stage.ts. */
const dice = (...n) => { let h = 2166136261; for (const x of n) { h ^= Math.round(x * 1000) + 77; h = Math.imul(h, 16777619); h ^= h >>> 13; } h = Math.imul(h ^ (h >>> 16), 2246822507); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

// ---- noise: in four sizes in red, finer in green, and grain in blue. It has no seams ----
const N = 256, noise = Buffer.alloc(N * N * 3), f = [new Float32Array(N * N), new Float32Array(N * N)];
[[4, 4], [16, 4]].forEach(([first, many], k) => {
  for (let o = 0, g = first, much = 0.5; o < many; o++, g *= 2, much /= 2) {
    const dots = Float32Array.from({ length: g * g }, (_, i) => dice(k, o, i % g, Math.floor(i / g)));
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const gx = (x / N) * g, gy = (y / N) * g, x0 = Math.floor(gx), y0 = Math.floor(gy), u = smooth(gx - x0), v = smooth(gy - y0), at = (a, b) => dots[((y0 + b) % g) * g + ((x0 + a) % g)];
      f[k][y * N + x] += much * mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), v);
    }
  }
});
const wide = (v) => clamp((v / 0.9375 - 0.5) * 1.9 + 0.5) * 255;
for (let i = 0; i < N * N; i++) { noise[i * 3] = wide(f[0][i]); noise[i * 3 + 1] = wide(f[1][i]); noise[i * 3 + 2] = dice(i, 5) * 255; }
await sharp(noise, { raw: { width: N, height: N, channels: 3 } }).webp({ lossless: true }).toFile(out + 'noise.webp');

// ---- when something gets where ----
const M = 768, TAU = Math.PI * 2; let r = 1; const rnd = () => dice(r++, 3);
/** Lines with round ends. Where two cross, the earlier one stays. */
const sheet = (draw) => {
  const px = new Float32Array(M * M).fill(255);
  draw((x0, y0, x1, y1, when, w) => {
    const v = Math.round(clamp(when) * 250), h = w / 2, dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy || 1;
    for (let y = Math.max(0, Math.floor(Math.min(y0, y1) - h - 1)); y <= Math.min(M - 1, Math.ceil(Math.max(y0, y1) + h + 1)); y++) for (let x = Math.max(0, Math.floor(Math.min(x0, x1) - h - 1)); x <= Math.min(M - 1, Math.ceil(Math.max(x0, x1) + h + 1)); x++) {
      const u = clamp(((x + 0.5 - x0) * dx + (y + 0.5 - y0) * dy) / l), far = Math.hypot(x + 0.5 - x0 - dx * u, y + 0.5 - y0 - dy * u), much = clamp(h + 0.5 - far) * Math.min(1, w); if (much > 0) { const i = y * M + x; px[i] = Math.min(px[i], mix(px[i], v, much)); }
    }
  });
  return px;
};
const ice = sheet((line) => {
  const fern = (x, y, a, long, t0, w, deep) => { const steps = Math.max(3, Math.round(long / 13)), bend = (rnd() - 0.5) * 0.5; for (let i = 0; i < steps; i++) { const k = i / steps, s = long / steps, x1 = x + Math.cos(a) * s, y1 = y + Math.sin(a) * s, t = t0 + (k * long) / 330; line(x, y, x1, y1, t, Math.max(0.7, w * (1 - k * 0.75))); x = x1; y = y1; a += bend / steps; if (deep && i) for (const side of [-1, 1]) fern(x, y, a + side * (0.95 + rnd() * 0.2), long * (0.42 - 0.3 * k) * (0.7 + rnd() * 0.5), t + 0.02, w * 0.62, deep - 1); } };
  for (let i = 0; i < 26; i++) { const e = i % 4, k = ((Math.floor(i / 4) + rnd()) / 6.5) * M, [x, y, a] = [[k, 0, TAU / 4], [M, k, TAU / 2], [k, M, -TAU / 4], [0, k, 0]][e]; fern(x, y, a + (rnd() - 0.5) * 1.1, 90 + rnd() * 190, rnd() * 0.22, 3, 2); }
});
const crack = sheet((line) => { const go = (x, y, a, long, t, w, deep) => { while (long > 0 && x > -9 && y > -9 && x < M + 9 && y < M + 9) { const s = 10 + rnd() * 22, x1 = x + Math.cos(a) * s, y1 = y + Math.sin(a) * s; line(x, y, x1, y1, t, w); x = x1; y = y1; long -= s; t += s / 900; a += (rnd() - 0.5) * 0.95; w = Math.max(0.9, w * 0.975); if (deep && rnd() < 0.2) go(x, y, a + (rnd() < 0.5 ? -1 : 1) * (0.6 + rnd() * 0.7), long * 0.6, t, w * 0.7, deep - 1); } }; for (let i = 0; i < 6; i++) go(M * 0.5 + (rnd() - 0.5) * 60, M * 0.45 + (rnd() - 0.5) * 60, ((i + rnd() * 0.6) / 6) * TAU, 560, 0.05, 4.2, 2); });
const bolt = sheet((line) => { const go = (x, y, a, long, t, w, deep) => { const home = a; while (long > 0) { const s = 7 + rnd() * 15, x1 = x + Math.cos(a) * s, y1 = y + Math.sin(a) * s; line(x, y, x1, y1, t, w); x = x1; y = y1; long -= s; t += s / 1500; a = home + (rnd() - 0.5) * 1.7; w = Math.max(1, w * 0.985); if (deep && rnd() < 0.3) go(x, y, home + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.6), long * 0.62, t, w * 0.66, deep - 1); } }; for (let i = 0; i < 4; i++) go(M / 2, M, -TAU / 4 + (i - 1.5) * 0.42, 800, 0, 6, 3); });
const maps = Buffer.alloc(M * M * 3); for (let i = 0; i < M * M; i++) { maps[i * 3] = ice[i]; maps[i * 3 + 1] = crack[i]; maps[i * 3 + 2] = bolt[i]; }
await sharp(maps, { raw: { width: M, height: M, channels: 3 } }).webp({ lossless: true }).toFile(out + 'maps.webp');

// ---- the ferns that stay on a frozen card, as thick as the animation leaves them ----
const W = 360, H = 480, ferns = Buffer.alloc(W * H * 4), P = 0.84;
const at = (px, n, u, v) => { const x = clamp(u * n - 0.5, 0, n - 1), y = clamp(v * n - 0.5, 0, n - 1), x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(n - 1, x0 + 1), y1 = Math.min(n - 1, y0 + 1); return mix(mix(px(x0, y0), px(x1, y0), x - x0), mix(px(x0, y1), px(x1, y1), x - x0), y - y0) / 255; }, icy = (x, y) => ice[y * M + x], soft = (c) => (x, y) => noise[(y * N + x) * 3 + c];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const u = (x + 0.5) / W, v = (y + 0.5) / H, m = (at(icy, M, u - 0.0006, v) + at(icy, M, u + 0.0006, v)) / 2, e = Math.min(u, 1 - u, (v * 4) / 3, ((1 - v) * 4) / 3), n = at(soft(0), N, (u * 1.3 + 0.07) % 1, (v * 1.3 + 0.12) % 1), fine = at(soft(1), N, (u * 4 + 0.07) % 1, (v * 4 + 0.12) % 1);
  const fern = (1 - step(-0.015, 0.02, m - P * 0.98)) * 0.74, film = (1 - step(-0.1, 0.1, e - P * 0.34 + (n - 0.5) * 0.3)) * (0.16 + 0.26 * fine), a = fern + film * (1 - fern), i = (y * W + x) * 4;
  [[0.95, 0.8], [0.985, 0.91], [1, 1]].forEach(([x1, x2], c) => { ferns[i + c] = a ? ((x1 * fern + x2 * film * (1 - fern)) / a) * 255 : 255; }); ferns[i + 3] = a * 255;
}
await sharp(ferns, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 86, alphaQuality: 92 }).toFile(out + 'ferns.webp');
