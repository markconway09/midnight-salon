import { calm, h } from './dom';

// Everything that moves on a card is drawn here: borders (live.ts, deep.ts) and effects (float.ts). They say what goes where with the words of a normal canvas,
// and the easel only writes that down. The graphics card then draws all of it on a hidden sheet, and the finished picture is handed to the canvas on the card as it is, without being copied.
// Drawing the same pieces one by one on those canvases took ten times as long, and copying them over from one large sheet still took half of that, so a full table never ran smoothly.
// Without a graphics card the pieces do go on the canvases one by one.

export type Pic = HTMLImageElement | HTMLCanvasElement;
/** What a canvas and the easel both know. */
export interface Brush {
  globalAlpha: number; globalCompositeOperation: GlobalCompositeOperation;
  save(): void; restore(): void; translate(x: number, y: number): void; rotate(a: number): void; scale(x: number, y: number): void;
  transform(a: number, b: number, c: number, d: number, e: number, f: number): void; setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  drawImage(im: Pic, ...at: number[]): void;
}

// ---- writing down what goes where -----------------------------------------------------------------

/** Pieces that can be drawn together, or something that knows how to draw itself. The ones of a `shadow` go on a sheet of their own first, and it's wiped for each shadow. */
interface Job { shadow: number; op: GlobalCompositeOperation; pics: (Pic | null)[]; first: number; count: number; run?: (s: Studio) => void }
/** How many numbers a piece has, and how many different pictures can be drawn from at once. */
const EACH = 12, HANDS = 16;

/** Knows the few words of a canvas that the borders and effects use. */
export class Easel implements Brush {
  data = new Float32Array(EACH * 4096);
  jobs: Job[] = [];
  globalAlpha = 1;
  globalCompositeOperation: GlobalCompositeOperation = 'source-over';
  private n = 0;
  private m = [1, 0, 0, 1, 0, 0];
  private kept: [number[], number, GlobalCompositeOperation][] = [];
  private shadows = 0;
  private on = 0;
  private size: [number, number] = [1, 1];
  /** Which part of the sheet of shadows is this canvas's. */
  private spot: [number, number, number, number] = [0, 0, 1, 1];
  get count(): number { return this.n; }
  /** The sheet this goes on. */
  studio: Studio | null = null;

  /** Everything written down so far has been drawn. */
  wipe(): void { this.n = 0; }
  /** From here on it's for this canvas. Gives what belongs on it once it's painted. */
  begin({ w, h: tall, part, sheet }: Layer): Job[] {
    const [sw, sh] = SHEETS[sheet]; this.spot = [1 - part[0] / sw, part[1] / sh, part[0] / sw, -part[1] / sh];
    this.jobs = []; this.kept = []; this.m = [1, 0, 0, 1, 0, 0]; this.globalAlpha = 1; this.globalCompositeOperation = 'source-over'; this.on = this.shadows = 0; this.size = [w, tall];
    return this.jobs;
  }

  save(): void { this.kept.push([this.m.slice(), this.globalAlpha, this.globalCompositeOperation]); }
  restore(): void { const k = this.kept.pop(); if (k) [this.m, this.globalAlpha, this.globalCompositeOperation] = k; }
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void { const { m } = this; m[0] = a; m[1] = b; m[2] = c; m[3] = d; m[4] = e; m[5] = f; }
  transform(a: number, b: number, c: number, d: number, e: number, f: number): void { const [p, q, r, s, x, y] = this.m; this.setTransform(p * a + r * b, q * a + s * b, p * c + r * d, q * c + s * d, p * e + r * f + x, q * e + s * f + y); }
  translate(x: number, y: number): void { const { m } = this; m[4] += m[0] * x + m[2] * y; m[5] += m[1] * x + m[3] * y; }
  scale(x: number, y: number): void { const { m } = this; m[0] *= x; m[1] *= x; m[2] *= y; m[3] *= y; }
  rotate(a: number): void { const { m } = this, cos = Math.cos(a), sin = Math.sin(a), [p, q, r, s] = m; m[0] = p * cos + r * sin; m[1] = q * cos + s * sin; m[2] = r * cos - p * sin; m[3] = s * cos - q * sin; }

