import { bend, between, dice, ease, high, type Pic, round, shadows, wide, within } from './scraps';
import { h } from './dom';
import { plain, type Sky, sky, skyReady, type View } from './live';
import { type Actor, bitByBit, type Brush, enter, forget, headStart, type Layer, layer, load, madeToSize, place } from './stage';

// Borders that also reach behind the card: rain that falls behind it, wings, a wave, a garland. One canvas lies under the painting and one lies round it.
// Nothing here ever covers the painting: whatever would, is painted on the canvas below. The pieces are cut from paintings by tools/borders.mjs.
// Small cards hang close together, so there everything lies closer to the card. Everything is measured on a card of 360 by 480.

const W = 360, H = 480, TAU = Math.PI * 2, CORNER = 40;
export const DEEP = ['bones', 'fuji', 'starry', 'rain-cloud', 'wings', 'garland', 'great-wave', 'foxfires', 'aurora'] as const;
export type Deep = (typeof DEEP)[number];
export const isDeep = (id?: string): id is Deep => (DEEP as readonly string[]).includes(id!);

/** How much there is to draw on beyond each side of the card: left, top, right and bottom. */
type Room = [number, number, number, number];
/** One moment of one card. `k` is how many pixels a unit has, `view` what the canvas shows, `w` and `h` how large it is, and `near` that everything has to lie close. `own` says that nothing here moves, so it's painted on the card's own canvas, once. */
interface Scene { c: Brush; t: number; k: number; near: boolean; room: Room; view: View; id: Deep; own: boolean; w: number; h: number }
/** `band` is how far the border reaches in. The painting hangs inside it. */
interface Border { band: number; moves?: boolean; /** Which half of it never moves. */ fixed?: 'back' | 'front' | 'both'; sky?: Sky; far: Room; near: Room; /** The most telling bit, for the little pictures in the Studio. */ close: View; pics: string[]; back?(s: Scene): void; front?(s: Scene): void }

// ---- pieces ---------------------------------------------------------------------------------------

const pictures = new Map<string, { img: HTMLImageElement; ready: boolean }>(), darker = new Map<string, HTMLCanvasElement>();
/** Whether a piece is there. If it isn't, it's on its way from now on. */
function ready(name: string): boolean {
  let p = pictures.get(name);
  if (!p) { const x = { img: load(`./ui/${name.includes('/') ? name : `deep/${name}`}.webp`, () => { x.ready = true; }), ready: false }; p = x; pictures.set(name, x); }
  return p.ready;
}
/** A piece. Nothing is drawn before all of a border's pieces are there. */
const piece = (name: string) => pictures.get(name)!.img;
/** A piece that's `much` as dark: 1 is only its shadow. */
function dark(name: string, much = 1): HTMLCanvasElement {
  const key = name + much, had = darker.get(key); if (had) return had;
  const im = piece(name), cv = h('canvas', { width: String(im.naturalWidth), height: String(im.naturalHeight) }), c = cv.getContext('2d')!;
  c.drawImage(im, 0, 0); c.globalCompositeOperation = 'source-atop'; c.globalAlpha = much; c.fillStyle = '#120b16'; c.fillRect(0, 0, cv.width, cv.height);
  darker.set(key, cv); return cv;
}

interface How { turn?: number; sx?: number; sy?: number; a?: number; pin?: [number, number]; h?: number }
/** Draw a piece `w` wide with the point `pin` of it at x and y. */
function put(c: Brush, im: Pic, x: number, y: number, w: number, { turn = 0, sx = 1, sy = 1, a = 1, pin = [0.5, 0.5], h: tall = (w * high(im)) / wide(im) }: How = {}): void {
  if (a <= 0.004) return;
  c.save(); c.translate(x, y); if (turn) c.rotate(turn); c.scale(sx, sy); c.globalAlpha *= a;
  c.drawImage(im, -pin[0] * w, -pin[1] * tall, w, tall); c.restore();
}

/** What has been painted for each size of card, the last one used at the end, and how many pixels all of it has. */
const plates = new Map<string, HTMLCanvasElement>(); let held = 0;
/** Something that looks the same all the time is painted once for every size of card. */
function still(s: Scene, name: string, draw: (c: CanvasRenderingContext2D) => void, how: GlobalCompositeOperation = 'source-over'): void {
  if (s.own) { draw(s.c as CanvasRenderingContext2D); return; }
  const key = [s.id, name, s.near, s.w, s.h, s.k, ...s.view].join(); let cv = plates.get(key);
  if (cv) plates.delete(key);
  else {
    cv = h('canvas', { width: String(s.w), height: String(s.h) }); madeToSize(cv); held += s.w * s.h;
    const c = cv.getContext('2d')!; c.imageSmoothingQuality = 'high'; c.setTransform(s.k, 0, 0, s.k, -s.view[0] * s.k, -s.view[1] * s.k); draw(c);
    for (const [old, x] of plates) { if (held < 24e6) break; plates.delete(old); held -= x.width * x.height; forget(x); }
  }
  plates.set(key, cv);
  s.c.save(); s.c.setTransform(1, 0, 0, 1, 0, 0); s.c.globalCompositeOperation = how; s.c.drawImage(cv, 0, 0); s.c.restore();
}
/** A small picture that's painted once and used in any size, such as a light or a drop. */
const dabs = new Map<string, HTMLCanvasElement>();
function dab(name: string, size: number, draw: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  let cv = dabs.get(name); if (!cv) { cv = h('canvas', { width: String(size), height: String(size) }); const c = cv.getContext('2d')!; c.translate(size / 2, size / 2); draw(c); dabs.set(name, cv); } return cv;
}

