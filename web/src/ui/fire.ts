import { h } from './dom';

// How a destroyed painting goes: it catches fire at the bottom, burns away unevenly, and the ash blows over to the pile.
// The sparks are the painted ones from the Embers look, and everything else is the picture itself: scorched, glowing, then gone.

const FW = 128, FH = 172;
let grain: Float32Array | null = null;
/** How unevenly old canvas burns: smooth noise in four sizes, from 0 to 1. Made once, and every card uses a different corner of it. */
function canvasGrain(): Float32Array {
  if (grain) return grain;
  const f = new Float32Array(FW * FH);
  for (let o = 0, step = 32, much = 0.5; o < 4; o++, step /= 2, much /= 2) {
    const gw = FW / step + 2, dots = Float32Array.from({ length: gw * (Math.ceil(FH / step) + 2) }, () => Math.random());
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
      const gx = Math.floor(x / step), gy = Math.floor(y / step), a = x / step - gx, b = y / step - gy, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), i = gy * gw + gx;
      f[y * FW + x] += much * ((dots[i] * (1 - u) + dots[i + 1] * u) * (1 - v) + (dots[i + gw] * (1 - u) + dots[i + gw + 1] * u) * v);
    }
  }
  return (grain = f.map((v) => Math.max(0, Math.min(1, (v / 0.9375 - 0.5) * 1.7 + 0.5))));
}

const load = (src: string) => { const i = new Image(); i.src = src; return i; };
let sparks: HTMLImageElement;
/** Fetch what a fire needs before the first card is lost. */
export function layFire(): void { sparks ??= load('./ui/live/fire-sparks.webp'); canvasGrain(); }

interface Ash { u: number; v: number; at: number; dx: number; up: number; spin: number; size: number }
/** Every scrap of ash is this many pixels across on its sheet, one next to the other. */
const SCRAP = 26, SCRAPS = 40;
interface Fire { t0: number; ms: number; rect: DOMRect; w: number; h: number; paint: Uint8ClampedArray; when: Float32Array; left: HTMLCanvasElement; c: CanvasRenderingContext2D; px: ImageData; scraps: HTMLCanvasElement; ash: Ash[]; pile: [number, number]; seed: number; done: () => void }
const fires = new Set<Fire>();