  drawImage(im: Pic, ...at: number[]): void {
    const iw = im instanceof HTMLImageElement ? im.naturalWidth : im.width, ih = im instanceof HTMLImageElement ? im.naturalHeight : im.height;
    if (at.length > 5) this.piece(im, at[0] / iw, at[1] / ih, at[2] / iw, at[3] / ih, at[4], at[5], at[6], at[7]);
    else this.piece(im, 0, 0, 1, 1, at[0], at[1], at[2] ?? iw, at[3] ?? ih);
  }
  /** Where it's from is in parts of the picture. Without a picture it's from the sheet of shadows. */
  private piece(im: Pic | null, u: number, v: number, uw: number, vh: number, x: number, y: number, w: number, tall: number): void {
    const op = this.globalCompositeOperation; let j = this.jobs[this.jobs.length - 1];
    if (!j || j.run || j.shadow !== this.on || j.op !== op) this.jobs.push(j = { shadow: this.on, op, pics: [], first: this.n, count: 0 });
    let hand = j.pics.indexOf(im);
    if (hand < 0) { if (j.pics.length === HANDS) this.jobs.push(j = { shadow: this.on, op, pics: [], first: this.n, count: 0 }); hand = j.pics.push(im) - 1; }
    if ((this.n + 1) * EACH > this.data.length) { const more = new Float32Array(this.data.length * 2); more.set(this.data); this.data = more; }
    const d = this.data, o = this.n * EACH, [a, b, c, e, f, g] = this.m;
    d[o] = a * w; d[o + 1] = b * w; d[o + 2] = c * tall; d[o + 3] = e * tall; d[o + 4] = a * x + c * y + f; d[o + 5] = b * x + e * y + g;
    // A mask takes away whatever it doesn't reach, so it goes a little over the edge.
    d[o + 6] = this.globalAlpha; d[o + 7] = hand + (op === 'destination-in' ? HANDS : 0); d[o + 8] = u; d[o + 9] = v; d[o + 10] = uw; d[o + 11] = vh;
    j.count++; this.n++;
  }
  /** Shadows go on a sheet of their own first, so none gets darker where two cross. */
  shadow(a: number, draw: (c: Brush) => void): void {
    this.save(); this.on = ++this.shadows; this.globalAlpha = 1; this.globalCompositeOperation = 'source-over'; draw(this); this.restore(); this.on = 0;
    this.save(); this.setTransform(1, 0, 0, 1, 0, 0); this.globalAlpha = a; this.piece(null, ...this.spot, 0, 0, ...this.size); this.restore();
  }
  /** Something with a shape of its own, which draws itself. */
  own(run: (s: Studio) => void): void { this.jobs.push({ shadow: this.on, op: 'source-over', pics: [], first: 0, count: 0, run }); }
}

// ---- the sheets -----------------------------------------------------------------------------------

const PLACE = `#version 300 es
in vec4 axes, spot, from;
uniform vec2 size;
out vec2 uv, at; flat out vec2 half_; flat out vec4 box; flat out float a; flat out int hand; flat out int mask;
void main() {
  vec2 l = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1., px = max(vec2(length(axes.xy), length(axes.zw)), .001);
  mask = spot.w > 15.5 ? 1 : 0; hand = int(spot.w + .5) - 16 * mask; a = spot.z; half_ = px * .5;
  // Half a pixel more on every side, where the edge fades.
  vec2 far = .5 + (mask == 1 ? 3. : .5) / px, p = spot.xy + axes.xy * (.5 + l.x * far.x) + axes.zw * (.5 + l.y * far.y);
  at = l * far * px; uv = from.xy + from.zw * (.5 + l * far); box = vec4(min(from.xy, from.xy + from.zw), max(from.xy, from.xy + from.zw));
  gl_Position = vec4(p / size * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`;