// ---- the card's edge ------------------------------------------------------------------------------

/** The outline of the card, `inset` inside its edge. */
function outline(c: CanvasRenderingContext2D, inset = 0): void { c.beginPath(); c.roundRect(inset, inset, W - 2 * inset, H - 2 * inset, Math.max(1, CORNER - inset)); }
/** A picture that fills the card, such as the sky of a print. */
function lay(c: CanvasRenderingContext2D, im: Pic, x = 0, y = 0, w = W, tall = H): void { c.save(); outline(c); c.clip(); c.drawImage(im, x, y, w, tall); c.restore(); }
/** The thin printed lines round a picture. */
function lines(c: CanvasRenderingContext2D, band: number, ink: string, pale: string): void { c.save(); c.lineWidth = 2.6; c.strokeStyle = pale; outline(c, band - 1.3); c.stroke(); c.lineWidth = 1.5; c.strokeStyle = ink; outline(c, band - 3.2); c.stroke(); c.restore(); }
const moulding = (c: CanvasRenderingContext2D, name: string) => c.drawImage(piece(name), 0, 0, W, H);
/** How long the way round the card is. */
const ROUND = 2 * (W - 2 * CORNER + H - 2 * CORNER) + TAU * CORNER;
/** Where you are after `s` on the way round, clockwise from the top left, and which way is out. */
function ring(s: number, inset = 0): { x: number; y: number; out: number } {
  const r = CORNER - inset, w = W - 2 * CORNER, tall = H - 2 * CORNER, q = (Math.PI * r) / 2, all = 2 * (w + tall) + 4 * q, R = W - CORNER, B = H - CORNER;
  const sides: [number, number, number, number, number][] = [[CORNER, inset, 1, 0, w], [R, CORNER, -Math.PI / 2, 0, q], [W - inset, CORNER, 0, 1, tall], [R, B, 0, 0, q], [R, H - inset, -1, 0, w], [CORNER, B, Math.PI / 2, 0, q], [inset, B, 0, -1, tall], [CORNER, CORNER, Math.PI, 0, q]];
  s = ((s % all) + all) % all;
  for (const [i, [x, y, dx, dy, long]] of sides.entries()) {
    if (s > long) { s -= long; continue; }
    if (i % 2) { const a = dx + s / r; return { x: x + r * Math.cos(a), y: y + r * Math.sin(a), out: a }; }
    return { x: x + dx * s, y: y + dy * s, out: Math.atan2(-dx, dy) };
  }
  return { x: CORNER, y: inset, out: -Math.PI / 2 };
}
/** How far a point is from the card's edge. Inside is below zero. */
const beyond = (x: number, y: number, r = CORNER) => { const qx = Math.abs(x - W / 2) - (W / 2 - r), qy = Math.abs(y - H / 2) - (H / 2 - r); return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; };
const veils = new Map<string, HTMLCanvasElement>();
/** Let what's been drawn run out like the ink of a print. `left` says how much of it stays at each point outside the card. */
function runOut({ c, near, room: [l, t, r, b] }: Scene, id: string, left: (x: number, y: number) => number): void {
  const key = id + near, w = W + l + r, tall = H + t + b; let cv = veils.get(key);
  if (!cv) {
    cv = h('canvas', { width: String(Math.ceil(w / 2)), height: String(Math.ceil(tall / 2)) });
    const x = cv.getContext('2d')!, d = x.createImageData(cv.width, cv.height);
    for (let j = 0; j < cv.height; j++) for (let i = 0; i < cv.width; i++) { const px = i * 2 + 1 - l, py = j * 2 + 1 - t; d.data[(j * cv.width + i) * 4 + 3] = 255 * (beyond(px, py) < 0 ? 1 : within(left(px, py))); }
    x.putImageData(d, 0, 0); veils.set(key, cv);
  }
  c.save(); c.globalCompositeOperation = 'destination-in'; c.drawImage(cv, -l, -t, cv.width * 2, cv.height * 2); c.restore();
}
/** A soft round light. */
function glow(c: Brush, x: number, y: number, r: number, rgb: string, a: number): void {
  const light = dab(rgb, 256, (d) => { const g = d.createRadialGradient(0, 0, 0, 0, 0, 128); g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(0.4, `rgba(${rgb},0.42)`); g.addColorStop(1, `rgba(${rgb},0)`); d.fillStyle = g; d.fillRect(-128, -128, 256, 256); });
  c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha *= a; c.drawImage(light, x - r, y - r, 2 * r, 2 * r); c.restore();
}

// ---- bones: the ones on Claesz's table, and Van Gogh's skull --------------------------------------

