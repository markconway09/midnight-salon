import { h } from '../dom';
import { CARD_FS, CARD_VS, FULL_FS, RIB_FS, RIB_VS, SPR_FS, SPR_VS } from './shaders';

// One sheet of glass over the whole match, on which the animations of cards are drawn. It's only there while one runs.
// Everything is measured in points: a card on the table is always 216 points wide, however large it is on your screen.

export const CW = 216, CH = 288;
export type Pt = [number, number];
export type Tone = number[];

// ---- time and chance -------------------------------------------------------------------------------
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
export const smooth = (k: number) => k * k * (3 - 2 * k);
export const out3 = (k: number) => 1 - (1 - k) ** 3;
export const in2 = (k: number) => k * k;
export const span = (t: number, a: number, b: number) => smooth(seg(t, a, b));
/** Up from `a` to `m`, and down again until `b`. */
export const bump = (t: number, a: number, m: number, b: number) => (t < m ? smooth(seg(t, a, m)) : 1 - smooth(seg(t, m, b)));
/** A number from 0 to 1 that's always the same for the same numbers, so a moment of an animation can be drawn again. */
export const dice = (...n: number[]): number => { let x = 2166136261; for (const v of n) { x ^= Math.round(v * 1000) + 77; x = Math.imul(x, 16777619); x ^= x >>> 13; } x = Math.imul(x ^ (x >>> 16), 2246822507); return ((x ^ (x >>> 13)) >>> 0) / 4294967296; };
/** An even bow from one place to another. `k` says how much, and to which side. */
export const bow = (a: Pt, z: Pt, k = 0.22, n = 40, up = 0): Pt[] => { const dx = z[0] - a[0], dy = z[1] - a[1], b = [(a[0] + z[0]) / 2 + dy * k, (a[1] + z[1]) / 2 - dx * k - up]; return Array.from({ length: n + 1 }, (_, i) => { const u = i / n; return [(1 - u) ** 2 * a[0] + 2 * u * (1 - u) * b[0] + u * u * z[0], (1 - u) ** 2 * a[1] + 2 * u * (1 - u) * b[1] + u * u * z[1]]; }); };

// ---- pictures --------------------------------------------------------------------------------------
/** The picture of a card for the graphics card: how far it reaches over the card's edge, and where its Power and its painting are, in parts of the card. */
export interface Print { t: WebGLTexture; over: Pt; keep: number[]; art: number[] }
const NOWHERE = [9, 9, 10, 10];
export const bare = (t: WebGLTexture): Print => ({ t, over: [0, 0], keep: NOWHERE, art: [0, 0, 1, 1] });

/** Loose pieces, all cut from paintings and photographs that are in the game already. */
const PIECES = {
  petals: 'ui/motes/petals', flakes: 'ui/motes/snowflakes', embers: 'ui/motes/embers', brass: 'ui/brass-coin', wave: 'ui/deep/wave-great', front: 'ui/deep/wave-front', wind: 'ui/live/starry-wind', linen: 'ui/linen', candle: 'ui/candle', flame: 'ui/flame',
  // The haze is the same noise with its finer detail smoothed away where it's asked for: lava needs it soft.
  noise: 'ui/acts/noise', haze: 'ui/acts/noise', maps: 'ui/acts/maps',
  joshua: 'ui/acts/joshua', shadow: 'ui/acts/joshua-shadow', lid: 'ui/acts/lid', rocks: 'ui/acts/rocks', web: 'ui/acts/web', ninth: 'ui/acts/ninth', city: 'ui/acts/city',
} as const;
export type Piece = keyof typeof PIECES | 'glow';
/** Paintings that some animations stream or crumble from, whether they're in the match or not. */
const WHOLE = ['wild-hunt', 'gravedigger', 'rubble', 'basket-monsters', 'flying-dutchman', 'pearl', 'writing-on-the-wall'];

interface Uniform { l: WebGLUniformLocation; t: number }
interface Prog { p: WebGLProgram; at: Record<string, Uniform> }
interface Desk { cv: HTMLCanvasElement; gl: WebGL2RenderingContext; progs: Record<'card' | 'rib' | 'spr' | 'full', Prog> | null; raw: Record<string, WebGLProgram>; quad: WebGLBuffer; dyn: WebGLBuffer; tex: Map<string, WebGLTexture>; lost: boolean; soon: { COMPLETION_STATUS_KHR: number } | null }
let desk: Desk | null | undefined;
const NO_BITES = Array<number>(32).fill(0), NO_RINGS = [0, 0, 0, 0, 0];