const LAY = `#version 300 es
precision highp float;
in vec2 uv, at; flat in vec2 half_; flat in vec4 box; flat in float a; flat in int hand; flat in int mask;
uniform sampler2D pics[${HANDS}];
out vec4 ink;
void main() {
  // A little sharper than the size asks for, as canvases do it.
  vec2 x = dFdx(uv) * .7071, y = dFdy(uv) * .7071, p = clamp(uv, box.xy, box.zw), c = min(clamp(half_ + .5 - abs(at), 0., 1.), 2. * half_);
  vec4 t = ${Array.from({ length: HANDS - 1 }, (_, i) => `hand == ${i} ? textureGrad(pics[${i}], p, x, y) : `).join('')}textureGrad(pics[${HANDS - 1}], p, x, y);
  ink = t * a * (mask == 1 ? 1. : c.x * c.y);
}`;

/** A sheet can't change its size quickly, so there's one for small cards, two for larger ones and one for very large screens. Each is made when it's first needed. */
const SHEETS: [number, number][] = [[192, 256], [384, 512], [768, 768], [1536, 1536]];
export interface Studio {
  sheet: OffscreenCanvas; gl: WebGL2RenderingContext; lay: WebGLProgram; size: WebGLUniformLocation | null; vao: WebGLVertexArrayObject; pieces: WebGLBuffer;
  prints: Map<Pic, WebGLTexture>; blank: WebGLTexture; below: { frame: WebGLFramebuffer; print: WebGLTexture };
  /** Whatever else belongs to this sheet, such as the shapes in live.ts. */
  extras: Map<unknown, unknown>;
}
const studios: (Studio | null | undefined)[] = SHEETS.map(() => undefined);

/** Hand a program to the graphics card. Working it out can take a second the first time, so that goes on beside everything else. */
export function program(gl: WebGL2RenderingContext, vertex: string, paint: string, names: string[] = []): WebGLProgram {
  const prog = gl.createProgram()!;
  for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, paint]] as const) { const s = gl.createShader(kind)!; gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(prog, s); }
  names.forEach((n, i) => gl.bindAttribLocation(prog, i, n));
  gl.linkProgram(prog);
  return prog;
}
/** Whether a program works, or undefined as long as that isn't known. Asking for it any sooner would stop the whole game until it is, which `now` does. */
export function built(gl: WebGL2RenderingContext, prog: WebGLProgram, what: string, now = false): boolean | undefined {
  const ahead = gl.getExtension('KHR_parallel_shader_compile');
  if (!now && ahead && !gl.isContextLost() && !gl.getProgramParameter(prog, ahead.COMPLETION_STATUS_KHR)) return undefined;
  if (gl.getProgramParameter(prog, gl.LINK_STATUS)) return true;
  if (!gl.isContextLost()) console.error(`${what} can’t be drawn:`, gl.getProgramInfoLog(prog), ...gl.getAttachedShaders(prog)!.map((s) => gl.getShaderInfoLog(s)));
  return false;
}
const begun: ({ sheet: OffscreenCanvas; gl: WebGL2RenderingContext; lay: WebGLProgram } | null | undefined)[] = SHEETS.map(() => undefined);
/** Lay out a hidden sheet. Null if this computer can't. */
function begin(i: number) {
  if (begun[i] !== undefined) return begun[i];
  const sheet = new OffscreenCanvas(...SHEETS[i]), gl = sheet.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true });
  return (begun[i] = gl && { sheet, gl, lay: program(gl, PLACE, LAY, ['axes', 'spot', 'from']) });
}
/** One of the hidden sheets everything is drawn on. Null if this computer can't, and undefined as long as it isn't ready. */
function open(i = 0): Studio | null | undefined {
  const had = studios[i]; if (had !== undefined) return had;
  const it = begin(i); if (!it) return (studios[i] = null);
  const { sheet, gl, lay } = it, works = built(gl, lay, 'Moving borders');
  if (works === undefined) return undefined;
  if (!works && gl.isContextLost()) return (begun[i] = undefined);
  if (!works) return (studios[i] = null);
  gl.useProgram(lay); gl.uniform1iv(gl.getUniformLocation(lay, 'pics'), Array.from({ length: HANDS }, (_, j) => j));
  gl.enable(gl.BLEND); gl.clearColor(0, 0, 0, 0);
  const vao = gl.createVertexArray()!, pieces = gl.createBuffer()!, empty = (w: number, tall: number) => {
    const x = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, tall, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return x;
  };
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, pieces);
  for (let j = 0; j < 3; j++) { gl.enableVertexAttribArray(j); gl.vertexAttribDivisor(j, 1); }
  const print = empty(...SHEETS[i]), frame = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, print, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  // The graphics card can be taken away, for instance when the computer wakes up. Then everything starts again on a new sheet.
  sheet.addEventListener('webglcontextlost', () => { if (studios[i]?.sheet !== sheet) return; studios[i] = begun[i] = undefined; refresh(); });
  return (studios[i] = { sheet, gl, lay, size: gl.getUniformLocation(lay, 'size'), vao, pieces, prints: new Map(), blank: empty(1, 1), below: { frame, print }, extras: new Map() });
}
/** Whether there's a graphics card to draw with. */
export const able = (): boolean => !!begin(0) && studios[0] !== null;