function bone(c: CanvasRenderingContext2D, k: number, name: string, all: [number, number, number, number, number, number?][]): void {
  c.save(); c.shadowColor = '#000c'; c.shadowBlur = 7 * k; c.shadowOffsetY = 3.5 * k;
  for (const [x, y, long, turn, thick, flip = 1] of all) put(c, piece(name), x, y, long, { turn, h: thick, sy: flip });
  c.restore();
}
const Q = Math.PI / 2;
const bones: Border = {
  band: 23, fixed: 'both', far: [34, 106, 34, 34], near: [26, 66, 26, 26], close: [116, -100, 128, 128], pics: ['bone-a', 'bone-b', 'skull', 'rim-ebony'],
  // Two thin ones are crossed behind the skull. Their lower ends go down behind the painting.
  back(s) { still(s, 'back', (c) => { c.save(); outline(c); c.fillStyle = '#0f0a0c'; c.fill(); c.restore(); const { k, near } = s, y = near ? -10 : -24, long = near ? 118 : 168, thick = near ? 17 : 24; bone(c, k, 'bone-b', [[180, y, long, 0.5, thick], [180, y, long, Math.PI - 0.5, thick, -1]]); }); },
  front: (s) => still(s, 'front', (c) => {
    const { k, near } = s, out = near ? 5 : 2;
    moulding(c, 'rim-ebony');
    bone(c, k, 'bone-b', [[92, 5, 196, 0.03, 25], [268, 5, 196, Math.PI - 0.03, 25, -1]]);
    bone(c, k, 'bone-a', [[out, 352, 236, Q + 0.01, 37], [W - out, 352, 236, Q - 0.01, 37, -1], [out, 134, 246, Q - 0.012, 37, -1], [W - out, 134, 246, Q + 0.012, 37], [262, H - out, 214, -0.015, 36], [98, H - out, 214, 0.015, 36, -1]]);
    c.save(); c.shadowColor = '#000c'; c.shadowBlur = 7 * k; c.shadowOffsetY = 3.5 * k;
    if (near) put(c, piece('skull'), 181, -20, 70, { turn: -0.06 }); else put(c, piece('skull'), 182, -40, 104, { turn: -0.06 });
    c.restore();
  }),
};

// ---- Hokusai's Fuji rises behind the card, with cedars and islands along the foot of it ------------

const fuji: Border = {
  band: 22, fixed: 'both', far: [72, 100, 72, 48], near: [28, 62, 28, 32], close: [98, -96, 164, 164], pics: ['fuji', 'fuji-sky', 'fuji-lake', 'cedars-a', 'cedars-b', 'cedars-c', 'isle-a', 'isle-b', 'isle-c'],
  back: (s) => still(s, 'back', (c) => {
    const { k, near, room: [l, t, r] } = s;
    lay(c, piece('fuji-lake')); lay(c, piece('fuji-sky'), 0, 0, W, 190);
    // The mountain is wider than the card, so its foot only shows on it.
    const across = near ? 420 : 480;
    c.save(); c.beginPath(); c.rect(-l, -t, W + l + r, t + 26); c.roundRect(0, 0, W, H, CORNER); c.clip(); c.drawImage(piece('fuji'), 178 - across * 0.537, near ? -54 : -88, across, across / 2); c.restore();
    c.save(); c.shadowColor = '#0008'; c.shadowBlur = 5 * k; c.shadowOffsetY = 2 * k;
    const all: [string, number, number, number, number?][] = near
      ? [['cedars-c', 8, 398, 58], ['cedars-b', 344, 380, 74, -1], ['cedars-a', 32, 478, 106, -1], ['cedars-c', 352, 456, 60, -1], ['cedars-a', 326, 480, 112], ['isle-b', 50, 500, 138, -1], ['isle-c', 326, 498, 112, -1], ['isle-a', 188, 505, 212]]
      : [['cedars-c', -2, 398, 62], ['cedars-b', 354, 372, 104, -1], ['cedars-a', 10, 482, 150, -1], ['cedars-c', 370, 462, 74, -1], ['cedars-a', 330, 486, 168], ['isle-b', 44, 514, 176, -1], ['isle-c', 336, 510, 142, -1], ['isle-a', 190, 521, 246]];
    for (const [n, x, y, w, sx = 1] of all) put(c, piece(n), x, y, w, { pin: [0.5, 1], sx });
    c.restore();
  }),
  front: (s) => still(s, 'front', (c) => lines(c, 22, '#1d3f63', '#efe3c4')),
};

// ---- starry sky: Van Gogh's wind, stars and moon ---------------------------------------------------

const STARS = Array.from({ length: 13 }, (_, i) => ({ s: ((i + 0.25 + 0.5 * dice(i, 1)) / 13) * ROUND, inset: between(-15, 17, dice(i, 2)), w: between(30, 62, dice(i, 3) ** 1.3), i }));
function star(c: Brush, i: number, x: number, y: number, w: number, turn: number, a: number): void { if (a <= 0.01) return; c.save(); c.translate(x, y); c.rotate(turn); c.globalAlpha = a; c.drawImage(piece('motes/stars'), (i % 5) * 128, 0, 128, 128, -w / 2, -w / 2, w, w); c.restore(); }
const starry: Border = {
  band: 25, moves: true, sky: 'starry', far: [110, 90, 110, 90], near: [34, 44, 34, 36], close: [262, -58, 136, 136], pics: ['motes/stars', 'moon'],
  back({ c, t, near }) {
    // Now and then a star falls behind the card, and comes out on the other side.
    const [k, f] = round(t + 2, 7), g = f / 0.2;
    if (g < 1.25) {
      const way = dice(k) < 0.5 ? -1 : 1, far = near ? 206 : 290, y0 = between(near ? 10 : -70, 150, dice(k, 1));
      c.save(); c.globalCompositeOperation = 'lighter';
      for (let j = 0; j < 26; j++) { const v = g - j * 0.01; if (v > 0 && v < 1) star(c, 1, W / 2 + way * between(-far, far, v), y0 + 150 * v, 40 * (1 - j / 28), 0, (j ? 0.45 : 1) * (1 - j / 26) * within(v * 6) * within((1 - v) * 6)); }
      c.restore();
    }
    for (const { s, inset, w, i } of STARS) {
      const p = ring(s, near ? Math.max(inset, -3) : inset); if (p.x > 265 && p.y < 95) continue;
      const lit = 0.5 + 0.5 * Math.sin(t * between(0.8, 1.7, dice(i, 4)) + dice(i, 5) * TAU);
      star(c, i, p.x, p.y, w * between(0.84, 1.14, lit) * (near ? 0.9 : 1), t * between(0.12, 0.36, dice(i, 6)) * (i % 2 ? 1 : -1), between(0.6, 1, lit));
    }
    const size = 3 * Math.sin(t * 0.8), turn = 0.04 * Math.sin(t * 0.5);
    if (near) put(c, piece('moon'), 342, 10, 92 + size, { turn }); else put(c, piece('moon'), 354, 2, 110 + size, { turn });
  },
};