function open(): Desk | null {
  if (desk !== undefined) return desk;
  const cv = h('canvas.acts', { hidden: true, 'aria-hidden': 'true' }), gl = cv.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true });
  if (!gl) return (desk = null);
  const raw = Object.fromEntries(([['card', CARD_VS, CARD_FS], ['rib', RIB_VS, RIB_FS], ['spr', SPR_VS, SPR_FS], ['full', SPR_VS, FULL_FS]] as const).map(([name, vs, fs]) => {
    const p = gl.createProgram()!;
    for (const [kind, text] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const s = gl.createShader(kind)!; gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); }
    gl.bindAttribLocation(p, 0, 'k'); gl.linkProgram(p); return [name, p];
  }));
  const quad = gl.createBuffer()!, dyn = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  const d: Desk = { cv, gl, progs: null, raw, quad, dyn, tex: new Map(), lost: false, soon: gl.getExtension('KHR_parallel_shader_compile') as Desk['soon'] };
  // When the graphics card forgets everything, a new sheet is set up for the next animation.
  cv.addEventListener('webglcontextlost', () => { d.lost = true; cv.remove(); if (desk === d) desk = undefined; });
  return (desk = d);
}

const pics = new Map<string, HTMLImageElement>();
/** A picture by its address. It may still be on its way. */
export function picture(src: string): HTMLImageElement {
  let i = pics.get(src);
  if (!i) { i = new Image(); i.decoding = 'async'; i.src = src; pics.set(src, i); }
  return i;
}
const artOf = (id: string) => `./art/${encodeURIComponent(id)}.webp`, srcOf = (k: string) => (k in PIECES ? `./${PIECES[k as keyof typeof PIECES]}.webp` : artOf(k));

/** Get everything ready at the start of a match, a little at a time. */
export function prepare(): void {
  const d = open(); if (!d) return;
  for (const src of ['./ui/brass.webp', './ui/back-0.webp', './ui/acts/ferns.webp']) picture(src);
  const todo = [...Object.keys(PIECES), ...WHOLE].filter((k) => !d.tex.has(k)); todo.forEach((k) => picture(srcOf(k)));
  const next = () => requestIdleCallback(() => {
    if (d.lost || desk !== d) return;
    const i = todo.findIndex((k) => picture(srcOf(k)).complete);
    if (i >= 0) texture(d, todo.splice(i, 1)[0]); else ready();
    if (todo.length) setTimeout(next, i >= 0 ? 0 : 120);
  }, { timeout: 1500 });
  next();
}

/** Whether animations can be drawn now. It takes the graphics card a moment to learn how. */
export function ready(): boolean {
  const d = open(); if (!d || d.lost) return false;
  if (d.progs) return true;
  const { gl } = d, all = Object.entries(d.raw);
  if (d.soon && !all.every(([, p]) => gl.getProgramParameter(p, d.soon!.COMPLETION_STATUS_KHR))) return false;
  const made: Record<string, Prog> = {};
  for (const [name, p] of all) {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { if (!gl.isContextLost()) { console.error('The animations of cards can’t be drawn:', name, gl.getProgramInfoLog(p), ...gl.getAttachedShaders(p)!.map((s) => gl.getShaderInfoLog(s))); desk = null; } return false; }
    const at: Prog['at'] = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number; i < n; i++) { const a = gl.getActiveUniform(p, i)!; at[a.name.replace('[0]', '')] = { l: gl.getUniformLocation(p, a.name)!, t: a.type }; }
    made[name] = { p, at };
  }
  d.progs = made as Desk['progs']; return true;
}

function upload(gl: WebGL2RenderingContext, src: TexImageSource, wrap = false, mip = true): WebGLTexture {
  const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (mip) gl.generateMipmap(gl.TEXTURE_2D);
  for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  return t;
}
/** A piece or a painting. Until it has arrived, a clear dot stands in for it. */
function texture(d: Desk, k: string): WebGLTexture {
  const had = d.tex.get(k); if (had) return had;
  if (k === 'glow' || k === 'none') {
    const o = h('canvas'); o.width = o.height = k === 'none' ? 1 : 128;
    if (k === 'glow') { const q = o.getContext('2d')!, g = q.createRadialGradient(64, 64, 0, 64, 64, 64); for (let i = 0; i <= 12; i++) g.addColorStop(i / 12, `rgba(255,255,255,${(1 - i / 12) ** 2.4})`); q.fillStyle = g; q.fillRect(0, 0, 128, 128); }
    const t = upload(d.gl, o); d.tex.set(k, t); return t;
  }
  const i = picture(srcOf(k)); if (!i.complete || !i.naturalWidth) return texture(d, 'none');
  const t = upload(d.gl, i, k === 'noise' || k === 'haze' || k === 'wind' || k === 'linen', k !== 'noise'); d.tex.set(k, t); return t;
}