/** The card as it hung, frame and all, on a small canvas. A border that moves needs room around the card. */
function portrait(face: HTMLElement | null, full: number, high: number, k: number, room: number): HTMLCanvasElement {
  const cv = h('canvas'), p = cv.getContext('2d', { willReadFrequently: true })!, art = face?.querySelector('img') ?? null, w = full - 2 * room, tall = high - 2 * room, style = face && getComputedStyle(face);
  // Inside a border you've chosen hangs the whole painting, as far in as the stylesheet says.
  const band = face?.matches('.rimmed:not(.paper)') ? (w * (parseFloat(style!.getPropertyValue('--band')) || 0)) / 100 : 0, edge = band || (room ? 0 : Math.max(1, w * 0.032));
  cv.width = full; cv.height = high; p.translate(room, room); p.save();
  /** A border that moves is caught as it is now. */
  const skin = (which: string) => { const s = face?.querySelector<HTMLCanvasElement>(which); if (face && s?.width) { const r = s.offsetWidth / s.width, f = w / face.offsetWidth; p.drawImage(s, s.offsetLeft * f, s.offsetTop * f, s.width * r * f, s.height * r * f); } };
  const [a, b, c, d] = style ? [style.borderTopColor, style.borderRightColor, style.borderBottomColor, style.borderLeftColor] : ['#efcf8f', '#b98836', '#9c6d25', '#dcb263'];
  if (room) { p.beginPath(); p.roundRect(0, 0, w, tall, w * 0.11); p.clip(); }
  if (room) { p.fillStyle = '#0b0609'; p.fillRect(0, 0, w, tall); p.restore(); skin('.under canvas'); p.save(); p.beginPath(); p.roundRect(edge, edge, w - 2 * edge, tall - 2 * edge, Math.max(1, w * 0.11 - edge)); p.clip(); }
  else { p.fillStyle = d; p.fillRect(0, 0, w, tall); p.fillStyle = b; p.fillRect(w / 2, 0, w / 2, tall); p.fillStyle = a; p.fillRect(0, 0, w, edge); p.fillStyle = c; p.fillRect(0, tall - edge, w, edge); }
  if (art?.naturalWidth) {
    const iw = w - 2 * edge, it = tall - 2 * edge, s = Math.max(iw / art.naturalWidth, it / art.naturalHeight), sw = band ? art.naturalWidth : iw / s, sh = band ? art.naturalHeight : it / s;
    p.drawImage(art, (art.naturalWidth - sw) / 2, (art.naturalHeight - sh) / 2, sw, sh, edge, edge, iw, it);
  } else { p.fillStyle = '#263a78'; p.fillRect(edge, edge, w - 2 * edge, tall - 2 * edge); }
  p.restore();
  skin('.live:not(.under) canvas');
  // Its Power burns with it.
  const power = face?.querySelector<HTMLElement>('.power');
  if (face && power?.offsetWidth) {
    const o = face.getBoundingClientRect(), r = power.getBoundingClientRect(), s = getComputedStyle(power), x = (r.left - o.left) * k, y = (r.top - o.top) * k;
    p.fillStyle = s.backgroundColor; p.fillRect(x, y, r.width * k, r.height * k);
    p.fillStyle = s.color; p.font = `${parseFloat(s.fontSize) * k}px ${s.fontFamily}`; p.textAlign = 'center'; p.textBaseline = 'middle';
    p.fillText(power.textContent ?? '', x + (r.width * k) / 2, y + (r.height * k) / 2);
  }
  return cv;
}

let sheet: HTMLCanvasElement | null = null;
/** Burn a card where it hung. It's over when the last of the ash has reached the pile. */
export function burn(root: HTMLElement, hung: DOMRect, face: HTMLElement | null, pile: DOMRect, ms: number): Promise<void> {
  if (!hung.width) return Promise.resolve();
  layFire();
  const more = face?.classList.contains('alive') ? hung.width * (face.classList.contains('deep') ? 0.18 : 0.13) : 0, rect = new DOMRect(hung.x - more, hung.y - more, hung.width + 2 * more, hung.height + 2 * more);
  const dpr = Math.min(2, devicePixelRatio), w = Math.round(Math.min(190, rect.width * dpr)), tall = Math.round((w * rect.height) / rect.width), pic = portrait(face, w, tall, w / rect.width, Math.round((more * w) / rect.width));
  const paint = pic.getContext('2d')!.getImageData(0, 0, w, tall).data, noise = canvasGrain(), when = new Float32Array(w * tall);
  // It catches somewhere along the bottom, and the edges of the canvas go faster than the middle.
  const from = 0.25 + Math.random() * 0.5, ox = Math.floor(Math.random() * FW), flip = Math.random() < 0.5, far = Math.hypot(Math.max(from, 1 - from) * 0.75, 1.1);
  for (let y = 0; y < tall; y++) for (let x = 0; x < w; x++) {
    const u = x / w, v = y / tall, n = noise[Math.floor(v * (FH - 1)) * FW + ((flip ? FW - 1 - Math.floor(u * (FW - 1)) : Math.floor(u * (FW - 1))) + ox) % FW], rim = Math.min(u, 1 - u, v, 1 - v);
    when[y * w + x] = 0.13 + 0.8 * (Math.hypot((u - from) * 0.75, (1 - v) * 1.1) / far) + (n - 0.5) * 0.42 - 0.1 * Math.exp(-rim * 9);
  }
  const left = h('canvas'); left.width = w; left.height = tall;
  const c = left.getContext('2d')!, scraps = h('canvas'), q = scraps.getContext('2d')!;
  scraps.width = SCRAP * SCRAPS; scraps.height = SCRAP;
  const ash = Array.from({ length: SCRAPS }, (): Ash => { const u = Math.random(), v = Math.random(); return { u, v, at: when[Math.floor(v * (tall - 1)) * w + Math.floor(u * (w - 1))], dx: (Math.random() - 0.5) * 70, up: 26 + Math.random() * 74, spin: (Math.random() - 0.5) * 7, size: 0.03 + Math.random() * 0.075 }; });
  // The ash is torn from the same picture, burnt nearly black.
  ash.forEach((b, i) => {
    q.save(); q.translate(SCRAP * (i + 0.5), SCRAP / 2); q.beginPath();
    for (let k = 0, n = 6 + i % 3; k < n; k++) { const r = SCRAP * (0.2 + Math.random() * 0.28), at = ((k + Math.random() * 0.6) / n) * 2 * Math.PI; q.lineTo(Math.cos(at) * r, Math.sin(at) * r * (0.5 + 0.5 * Math.abs(Math.cos(i)))); }
    q.closePath(); q.clip();
    q.drawImage(pic, Math.min(w - SCRAP, b.u * w), Math.min(tall - SCRAP, b.v * tall), SCRAP, SCRAP, -SCRAP / 2, -SCRAP / 2, SCRAP, SCRAP);
    q.fillStyle = `rgba(16,10,8,${0.62 + Math.random() * 0.3})`; q.fillRect(-SCRAP, -SCRAP, 2 * SCRAP, 2 * SCRAP); q.restore();
  });
  return new Promise((done) => {
    fires.add({ t0: performance.now(), ms, rect, w, h: tall, paint, when, left, c, px: c.createImageData(w, tall), scraps, ash, pile: [pile.left + pile.width / 2, pile.top + pile.height / 2], seed: Math.random() * 99, done });
    if (sheet?.isConnected) return;
    sheet = h('canvas.flakes'); sheet.width = innerWidth * dpr; sheet.height = innerHeight * dpr;
    root.append(sheet);
    requestAnimationFrame(blaze);
  });
}