// ---- rain cloud: Vermeer's cloud over Delft, and Hiroshige's rain ----------------------------------

/** One line of rain. */
function streak(c: Brush, i: number, x: number, y: number, tall: number, turn: number, a: number): void { if (a <= 0.01) return; c.save(); c.translate(x, y); c.rotate(turn); c.globalAlpha = a; const w = tall * 0.24; c.drawImage(piece('motes/rain'), (i % 5) * 52, 0, 52, 300, -w / 2, -tall / 2, w, tall); c.restore(); }
function bead(c: Brush, x: number, y: number, r: number, a: number): void {
  if (a <= 0.02) return;
  const drop = dab('drop', 64, (d) => { const g = d.createRadialGradient(-8.4, -12, 0, 0, 0, 27.6); g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#cfe0ee'); g.addColorStop(0.75, '#6f8aa3'); g.addColorStop(1, '#22303f00'); d.fillStyle = g; d.beginPath(); d.ellipse(0, 0, 24, 30, 0, 0, TAU); d.fill(); });
  put(c, drop, x, y, (r * 64) / 24, { a });
}
const rainCloud: Border = {
  band: 20, moves: true, far: [118, 142, 118, 100], near: [30, 66, 30, 36], close: [-46, -112, 206, 206], pics: ['cloud', 'motes/rain', 'rim-pewter'],
  back(s) {
    const { c, t, near, room: [l, , r, b] } = s, slant = 0.11 + 0.025 * Math.sin(t * 0.4), turn = Math.atan(slant), top = -34, end = H + b - 12;
    still(s, 'night', (d) => { outline(d); d.fillStyle = '#17202ce0'; d.fill(); });
    for (let i = 0; i < (near ? 72 : 96); i++) {
      const close = i % 3 === 0, tall = close ? 150 : between(80, 120, dice(i, 1)), [k, f] = round(t + dice(i) * 9, (end - top) / (close ? 980 : 680)), y = between(top, end, f), x = between(-l, W + r, dice(i, k, 2)) - slant * (y - 200);
      // Straight behind the painting nobody sees it.
      if (x > 34 && x < W - 34 && y - tall / 2 > 24 && y + tall / 2 < H - 24) continue;
      streak(c, i, x, y, tall, turn, (close ? 0.82 : 0.5) * within((y - top) / 70) * within((end - y) / 90));
    }
    runOut(s, 'rain', (x, y) => ease(within((b + H - 6 - y) / (near ? 28 : 74))) * within((x + l - 2) / (near ? 12 : 24)) * within((W + r - 2 - x) / (near ? 12 : 24)));
    if (near) put(c, piece('cloud'), 176 + 5 * Math.sin(t * 0.23), -20 + Math.sin(t * 0.5), 396, { sx: -1, h: 82, a: 0.96 });
    else put(c, piece('cloud'), 174 + 9 * Math.sin(t * 0.23), -54 + 2 * Math.sin(t * 0.5), 452, { sx: -1, h: 146, a: 0.96 });
  },
  front(s) {
    const { c, t, near } = s;
    still(s, 'rim', (d) => moulding(d, 'rim-pewter'));
    // Water runs down the frame, waits, and runs on.
    for (let i = 0; i < 12; i++) {
      const [k, f] = round(t + dice(i) * 20, between(3.4, 6.5, dice(i, 1))), g = f + 0.055 * Math.sin(f * TAU * 3), y = between(30, H - 24, within(g)), off = between(3.5, 15, dice(i, k, 2)), x = i % 2 ? off : W - off, a = within(f * 8) * within((1 - f) * 8);
      streak(c, i, x, y - 13, 34, 0, a * 0.9); bead(c, x, y, 2.7, a);
    }
    // Along the bottom it gathers and drips off.
    for (let i = 0; i < 6; i++) { const [k, f] = round(t + dice(i, 9) * 7, between(1.5, 2.6, dice(i, 8))), x = between(34, W - 34, (i + dice(i, k, 7)) / 6), hang = within(f / 0.66), fall = within((f - 0.66) / 0.34); bead(c, x, H + 1 + 3 * hang + (near ? 28 : 88) * fall * fall, 1.2 + 2 * hang, 1 - fall ** 3); }
    const cloud = piece('cloud'), breath = 1 + 0.012 * Math.sin(t * 0.9);
    if (near) { put(c, cloud, 184 + 6 * Math.sin(t * 0.31 + 2), -21 + 1.2 * Math.sin(t * 0.7), 372 * breath, { h: 74 }); put(c, cloud, 112 + 5 * Math.sin(t * 0.27 + 4), -8 + Math.sin(t * 0.6 + 1), 220, { h: 44, a: 0.92 }); put(c, cloud, 262 + 5 * Math.sin(t * 0.24 + 1), -9 + Math.sin(t * 0.55 + 3), 202, { sx: -1, h: 44, a: 0.92 }); }
    else { put(c, cloud, 184 + 11 * Math.sin(t * 0.31 + 2), -50 + 2.4 * Math.sin(t * 0.7), 420 * breath, { h: 126 }); put(c, cloud, 118 + 9 * Math.sin(t * 0.27 + 4), -20 + 2 * Math.sin(t * 0.6 + 1), 262, { h: 64, a: 0.92 }); put(c, cloud, 262 + 10 * Math.sin(t * 0.24 + 1), -22 + 2 * Math.sin(t * 0.55 + 3), 250, { sx: -1, h: 66, a: 0.92 }); }
  },
};

// ---- halo and wings: the wing of Asselijn's swan ---------------------------------------------------

const wings: Border = {
  band: 8.6, moves: true, far: [150, 134, 150, 24], near: [34, 66, 34, 20], close: [214, -96, 292, 292], pics: ['wing', 'halo', 'rim-pearl'],
  back({ c, t, near }) {
    const beat = Math.sin(t * 1.15), late = Math.sin(t * 1.15 - 0.9);
    glow(c, W / 2, near ? 34 : 62, near ? 96 : 190, '255,214,130', 0.4 + 0.05 * beat);
    // One great wing on each side, over a second row of feathers in its shadow. The tips bend back, a little later than the shoulder moves. On a small card they're folded, with the tips up.
    const row = (px: number, y: number, w: number, turn: number, curl: number, sy: number, im: Pic) => {
      const pair = (to: Brush, what: Pic, down: number) => { for (const flip of [false, true]) bend(to, what, flip ? W - px : px, y + down, w, { turn, flip, curl, axis: 0.3, sy, cuts: near ? 14 : 26, over: 4 }); };
      shadows(c, 0.35, (d) => pair(d, dark('wing'), 6)); pair(c, im, 0);
    };
    if (near) { row(38, 452, 262, 1.5 - 0.015 * beat, -0.06 - 0.02 * late, 0.52, dark('wing', 0.3)); row(60, 336, 392, 1.5 - 0.015 * beat, -0.2 - 0.02 * late, 0.5, piece('wing')); }
    else { row(122, 304, 282, 0.52 - 0.05 * beat, -0.2 - 0.08 * late, 1, dark('wing', 0.3)); row(120, 236, 338, 1.02 - 0.07 * beat, -0.42 - 0.12 * late, 1.08, piece('wing')); }
  },
  front(s) {
    const { c, t, near } = s, w = near ? 128 : 196, y = (near ? -28 : -44) + (near ? 2 : 4) * Math.sin(t * 1.15 + 0.6), turn = -0.05 + 0.02 * Math.sin(t * 0.7), k = w / 196;
    still(s, 'rim', (d) => moulding(d, 'rim-pearl'));
    c.save(); c.translate(W / 2, y); c.rotate(turn); c.scale(1, near ? 0.36 : 0.42); glow(c, 0, 0, 150 * k, '255,205,110', 0.5 + 0.08 * Math.sin(t * 1.9)); c.restore();
    put(c, piece('halo'), W / 2, y, w, { turn });
    // The light on it goes round.
    const a = t * 0.8, x1 = W / 2 + 86 * k * Math.cos(a), y1 = y + 19 * k * Math.sin(a) + 86 * k * Math.cos(a) * turn;
    glow(c, x1, y1, 26 * k, '255,244,205', 0.85); glow(c, x1, y1, 9 * k, '255,255,255', 0.9);
  },
};

// ---- garland: Merian's leaves, Caravaggio's vine and Zurbarán's orange tree ------------------------

/** For every leaf: where its stem is, where its tip is, and how wide it is for its length. */
const LEAVES = { m0: ['leaf-m0', 0.738, 0.915, 0.085, 0.13, 0.5], m1: ['leaf-m1', 0.085, 0.69, 0.915, 0.35, 0.5], m2: ['leaf-m2', 0.41, 0.094, 0.4, 0.9, 0.5], m3: ['leaf-m3', 0.54, 0.91, 0.59, 0.15, 0.6], m4: ['leaf-m4', 0.915, 0.7, 0.085, 0.35, 0.5], v: ['leaf-vine', 0.384, 0.694, 0.42, 0.086, 1.3], a: ['leaf-orange-a', 0.95, 0.5, 0.07, 0.45, 0.45], b: ['leaf-orange-b', 0.93, 0.14, 0.07, 0.86, 0.4], c: ['leaf-orange-c', 0.1, 0.05, 0.58, 0.95, 0.4] } as const;
type Leaf = keyof typeof LEAVES;
/** Draw a leaf with its stem at x and y, pointing `way`. */
function leaf(c: Brush, kind: Leaf, x: number, y: number, way: number, long: number, a = 1, sy = 1): void {
  const [name, px, py, tx, ty] = LEAVES[kind], im = piece(name), iw = im.naturalWidth, ih = im.naturalHeight, dx = (tx - px) * iw, dy = (ty - py) * ih, k = long / Math.hypot(dx, dy);
  c.save(); c.translate(x, y); c.rotate(way); c.scale(1, sy); c.rotate(-Math.atan2(dy, dx)); c.globalAlpha *= a; c.drawImage(im, -px * iw * k, -py * ih * k, iw * k, ih * k); c.restore();
}
const VINE = 17;
interface Hung { s: number; inset: number; lean: number; kind: Leaf; long: number; i: number; under: boolean }
/** Every leaf of the garland. One that would touch the painting is tucked behind it. */
function garlandOf(near: boolean): Hung[] {
  const out: Omit<Hung, 'under'>[] = [], n = 88, small = near ? 0.62 : 1;
  for (let i = 0; i < n; i++) {
    const outer = i % 3 !== 2, kind = (['a', 'm1', 'b', 'a', 'c', 'm0', 'b', 'a', 'm3', 'b', 'm2', 'a', 'm4', 'b'] as Leaf[])[i % 14], long = { a: 42, b: 44, c: 56, m0: 58, m1: 56, m2: 48, m3: 48, m4: 54, v: 0 }[kind];
    out.push({ s: ((i + 0.5 * dice(i, 1)) / n) * ROUND, inset: outer ? 6 : 9, lean: outer ? between(0.3, 0.95, dice(i, 2)) : -between(0.06, 0.2, dice(i, 2)), kind, long: long * between(0.86, 1.12, dice(i, 3)) * (outer ? 1.06 : 0.76) * small, i });
  }
  // Vine leaves where the corners are, and a few on the way.
  for (const [s, lean, long] of [[-12, 1.15, 62], [292, 0.9, 62], [742, 1.1, 74], [806, 0.7, 62], [1072, 0.85, 80], [1134, 0.9, 62], [470, 0.9, 52], [1330, 0.8, 50]]) out.push({ s, inset: near ? 12 : 8, lean, kind: 'v', long: long * (near ? 0.52 : 1), i: out.length });
  return out.map((x) => {
    const p = ring(x.s, x.inset), half = (LEAVES[x.kind][5] * x.long) / 2, hits = (f: number, side: number, sway: number) => { const way = p.out + Math.PI / 2 - x.lean + sway, a = f * x.long, b = side * half * Math.sin(Math.PI * within(f * 0.7 + 0.24)); return beyond(p.x + a * Math.cos(way) - b * Math.sin(way), p.y + a * Math.sin(way) + b * Math.cos(way)) < 4 - VINE; };
    return { ...x, under: [-0.2, 0, 0.15, 0.35, 0.55, 0.75, 1].some((f) => [-1, 0, 1].some((side) => [-0.04, 0.19].some((sway) => hits(f, side, sway)))) };
  });
}
const garlands = new Map<boolean, Hung[]>();
function hang({ c, t, near }: Scene, under: boolean): void {
  if (!garlands.has(near)) garlands.set(near, garlandOf(near));
  for (const x of garlands.get(near)!) {
    if (x.under !== under) continue;
    // Wind goes round the garland, and each leaf shivers a little by itself.
    const p = ring(x.s, x.inset), gust = Math.max(0, Math.sin(t * 1.1 - (x.s / ROUND) * TAU * 2)) ** 2, sway = 0.035 * Math.sin(t * 1.7 + x.i) + gust * (0.1 + 0.05 * Math.sin(t * 7 + x.i * 2));
    leaf(c, x.kind, p.x, p.y, p.out + Math.PI / 2 - x.lean + sway, x.long);
  }
}
const garland: Border = {
  band: VINE, moves: true, far: [86, 76, 86, 100], near: [36, 36, 36, 40], close: [-58, 372, 152, 152], pics: [...Object.values(LEAVES).map((x) => x[0]), 'rim-twig'],
  back(s) {
    const { c, t, near } = s;
    still(s, 'night', (d) => { outline(d, 1); d.fillStyle = '#1b2210'; d.fill(); });
    // One comes loose now and then, and falls behind the card.
    const out = near ? 16 : 56, wild = near ? 8 : 20;
    for (let i = 0; i < 7; i++) {
      const [k, f] = round(t + dice(i) * 30, between(7, 11, dice(i, 1))), off = between(-8, out, dice(i, k, 2)), beat = t * 1.5 + i * 2, flip = Math.cos(t * between(1.1, 2, dice(i, 3)) + i);
      leaf(c, (['a', 'm4', 'b', 'm1', 'm4', 'a', 'm2'] as Leaf[])[i], (i % 2 ? W + off : -off) + wild * Math.sin(beat), between(-10, H + (near ? 24 : 76), f), beat * 0.5 + dice(i, k, 4) * TAU, near ? 24 : 38, within(f * 8) * within((1 - f) * 5), Math.sign(flip || 1) * Math.max(0.25, Math.abs(flip)));
    }
    hang(s, true);
  },
  front(s) { still(s, 'rim', (d) => moulding(d, 'rim-twig')); hang(s, false); },
};

// ---- Hokusai's great wave --------------------------------------------------------------------------

const greatWave: Border = {
  band: 22, moves: true, fixed: 'front', far: [70, 106, 104, 60], near: [28, 64, 32, 32], close: [188, -100, 236, 236], pics: ['wave-great', 'wave-front', 'wave-sky'],
  back(s) {
    // Two sheets that rock against each other, like the waves on a stage.
    const { c, t, near } = s, S = near ? 0.72 : 0.85, x = near ? -32 : -73, top = near ? -58 : -91.5, foot = near ? 252 : 240, b = t * 0.95, calmer = near ? 0.6 : 1;
    still(s, 'sky', (d) => lay(d, piece('wave-sky')));
    c.save(); c.translate(180, 470); c.rotate(0.016 * calmer * Math.sin(b)); c.translate(-180 + 5 * calmer * Math.sin(b), -470 + 4 * calmer * Math.cos(b)); c.drawImage(piece('wave-great'), x, top, 600 * S, 640 * S); c.restore();
    // Spray flies off its claws.
    const spray = (ink: string) => dab(ink, 64, (d) => { d.fillStyle = ink; d.beginPath(); d.arc(0, 0, 28, 0, TAU); d.fill(); }), dark = spray('#17325a'), light = spray('#fbf6e6');
    for (let i = 0; i < (near ? 20 : 30); i++) {
      const [k, f] = round(t + dice(i) * 12, between(1.6, 2.9, dice(i, 1))), [ox, oy] = (near ? [[270, -36], [314, -18], [350, 8], [366, 40], [226, -46]] : [[300, -62], [352, -40], [386, -10], [404, 30], [250, -72]])[i % 5];
      const x1 = ox + between(8, 74, dice(i, k, 2)) * f * (near ? 0.36 : 0.86) + 8 * calmer * Math.sin(b), y1 = oy + (-between(16, 46, dice(i, k, 3)) * f + 120 * f * f) * (near ? 0.4 : 1), r = between(1.1, 3.1, dice(i, 4) ** 1.5);
      const a = within(f * 8) * within((1 - f) * 3); put(c, dark, x1, y1, ((r + 0.7) * 64) / 28, { a }); put(c, light, x1, y1, (r * 64) / 28, { a });
    }
    c.drawImage(piece('wave-front'), x + 7 * calmer * Math.sin(b + 2.5), foot + 5 * calmer * Math.sin(b + 1), 600 * S, 360 * S);
    // The sheet ends in little scallops instead of a straight cut.
    const [l, r, d] = near ? [25, 384, 505] : [62, 424, 520], bite = near ? 6 : 12;
    runOut(s, 'wave', (px, py) => within((px + l - bite * Math.abs(Math.sin(py / 27))) / 4) * within((r + bite * 0.8 * Math.abs(Math.sin(py / 23 + 1)) - px) / 4) * within((d + bite * Math.abs(Math.sin(px / 29 + 0.6)) - py) / 4));
  },
  front: (s) => still(s, 'front', (c) => lines(c, 22, '#17325a', '#f6efd9')),
};

// ---- Hiroshige's foxes and their fires -------------------------------------------------------------

const FOXES: [string, number, number, number][] = [['fox-a', 10, 1, 72], ['fox-b', 82, 1, 70], ['fox-c', 142, 1, 72], ['fox-d', 222, 1, 70], ['fox-e', 284, 1, 69], ['fox-a', 352, -1, 71]];
const FIRES: [number, number, number][] = [[48, 500, 0], [114, 497, 1], [182, 503, 3], [252, 499, 4], [316, 496, 5], [-32, 504, 4], [396, 502, 1]];
function flame(c: Brush, i: number, x: number, y: number, tall: number, t: number, a = 1): void {
  const im = piece(`flame-${i}`), lick = Math.sin(t * 7.3 + i * 2 + x) * 0.5 + Math.sin(t * 11.9 + x * 0.3) * 0.5;
  glow(c, x, y - tall * 0.4, tall * 1.7, '255,140,50', (0.6 + 0.12 * lick) * a);
  c.save(); c.translate(x, y); c.transform(1, 0, 0.12 * lick, 1, 0, 0); put(c, im, 0, 0, ((tall * im.naturalWidth) / im.naturalHeight) * (1 - 0.08 * lick), { h: tall * (1 + 0.16 * lick), pin: [0.5, 1], a }); c.restore();
}
const foxfires: Border = {
  band: 24, moves: true, far: [90, 84, 90, 84], near: [34, 40, 34, 36], close: [-26, 424, 124, 124], pics: ['fox-night', ...['a', 'b', 'c', 'd', 'e'].map((x) => `fox-${x}`), ...[0, 1, 3, 4, 5].map((x) => `flame-${x}`)],
  back(s) {
    const { c, t, near } = s, far = near ? 27 : 62, rough = near ? 0.4 : 1;
    still(s, 'night', (d) => { if (near) d.drawImage(piece('fox-night'), -40, -46, 440, 587); else d.drawImage(piece('fox-night'), -72, -92, 504, 672); });
    // More fires wander about in the dark behind the card.
    for (let i = 0; i < 9; i++) {
      const [k, f] = round(t + dice(i, 1) * 40, between(9, 15, dice(i, 2))), side = i % 2 ? 1 : -1, off = (near ? between(180, 194, dice(i, k, 3)) : between(196, 238, dice(i, k, 3))) + (near ? 4 : 12) * Math.sin(t * 0.9 + i), y = between(H + (near ? 8 : 20), between(-20, 200, dice(i, k, 4)), f);
      flame(c, [0, 1, 3, 4, 5][i % 5], W / 2 + side * off, y, between(20, 34, dice(i, 5)) * (near ? 0.62 : 1), t + i, within(f * 5) * within((1 - f) * 4));
    }
    runOut(s, 'night', (x, y) => ease(within((far - beyond(x, y, near ? CORNER : 60) - rough * (7 * Math.sin(x / 13 + Math.sin(y / 17) * 2) + 6 * Math.sin(y / 11 + x / 40))) / (near ? 14 : 34))));
  },
  front(s) {
    const { c, t, near } = s, small = near ? 0.6 : 1, floor = near ? H + 22 : H + 53;
    // They sit and stand along the foot of the card, below the painting.
    still(s, 'foxes', (d) => {
      lines(d, 24, '#0c1226', '#8fa2bd'); d.shadowColor = '#000a'; d.shadowBlur = 5 * s.k;
      for (const [n, x, sx, tall] of FOXES) { const im = piece(n); put(d, im, near ? 180 + (x - 180) * 0.94 : x, floor, (tall * small * im.naturalWidth) / im.naturalHeight, { h: tall * small, pin: [0.5, 1], sx }); }
    });
    for (const [x, y, i] of FIRES) flame(c, i, near ? 180 + (x - 180) * 0.86 : x, (near ? y - 7 : y) + 1.6 * small * Math.sin(t * 1.3 + x), near ? 15 : 32, t + i);
    // Their light stops where the painting begins, half a pixel inside the line round it.
    still(s, 'painting', (d) => { const at = 24 + 0.5 / s.k; d.beginPath(); d.rect(-200, -200, W + 400, H + 400); d.roundRect(at, at, W - 2 * at, H - 2 * at, CORNER - at); d.fill('evenodd'); }, 'destination-in');
  },
};

// ---- the cosmos, streaming out from behind the card ------------------------------------------------

const aurora: Border = { band: 8.6, moves: true, fixed: 'front', sky: 'aurora', far: [124, 124, 124, 124], near: [36, 36, 36, 36], close: [-104, -104, 270, 270], pics: ['rim-ebony'], front: (s) => still(s, 'rim', (c) => moulding(c, 'rim-ebony')) };

const BORDERS: Record<Deep, Border> = { bones, fuji, starry, 'rain-cloud': rainCloud, wings, garland, 'great-wave': greatWave, foxfires, aurora };
/** How far the painting hangs in from the card's edge, as the stylesheet's --band. */
export const bandOf = (id: Deep) => `${((BORDERS[id].band / W) * 100).toFixed(3)}cqw`;
/** What the little picture in the Studio shows, and how far in the painting begins there. */
export const deepView = (id: Deep): { view: View; band: number } => ({ view: BORDERS[id].close, band: BORDERS[id].band });

// ---- drawing --------------------------------------------------------------------------------------

/** The two halves of a border for a card, or with `zoom` a close look at its best bit: what lies behind the painting, and what lies round it. `whose` keeps two cards with the same one from moving as one. */
export function deep(id: Deep, whose = '', zoom = false): { under: HTMLElement | null; over: HTMLElement } {
  const b = BORDERS[id]; let near = true, k = 1, view = b.close;
  if (b.sky && !skyReady(b.sky)) return { under: null, over: plain() };
  const half = (under: boolean): Layer => {
    const own = b.fixed === 'both' || b.fixed === (under ? 'back' : 'front'), l = layer((c, t) => {
      if (b.pics.map(ready).includes(false)) return false;
      if (under && b.sky && !sky(c, b.sky, view, t, near ? 3.3 : 1)) return false;
      c.setTransform(k, 0, 0, k, -view[0] * k, -view[1] * k);
      (under ? b.back : b.front)?.({ c, t, k, near, room: near ? b.near : b.far, view, id, own, w: l.w, h: l.h });
      return true;
    }, own);
    return l;
  };
  const back = b.back || b.sky ? half(true) : null, front = b.front ? half(false) : null, layers = [back, front].filter((x) => !!x);
  const under = back && h('span.rim.live.under', { 'aria-hidden': 'true' }, back.cv), over = h('span.rim.live', { 'aria-hidden': 'true' }, front?.cv ?? null);
  b.pics.forEach(ready);
  const a: Actor = { layers, moves: !!b.moves, lag: headStart(whose, 9), stale: true, card: null, listed: false, seen: true };
  enter(over, a, (r) => {
    a.listed = !!a.card?.closest('.grid, .fan'); near = !zoom && !a.card?.classList.contains('big');
    const [l, t, right, bottom] = near ? b.near : b.far; view = zoom ? b.close : [-l, -t, W + l + right, H + t + bottom];
    const [x, y, w, tall] = view;
    k = (r.width / (zoom ? w : W)) * Math.min(2, devicePixelRatio);
    for (const j of layers) place(j, w * k, tall * k, zoom ? [0, 0, 1, 1] : [x / W, y / H, w / W, tall / H]);
  });
  return { under, over };
}
/** Get the pieces of these borders before the first card that wears one is on screen. */
export function fetchDeep(ids: Iterable<string | undefined>): void {
  const some = [...new Set(ids)].filter(isDeep).map((id) => BORDERS[id]);
  bitByBit(some.flatMap((b) => b.pics), ready); bitByBit(some.flatMap((b) => b.sky ?? []), skyReady);
}