/** The most telling colours of a painting, dark to light: what its brush is dipped in. */
function palette(d: Desk, id: string): WebGLTexture {
  const key = `paint ${id}`, had = d.tex.get(key); if (had) return had;
  const im = picture(artOf(id)); if (!im.complete || !im.naturalWidth) return palette(d, 'pearl');
  const n = 40, c = h('canvas'); c.width = c.height = n; const p = c.getContext('2d', { willReadFrequently: true })!; p.drawImage(im, 0, 0, n, n);
  const px = p.getImageData(0, 0, n, n).data, all: { r: number; g: number; b: number; l: number; v: number }[] = [];
  for (let i = 0; i < px.length; i += 4) { const [r, g, b] = [px[i], px[i + 1], px[i + 2]], hi = Math.max(r, g, b); all.push({ r, g, b, l: 0.3 * r + 0.59 * g + 0.11 * b, v: (hi - Math.min(r, g, b)) * 1.3 + hi * 0.35 }); }
  const best = all.sort((x, y) => y.v - x.v).slice(0, 420).sort((x, y) => x.l - y.l), o = h('canvas'); o.width = 32; o.height = 1; const q = o.getContext('2d')!;
  for (let i = 0; i < 32; i++) { const x = best[Math.floor((i / 31) * 419)], k = 1.12 + 0.25 * (i / 31); q.fillStyle = `rgb(${(x.r * k) | 0},${(x.g * k) | 0},${(x.b * k) | 0})`; q.fillRect(i, 0, 1, 1); }
  const t = upload(d.gl, o, false, false); d.tex.set(key, t); return t;
}

// ---- drawing ---------------------------------------------------------------------------------------
/** What the card shader needs to know of a card. */
export interface Look { face: Print; next?: Print; raw?: Print; x: number; y: number; w: number; h: number; rot: number; scl: number; sx: number; sy: number; skew: Pt; mode: number; p: number; q: number; seed: number; lit: number; glow: number; halo: Tone; tone: Tone | null; alpha: number; shade: number; at: Pt; bites?: number[]; rings?: number[]; src?: Pt }
export interface BandOf { style: number; tex?: WebGLTexture; tone?: Tone; head?: number; tail?: number; alpha?: number; seed?: number; cut?: Pt }
export interface BitOf { rot?: number; cut?: number[]; alpha?: number; rag?: number; add?: number; tint?: Tone; seed?: number }
/** Lava that wells up at `at` and runs both up and down. `wide` is half its width once it has spread, `well` half the size of the place it comes from, `front` and `end` how far it has come and gone, and `dry` and `cold` go from 0 to 1.  */
export interface Lava { at: Pt; wide: number; well: Pt; front: number; end: number; dry: number; cold: number; seed: number; alpha: number }
type Value = number | number[] | Float32Array | WebGLTexture;