/** One sheet over the table, however many cards are burning. */
function blaze(now: number): void {
  const cv = sheet!, c = cv.getContext('2d')!, dpr = Math.min(2, devicePixelRatio);
  if (!cv.isConnected) { for (const f of fires) f.done(); fires.clear(); sheet = null; return; }
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, innerWidth, innerHeight);
  for (const f of fires) { const t = (now - f.t0) / f.ms; if (t >= 1) { fires.delete(f); f.done(); } else one(c, f, Math.max(0, t), now, dpr); }
  if (fires.size) requestAnimationFrame(blaze); else { cv.remove(); sheet = null; }
}

const SCORCH = 0.2, GLOW = 0.028, CHAR = 0.075;
/** One card, some way through. The fire takes the first three quarters of the time, and the last of the ash the rest. */
function one(c: CanvasRenderingContext2D, f: Fire, t: number, now: number, dpr: number): void {
  const { w, h: tall, rect, when, paint, px } = f, d = px.data, front = Math.min(1, t / 0.76) * 1.34 - 0.06, W = rect.width, H = rect.height, beat = 0.85 + 0.15 * Math.sin(now / 47 + f.seed) * Math.sin(now / 83);
  let sum = 0, sx = 0, sy = 0;
  for (let y = 0, i = 0; y < tall; y++) for (let x = 0; x < w; x++, i++) {
    const gone = front - when[i], o = i * 4, solid = paint[o + 3];
    if (gone > CHAR || !solid) { d[o + 3] = 0; continue; }
    let r = paint[o], g = paint[o + 1], b = paint[o + 2], a = solid;
    if (gone > GLOW) { // charred, still hanging on
      const k = (gone - GLOW) / (CHAR - GLOW); r = 34 - 20 * k; g = 15 - 5 * k; b = 10; a = solid * (1 - k * k);
    } else if (gone > 0) { // the burning edge
      const k = gone / GLOW; r = 255; g = (226 - 150 * k) * beat; b = (120 - 105 * k) * beat; sum++; sx += x; sy += y;
    } else if (gone > -SCORCH) { // the heat gets there first: lit up, then brown, then black
      const k = 1 + gone / SCORCH, brown = Math.min(1, k * k * 1.25), l = (r * 0.3 + g * 0.59 + b * 0.11) * (1 - 0.72 * k), warm = 46 * k * (1 - k) * 4 * beat;
      r = r * (1 - brown) + (l * 0.95 + 12) * brown + warm; g = g * (1 - brown) + l * 0.56 * brown + warm * 0.5; b = b * (1 - brown) + l * 0.28 * brown + warm * 0.1;
      if (gone > -0.012) { r += 120; g += 34; }
    }
    d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = a;
  }
  f.c.putImageData(px, 0, 0);
  const heat = Math.min(1, sum / (w * 3));
  // The light it throws on the table.
  if (sum) {
    const x = rect.left + (sx / sum / w) * W, y = rect.top + (sy / sum / tall) * H, R = W * 1.15, light = c.createRadialGradient(x, y, 0, x, y, R);
    light.addColorStop(0, `rgba(255,150,50,${0.5 * heat * beat})`); light.addColorStop(0.4, `rgba(255,100,20,${0.2 * heat * beat})`); light.addColorStop(1, 'rgba(255,80,0,0)');
    c.globalCompositeOperation = 'lighter'; c.fillStyle = light; c.fillRect(x - R, y - R, 2 * R, 2 * R); c.globalCompositeOperation = 'source-over';
  }
  c.imageSmoothingEnabled = true;
  c.drawImage(f.left, rect.left, rect.top, W, H);
  c.globalCompositeOperation = 'lighter';
  // Sparks go up from it.
  if (sum && sparks.complete && sparks.naturalWidth) {
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const y = rect.top + (sy / sum / tall) * H, sh = sparks.naturalHeight, sw = sparks.naturalWidth;
    for (const [k, speed, a] of [[1.15, 0.34, 0.95], [0.8, 0.55, 0.7]]) {
      const pw = W * 1.1, ph = W * 0.95 * k, take = (pw / W) * sw * 0.55, th = (ph / pw) * take, off = ((now / 1000) * speed * sh + f.seed * 60) % (sh - th);
      for (let j = 0; j < 4; j++) { // thinner the higher they get
        c.globalAlpha = a * heat * (0.25 + 0.25 * j);
        c.drawImage(sparks, (f.seed * 31 * k) % (sw - take), off + (th * j) / 4, take, th / 4, rect.left - W * 0.05, y - ph + (ph * j) / 4, pw, ph / 4);
      }
    }
  }
  // Ash: it lifts off as the fire goes by, and is drawn over to the pile.
  c.globalCompositeOperation = 'source-over';
  f.ash.forEach((b, i) => {
    const born = ((b.at + 0.06) / 1.34) * 0.76, s = (t - born) / (1 - born);
    if (s <= 0 || s >= 1) return;
    const pull = Math.max(0, (t - 0.62) / 0.38) ** 2, x0 = rect.left + b.u * W + b.dx * s, y0 = rect.top + b.v * H - b.up * Math.sqrt(s) + Math.sin(s * 6 + b.spin) * 6, x = x0 + (f.pile[0] - x0) * pull, y = y0 + (f.pile[1] - y0) * pull, size = b.size * W * (1 - 0.45 * s);
    c.setTransform(dpr, 0, 0, dpr, x * dpr, y * dpr); c.rotate(b.spin * s); c.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(b.spin * s * 1.6)));
    c.globalAlpha = Math.min(1, s * 12) * (s > 0.86 ? (1 - s) / 0.14 : 1);
    c.drawImage(f.scraps, i * SCRAP, 0, SCRAP, SCRAP, -size, -size, 2 * size, 2 * size);
  });
  c.globalAlpha = 1; c.setTransform(dpr, 0, 0, dpr, 0, 0);
}