/** Pictures that are unpacked already. Otherwise that happens the first time each one is drawn, and the game stops for a moment. */
const unpacked = new WeakMap<Pic, ImageBitmap>();
/** Fetch a picture and unpack it, and then do this. */
export function load(src: string, then: () => void): HTMLImageElement {
  const img = new Image(); img.src = src;
  void img.decode().then(() => (able() ? createImageBitmap(img).then((b) => { unpacked.set(img, b); }, () => {}) : undefined)).then(then, () => {});
  return img;
}
/** Get the sheets ready while nothing else is going on, with whatever else belongs on them. That gives undefined as long as it isn't ready either. */
export function setUp(also: (s: Studio) => unknown): void {
  let left = 100;
  const go = () => { const all = [0, 1, 2].map((i) => { const s = open(i); return s ? also(s) : s; }); if (all.includes(undefined) && left--) setTimeout(go, 120); };
  requestIdleCallback(go);
}

/** Do this for one thing after another, whenever there's nothing better to do. */
export function bitByBit<T>(list: T[], what: (x: T) => unknown): void {
  const go = () => { if (list.length) { what(list.shift()!); requestIdleCallback(go, { timeout: 400 }); } };
  requestIdleCallback(go, { timeout: 400 });
}

/** Pictures that were made at the very size they're shown in, so smaller copies of them are never needed. */
const exact = new WeakSet<Pic>();
export const madeToSize = (im: Pic): void => { exact.add(im); };
/** This picture won't be needed again. */
export function forget(im: Pic): void { for (const s of studios) { const x = s?.prints.get(im); if (x) { s!.gl.deleteTexture(x); s!.prints.delete(im); } } }
export const sourceOf = (im: Pic): Pic | ImageBitmap => unpacked.get(im) ?? im;
function printOf({ gl, prints }: Studio, im: Pic): WebGLTexture {
  const had = prints.get(im); if (had) return had;
  const x = gl.createTexture()!, whole = exact.has(im);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceOf(im)); if (!whole) gl.generateMipmap(gl.TEXTURE_2D);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, whole ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  prints.set(im, x); return x;
}