export interface Pen {
  /** The size of the screen and the time, for everything drawn in this frame. */
  W: number; H: number; T: number;
  cv: HTMLCanvasElement;
  size(w: number, h: number, point: number): void;
  card(c: Look): void;
  /** A band along some points. `wide` gives half its width at each step from 0 to 1. */
  band(pts: Pt[], wide: number | ((u: number) => number), o: BandOf): void;
  bit(t: WebGLTexture, x: number, y: number, w: number, tall: number, o?: BitOf): void;
  fill(tone: Tone, alpha: number, add?: boolean): void;
  rings(src: Pt, far: number[], tone: Tone, alpha: number): void;
  lava(o: Lava): void;
  pic(k: Piece | string): WebGLTexture;
  paint(id: string): WebGLTexture;
  print(cv: HTMLCanvasElement): WebGLTexture;
  forget(t: WebGLTexture): void;
  gone(): boolean;
}
let pen: Pen | null = null, whose: Desk | null = null;
/** What to draw with, or nothing if this computer can't, or can't yet. */
export function takeUp(): Pen | null {
  if (!ready()) return null;
  const d = desk!; if (pen && whose === d) return pen;
  const { gl, cv } = d, P = d.progs!; let now: Prog | null = null, unit = 0;
  const set = (o: Record<string, Value>) => { for (const k in o) { const a = now!.at[k], v = o[k]; if (!a) continue; switch (a.t) { case gl.FLOAT: if (Array.isArray(v)) gl.uniform1fv(a.l, v); else gl.uniform1f(a.l, v as number); break; case gl.INT: gl.uniform1i(a.l, v as number); break; case gl.FLOAT_VEC2: gl.uniform2fv(a.l, v as number[]); break; case gl.FLOAT_VEC3: gl.uniform3fv(a.l, v as number[]); break; case gl.FLOAT_VEC4: gl.uniform4fv(a.l, v as number[]); break; case gl.SAMPLER_2D: gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v as WebGLTexture); gl.uniform1i(a.l, unit++); } } };
  const use = (x: Prog) => { if (now !== x) { gl.useProgram(x.p); now = x; } unit = 0; set({ scr: [me.W, me.H] }); };
  const setQuad = () => { gl.bindBuffer(gl.ARRAY_BUFFER, d.quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); }, go = (n = 4) => gl.drawArrays(gl.TRIANGLE_STRIP, 0, n);
  const over = (o: Record<string, Value>) => { use(P.full); setQuad(); const n = me.pic('noise'); set({ A: n, N: n, T: me.T, xy: [me.W / 2, me.H / 2], wh: [me.W, me.H], rot: 0, cut: [0, 0, 1, 1], ...o }); go(); };
  const me: Pen = {
    W: 1, H: 1, T: 0, cv,
    size(w, tall, point) {
      // A very large screen is drawn a little coarser, so it stays quick.
      const k = Math.min(2, devicePixelRatio || 1, Math.sqrt(4.2e6 / (w * tall))), pw = Math.max(2, Math.round(w * k)), ph = Math.max(2, Math.round(tall * k));
      if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
      me.W = w / point; me.H = tall / point; gl.viewport(0, 0, pw, ph); gl.clear(gl.COLOR_BUFFER_BIT); now = null;
    },
    card(c) {
      if (c.alpha <= 0.003) return;
      const a = c.face, b = c.raw ?? c.next ?? a; use(P.card); setQuad();
      set({ A: a.t, B: b.t, N: me.pic('noise'), M: me.pic('maps'), overA: a.over, overB: b.over, keep: a.keep, art: a.art, xy: [c.x, c.y], wh: [c.w * c.scl * c.sx, c.h * c.scl * c.sy], rot: c.rot, room: c.mode === 11 ? (c.w > c.h ? 1 : 0.5) : 0.3, skew: c.skew, mode: c.mode, p: c.p, q: c.q, T: me.T, seed: c.seed, lit: c.lit, glow: c.glow, alpha: c.alpha, shade: c.shade, at: c.at, tone: c.tone && c.mode ? c.tone : [1, 0.84, 0.47], edge: c.halo, bites: c.bites ?? NO_BITES, ringR: c.rings ?? NO_RINGS, src: c.src ?? [0, 0] }); go();
    },
    band(pts, wide, o) {
      const n = pts.length; if (n < 2 || (o.alpha ?? 1) <= 0.003) return;
      const at = [0]; for (let i = 1; i < n; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const len = at[n - 1] || 1, v = new Float32Array(n * 8);
      for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, u = at[i] / len, w = typeof wide === 'function' ? wide(u) : wide; v.set([pts[i][0] - (dy / l) * w, pts[i][1] + (dx / l) * w, u, -1, pts[i][0] + (dy / l) * w, pts[i][1] - (dx / l) * w, u, 1], i * 8); }
      use(P.rib); gl.bindBuffer(gl.ARRAY_BUFFER, d.dyn); gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
      const noise = me.pic('noise'); set({ A: o.tex ?? noise, N: noise, style: o.style, len, wide: 1, head: o.head ?? 1, tail: o.tail ?? 0, T: me.T, alpha: o.alpha ?? 1, seed: o.seed ?? 0, tone: o.tone ?? [1, 1, 1], cut: o.cut ?? [0, 1] }); go(n * 2);
    },
    bit(t, x, y, w, tall, { rot = 0, cut = [0, 0, 1, 1], alpha = 1, rag = 0, add = 0, tint = [1, 1, 1], seed = 0 } = {}) { if (alpha <= 0.003) return; use(P.spr); setQuad(); set({ A: t, N: me.pic('noise'), xy: [x, y], wh: [w, tall], rot, cut, alpha, rag, add, tint, seed }); go(); },
    fill(tone, alpha, add = false) { if (alpha > 0.003) over({ kind: add ? 2 : 1, tint: tone, alpha }); },
    rings(src, far, tone, alpha) { over({ kind: 3, tint: tone, alpha, src, ringR: far }); },
    lava(o) {
      // Only as far as it has come, because there's a lot to work out at every point of it.
      const x = o.wide + 110, y = o.front + 110, [a, b, c, e] = [clamp(o.at[0] - x, 0, me.W), clamp(o.at[1] - y, 0, me.H), clamp(o.at[0] + x, 0, me.W), clamp(o.at[1] + y, 0, me.H)]; if (o.alpha <= 0.003 || c <= a || e <= b) return;
      over({ xy: [(a + c) / 2, (b + e) / 2], wh: [c - a, e - b], cut: [a / me.W, b / me.H, c / me.W, e / me.H], kind: 4, A: me.pic('haze'), N: me.pic('haze'), tint: [o.wide, ...o.well], alpha: o.alpha, src: o.at, ringR: [o.front, o.end, o.dry, o.cold, o.seed] });
    },
    pic: (k) => texture(d, k), paint: (id) => palette(d, id),
    print: (c) => upload(gl, c), forget: (t) => gl.deleteTexture(t), gone: () => d.lost,
  };
  whose = d; return (pen = me);
}
