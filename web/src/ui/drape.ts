import { h, sleep } from './dom';
import { built, program } from './stage';

// Curtains. The rings are pulled along a rail, and the cloth hangs from them like a chain: the hem comes along later, swings past and settles.
// The less room the cloth has, the deeper its folds. It's the painted silk of the rooms (or a sheet of it for the big curtain), only folded and lit.

const LINKS = 12;
/** How wide each half is when it's closed, as a part of the whole. They overlap a little in the middle. */
const HALF = 0.51;
/** Which part of the picture is cloth, from the braided edge to the wall, and how many folds it falls into. */
const CLOTHS = { curtain: { from: 6 / 480, to: 462 / 480, folds: 6, rail: true }, 'curtain-big': { from: 0.004, to: 0.996, folds: 8, rail: false } };
type Cloth = keyof typeof CLOTHS;

const FLAT = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }`;
const PAINT = `#version 300 es
precision highp float;
uniform sampler2D pic; uniform vec2 size, wall, stir, span; uniform float edge[${2 * (LINKS + 1)}], folds, rail, bar, t; out vec4 ink;
/** How far a half reaches at this height, as a smooth line through its links. */
float lead(int i, float y) {
  float r = clamp(y, 0., .9999) * ${LINKS}., f = fract(r); int k = int(r), o = i * ${LINKS + 1};
  float a = edge[o + max(k - 1, 0)], b = edge[o + k], c = edge[o + k + 1], d = edge[o + min(k + 2, ${LINKS})];
  return b + .5 * f * (c - a + f * (2. * a - 5. * b + 4. * c - d + f * (3. * (b - c) + d - a)));
}
/** The painted rail, the rings and the silk stand out from the dark between them. */
float bright(vec3 c) { return smoothstep(.17, .26, max(c.r, max(c.g, c.b))); }
void hang(int i, vec2 p) {
  float q = (i == 0 ? p.x : 1. - p.x) / ${HALF}, to = lead(i, p.y), w = max(to - wall[i], .02), u = clamp((q - wall[i]) / w, 0., 1.), row = p.y * 334.;
  // The edge throws a shadow on whatever is behind it.
  ink = mix(ink, vec4(0., 0., 0., 1.), .5 * exp(-max(q - to, 0.) / .1) * smoothstep(-.12, .15, to) * mix(1., smoothstep(30., 70., row), rail));
  float deep = sqrt(clamp(1. - w * w, 0., 1.)), turn = 6.2831853 * (u * folds + .3 * sin(u * 8.2 + float(i) * 2.4) + .1 * sin(p.y * 3. + u * 13.)), cloth = mix(1., smoothstep(40., 90., row), rail);
  // Folds that stay with the cloth, and ripples that run through it while it moves.
  float slope = 1.5 * deep * cos(turn) + .5 * stir[i] * smoothstep(0., .5, p.y) * cos(u * folds * 3.1 - t * 9. + p.y * 4.);
  vec3 n = normalize(vec3(i == 0 ? -slope : slope, 0., 1.)), light = normalize(vec3(-.4, -.35, .85));
  vec3 silk = texture(pic, vec2(mix(span.x, span.y, clamp(1. - u + .012 * deep * cos(turn), 0., 1.)), p.y)).rgb;
  float lit = max(dot(n, light), 0.) / light.z, valley = 1. - .6 * deep * pow(.5 - .5 * sin(turn), 1.5), sheen = deep * pow(max(dot(n, normalize(light + vec3(0., 0., 1.))), 0.), 26.);
  vec3 col = silk * mix(1., mix(1., lit, .85) * valley + .35 * sheen, cloth);
  if (rail < .5) col = mix(col * (1. - .2 * smoothstep(.3, 0., u) - .3 * smoothstep(.9, 1., u)), vec3(.024, .016, .063), .6 * smoothstep(.6, 1., p.y));
  // As it's drawn back you begin to see past the rings, on both sides alike.
  float gap = rail * (1. - smoothstep(80., 90., row)) * (1. - bright(silk)) * smoothstep(1., .72, .5 * (edge[0] - wall.x + edge[${LINKS + 1}] - wall.y)), a = clamp((to - q) * size.x * ${HALF} + .5, 0., 1.) * (1. - gap);
  ink = vec4(col * a, a) + ink * (1. - a);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size;
  ink = vec4(0.);
  if (rail > .5 && p.y < .06) { float x = abs(fract(p.x * 3.2) * 2. - 1.); vec3 c = texture(pic, vec2(mix(256., 334., x) / 480., p.y)).rgb; float a = bright(c) * bar; ink = vec4(c * a, a); }
  hang(0, p); hang(1, p);
}`;

interface Loom { sheet: HTMLCanvasElement; gl: WebGL2RenderingContext; at: Record<string, WebGLUniformLocation | null>; prints: Map<Cloth, WebGLTexture> }
let loom: Loom | null | undefined, strung: { sheet: HTMLCanvasElement; gl: WebGL2RenderingContext; prog: WebGLProgram } | null | undefined;
/** Lay out the hidden sheet the folds are worked out on. Null if this computer can't: then the cloth is only pushed together. */
function string() {
  if (strung !== undefined) return strung;
  const sheet = h('canvas'), gl = sheet.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true });
  return (strung = gl && { sheet, gl, prog: program(gl, FLAT, PAINT) });
}
/** A curtain that has to move can't wait for it. With `soon` it gives undefined as long as it isn't ready. */
function open(soon = false): Loom | null | undefined {
  if (loom !== undefined) return loom;
  const it = string(); if (!it) return (loom = null);
  const { sheet, gl, prog } = it, works = built(gl, prog, 'Curtains', !soon);
  if (works === undefined) return undefined;
  if (!works) return (loom = null);
  gl.useProgram(prog);
  const at = Object.fromEntries(['pic', 'size', 'wall', 'stir', 'span', 'edge', 'folds', 'rail', 'bar', 't'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  // The graphics card can be taken away, for instance when the computer wakes up. The next curtain starts on a new sheet.
  sheet.addEventListener('webglcontextlost', () => { if (loom?.sheet === sheet) loom = strung = undefined; });
  return (loom = { sheet, gl, at, prints: new Map() });
}
const pictures = new Map<Cloth, HTMLImageElement>();
/** Fetches a cloth, so it's there when it's needed. */
function weave(kind: Cloth): Promise<void> {
  let img = pictures.get(kind);
  if (!img) { img = new Image(); img.src = `./ui/${kind}.webp`; pictures.set(kind, img); }
  return img.decode().catch(() => {});
}
function print(l: Loom, kind: Cloth): WebGLTexture {
  let x = l.prints.get(kind);
  if (x) return x;
  const { gl } = l, sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  x = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pictures.get(kind)!); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  // Cloth that's pushed together is squeezed in one direction only.
  if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(sharp.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number));
  l.prints.set(kind, x);
  return x;
}

/** One half: how far each link reaches from its own side (1 is closed), how fast it goes, and where the cloth begins. */
export interface Half { x: number[]; v: number[]; wall: number; speed: number }
/** Where the rings are and where the cloth begins, `k` of the way through being drawn back. Out at the side it's bunched up, and then it's gone. */
const AWAY = -0.14, BUNCH = 0.2;
export const half = (closed: boolean): Half => ({ x: Array(LINKS + 1).fill(closed ? 1 : AWAY), v: Array(LINKS + 1).fill(0), wall: closed ? 0 : AWAY - BUNCH, speed: 0 });
const soft = (k: number) => { const x = Math.max(0, Math.min(1, k)); return x * x * (3 - 2 * x); };
/** How heavy the cloth is, how much the air holds it back, and how stiff it is. One unit of time is one pull. */
const WEIGHT = 27, AIR = 4.2, STIFF = 0.02, STEP = 0.004;
/** Move a half on to `time`, where a pull goes from 0 to 1. */
export function hang(c: Half, away: boolean, time: number): void {
  const k = soft(away ? time : 1 - time), top = 1 + (AWAY - 1) * k, { x, v } = c;
  c.speed = Math.abs(top - x[0]) / STEP; v[0] = (top - x[0]) / STEP; x[0] = top; c.wall = (AWAY - BUNCH) * soft((k - 0.45) / 0.55);
  for (let i = 1; i <= LINKS; i++) {
    const last = i === LINKS, up = x[i - 1] - x[i], down = last ? 0 : x[i] - x[i + 1];
    const pull = last ? WEIGHT * LINKS * up : WEIGHT * LINKS * LINKS * ((1 - (i - 0.5) / LINKS) * up - (1 - (i + 0.5) / LINKS) * down);
    // Where the halves overlap, each holds the other back.
    const lean = !away && x[i] > 1 ? 90 * (x[i] - 1) + 9 * v[i] : 0;
    v[i] += STEP * (pull - lean - AIR * v[i] + STIFF * LINKS * LINKS * (v[i - 1] - v[i] + (last ? 0 : v[i + 1] - v[i])));
  }
  for (let i = 1; i <= LINKS; i++) {
    const before = x[i];
    x[i] += STEP * v[i];
    // The halves lean on each other once they've met, so no gap opens again.
    if (!away && before >= 1 && x[i] < 1) { x[i] = 1; v[i] = 0; }
  }
}

/** Has both cloths and the graphics card ready before the first curtain moves, so that one doesn't stutter either. */
export async function readyDrapes(): Promise<void> {
  for (const kind of Object.keys(CLOTHS) as Cloth[]) {
    await weave(kind);
    let l = open(true); for (let i = 0; l === undefined && i < 100; i++) { await sleep(100); l = open(true); }
    if (!l) return;
    print(l, kind); l.gl.viewport(0, 0, 1, 1); l.gl.drawArrays(l.gl.TRIANGLES, 0, 3);
  }
}

export interface Drape { draw(away: boolean, ms: number): Promise<void> }
/** A curtain in front of everything in `host`, as large as that. It's drawn `away` from the middle, or shut from out of sight at the sides. Once it's shut it stays there. */
export function drape(host: HTMLElement, kind: Cloth): Drape {
  const cv = h('canvas', { 'aria-hidden': 'true' }), c = cv.getContext('2d')!, halves = [half(true), half(true)], { from, to, folds, rail } = CLOTHS[kind];
  let turn = 0, clock = 0;
  function paint(bar: number): void {
    const l = open(), { width: w, height: tall } = cv, img = pictures.get(kind);
    if (!img?.naturalWidth) return;
    c.clearRect(0, 0, w, tall);
    if (!l) {
      halves.forEach((x, i) => { c.save(); if (!i) { c.translate(w, 0); c.scale(-1, 1); } const a = w * (1 - HALF * x.x[0]), b = w * (1 - HALF * x.wall); c.drawImage(img, img.naturalWidth * from, 0, img.naturalWidth * (to - from), img.naturalHeight, a, 0, b - a, tall); c.restore(); });
      return;
    }
    const { gl, at, sheet } = l;
    if (sheet.width < w || sheet.height < tall) { sheet.width = Math.max(w, sheet.width); sheet.height = Math.max(tall, sheet.height); }
    gl.bindTexture(gl.TEXTURE_2D, print(l, kind));
    gl.viewport(0, 0, w, tall); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, w, tall);
    gl.uniform2f(at.size, w, tall); gl.uniform2f(at.span, from, to); gl.uniform1fv(at.edge, halves.flatMap((x) => x.x)); gl.uniform2f(at.wall, halves[0].wall, halves[1].wall);
    gl.uniform2f(at.stir, Math.min(1, halves[0].speed / 1.7), Math.min(1, halves[1].speed / 1.7)); gl.uniform1f(at.folds, folds); gl.uniform1f(at.rail, rail ? 1 : 0); gl.uniform1f(at.bar, bar); gl.uniform1f(at.t, clock);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    c.drawImage(sheet, 0, sheet.height - tall, w, tall, 0, 0, w, tall);
  }
  async function draw(away: boolean, ms: number): Promise<void> {
    const me = ++turn;
    await Promise.race([weave(kind), sleep(400)]);
    if (me !== turn) return;
    const fine = Math.min(devicePixelRatio || 1, 1.5);
    cv.width = Math.max(1, Math.round(host.clientWidth * fine)); cv.height = Math.max(1, Math.round(host.clientHeight * fine));
    // One hand is always a little quicker than the other. The pull is over before the hem has come to rest.
    const pull = ms * (away ? 0.98 : 0.8), late = [0, 0.05];
    let time = 0, due = 0, before = performance.now();
    halves.forEach((x) => Object.assign(x, half(away)));
    const over = () => (away ? halves.every((x) => Math.max(...x.x) < 0) : time > 1.05 && halves.every((x) => Math.min(...x.x) >= 1 && Math.max(...x.x) < 1.01 && Math.max(...x.v.map(Math.abs)) < 0.12));
    const bar = () => (away ? 1 - soft((time - 0.75) / 0.4) : soft(time / 0.25));
    paint(away ? 1 : 0);
    if (!cv.isConnected) host.append(cv);
    const moving = new Promise<void>((done) => {
      const tick = (now: number) => {
        if (me !== turn || !cv.isConnected) { done(); return; }
        // After a hiccup it goes on where it was instead of jumping.
        const dt = Math.min(40, Math.max(0, now - before)) / pull; before = now; clock += (dt * pull) / 1000;
        due += dt;
        for (; time < due; time += STEP) halves.forEach((x, i) => hang(x, away, time - late[i]));
        paint(bar());
        if (over() || time > 1.7) done(); else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    // A hidden window gets no frames, and the match has to go on.
    await Promise.race([moving, sleep(ms * 2 + 500)]);
    if (me !== turn) return;
    if (away) cv.remove(); else { halves.forEach((x) => Object.assign(x, half(true))); paint(1); }
  }
  return { draw };
}