/** One canvas on a card. `w` and `h` are how many pixels its picture has. `paint` says no while it's still waiting for something. A `fixed` one looks the same all the time, so it's painted on its own canvas, and again only when it has changed size. */
export interface Layer { cv: HTMLCanvasElement; w: number; h: number; fixed: boolean; paint(c: Brush, t: number): boolean; /** Which sheet it's drawn on, and how much of that it takes. */ sheet: number; part: [number, number]; hand: ImageBitmapRenderingContext | null }
export interface Actor { layers: Layer[]; /** Whether it ever moves. */ moves: boolean; lag: number; stale: boolean; card: HTMLElement | null; listed: boolean; seen: boolean }
export const layer = (paint: Layer['paint'], fixed = false): Layer => { const cv = h('canvas'); return { cv, w: 1, h: 1, fixed, paint, sheet: 0, part: [1, 1], hand: fixed || !able() ? null : cv.getContext('bitmaprenderer') }; };
/** Give a canvas its place, in parts of what it lies in: left, top, width and height. The picture is `w` by `h` pixels. */
export function place(l: Layer, w: number, tall: number, [x, y, wide, high]: readonly [number, number, number, number]): void {
  l.w = Math.max(1, Math.round(w)); l.h = Math.max(1, Math.round(tall)); l.part = [l.w, l.h];
  let sw = l.w, sh = l.h;
  if (l.hand) {
    l.sheet = SHEETS.findIndex(([a, b]) => l.w <= a && l.h <= b);
    if (l.sheet < 0) { l.sheet = SHEETS.length - 1; const k = Math.min(SHEETS[l.sheet][0] / l.w, SHEETS[l.sheet][1] / l.h); l.part = [Math.floor(l.w * k), Math.floor(l.h * k)]; }
    [sw, sh] = SHEETS[l.sheet];
  }
  // The picture lies in the bottom right corner of its sheet. The rest is empty, and on that side it never makes a list longer.
  const kx = sw / l.part[0], ky = sh / l.part[1];
  if (l.cv.width !== sw || l.cv.height !== sh) { l.cv.width = sw; l.cv.height = sh; }
  l.cv.style.cssText = `left:${(x - wide * (kx - 1)) * 100}%;top:${(y - high * (ky - 1)) * 100}%;width:${wide * kx * 100}%;height:${high * ky * 100}%`;
}

const easel = new Easel();
/** Draw all of these as they are at this moment. */
export function render(list: Actor[], now: number): void {
  const todo: { l: Layer; jobs: Job[] }[][] = SHEETS.map(() => []);
  easel.wipe();
  for (const a of list) {
    const t = clock(a, now) - a.lag; let done = true;
    for (const l of a.layers) {
      if (l.fixed && !a.stale) continue;
      if (l.hand) {
        // Until its sheet is ready it stays on the list, and is asked about again with the next frame.
        const s = open(l.sheet); if (s === undefined) { done = false; continue; }
        easel.studio = s; const jobs = easel.begin(l); if (l.paint(easel, t)) todo[l.sheet].push({ l, jobs }); else done = false;
        continue;
      }
      const c = l.cv.getContext('2d')!;
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.imageSmoothingQuality = 'high'; c.clearRect(0, 0, l.w, l.h);
      done = l.paint(c, t) && done;
    }
    if (done) a.stale = false;
  }
  todo.forEach((some, i) => { const s = some.length ? open(i) : null; if (s) draw(s, some); });
}
function draw(s: Studio, all: { l: Layer; jobs: Job[] }[]): void {
  const { gl, sheet, below } = s; let ready = false;
  gl.bindBuffer(gl.ARRAY_BUFFER, s.pieces); gl.bufferData(gl.ARRAY_BUFFER, easel.data.subarray(0, easel.count * EACH), gl.STREAM_DRAW);
  for (const { l, jobs } of all) {
    const [w, tall] = l.part; let on = 0;
    gl.viewport(sheet.width - w, 0, w, tall); gl.clear(gl.COLOR_BUFFER_BIT);
    for (const j of jobs) {
      if (j.shadow !== on) { gl.bindFramebuffer(gl.FRAMEBUFFER, j.shadow ? below.frame : null); if (j.shadow) gl.clear(gl.COLOR_BUFFER_BIT); on = j.shadow; }
      gl.blendFunc(j.op === 'destination-in' ? gl.ZERO : gl.ONE, j.op === 'destination-in' ? gl.SRC_ALPHA : j.op === 'lighter' ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
      if (j.run) { j.run(s); ready = false; continue; }
      const prints = j.pics.map((p) => (p ? printOf(s, p) : below.print));
      if (!ready) { gl.useProgram(s.lay); gl.bindVertexArray(s.vao); gl.bindBuffer(gl.ARRAY_BUFFER, s.pieces); for (let i = 0; i < HANDS; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, s.blank); } ready = true; }
      gl.uniform2f(s.size, l.w, l.h);
      prints.forEach((p, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, p); });
      for (let i = 0; i < 3; i++) gl.vertexAttribPointer(i, 4, gl.FLOAT, false, EACH * 4, (j.first * EACH + i * 4) * 4);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, j.count);
      // Nothing may be drawn on the sheet of shadows while it's in one of the hands.
      j.pics.forEach((p, i) => { if (!p) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, s.blank); } });
    }
    l.hand!.transferFromImageBitmap(sheet.transferToImageBitmap());
  }
}

// ---- keeping them going ---------------------------------------------------------------------------

const shown = new Set<Actor>();
/** With less motion, everything stands at the same moment, in seconds. A card that's drawn anew looks the way it did. */
const MOMENT = 60;
const paused = (a: Actor) => calm.matches && !a.card?.matches('.detail .card');
/** What time it is for a card. */
export const clock = (a: Actor, now = performance.now()): number => (paused(a) ? MOMENT : now / 1000);
/** In a long list only the card you point at moves. With less motion, only the one in the info window does. */
export const resting = (a: Actor) => !a.moves || paused(a) || (a.listed && !a.card!.matches(':hover, :focus-visible'));
let frame = 0, before = 0;
function tick(now: number): void {
  frame = 0;
  // Fast screens don't need every frame.
  if (now - before < 1000 / 125) { frame = requestAnimationFrame(tick); return; }
  const dt = (now - before) / 1000, go: Actor[] = []; let more = false;
  before = now;
  for (const a of shown) {
    if (!a.layers[0].cv.isConnected) { shown.delete(a); continue; }
    more ||= a.stale || a.moves;
    // Something that was still picks up where it stopped.
    if (resting(a)) { if (!paused(a)) a.lag += dt; if (!a.stale) continue; }
    if (a.seen) go.push(a);
  }
  if (go.length) render(go, now);
  if (more) frame = requestAnimationFrame(tick);
}
export function stir(): void { if (!frame && shown.size) { before = performance.now(); frame = requestAnimationFrame(tick); } }
/** Whoever `which` picks has to be drawn again, even if it keeps still. */
export function refresh(which: (a: Actor) => boolean = () => true): void { for (const a of shown) if (which(a)) a.stale = true; stir(); }

const actors = new WeakMap<Element, { a: Actor; fit: (r: DOMRectReadOnly) => void }>();
/** Finds out how large everything is, and when it comes and goes. It runs before the screen is drawn, so a card never appears without its border. */
const sizes = new ResizeObserver((list) => {
  const fresh: Actor[] = [];
  for (const { target, contentRect: r } of list) {
    const { a, fit } = actors.get(target)!;
    if (!r.width || !target.isConnected) { shown.delete(a); continue; }
    a.card = target.closest<HTMLElement>('.card, .look'); a.stale = true;
    fit(r);
    if (!shown.has(a)) { shown.add(a); eyes.observe(target); }
    fresh.push(a);
  }
  if (fresh.length) render(fresh, performance.now());
  stir();
});
const eyes = new IntersectionObserver((list) => { for (const { target, isIntersecting } of list) actors.get(target)!.a.seen = isIntersecting; stir(); }, { rootMargin: '80px' });
/** Keep this going for as long as `el` is on screen. `fit` gives its canvases their size whenever that changes, and says whether it's in a long list. */
export function enter(el: HTMLElement, a: Actor, fit: (r: DOMRectReadOnly) => void): void { actors.set(el, { a, fit }); sizes.observe(el); }
/** Two cards with the same look don't move as one. */
export const headStart = (whose: string, parts = 1) => -([...whose].reduce((n, x) => (n * 31 + x.charCodeAt(0)) % 977, 7) / parts);
