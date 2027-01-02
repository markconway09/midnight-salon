import type { GameEvent } from '../../engine/types';
import { bare, type BandOf, type BitOf, bow, bump, CH, CW, dice, in2, type Lava, type Look, mix, out3, type Piece, type Print, type Pt, seg, smooth, type Tone } from './stage';

// What every animation works with: copies of the cards that take part, what happens to each of them and when, and the things they have in common.

export const GOOD: Tone = [0.57, 0.94, 0.69], BAD: Tone = [1, 0.5, 0.4], WARM: Tone = [1, 0.84, 0.47];

/** Where a card is, how large it is next to one on the table, and how far it's turned. */
export interface Place { x: number; y: number; b: number; r: number }
/** A card that takes part. Everything of a Look starts fresh in every frame, with the card at home. */
export interface Copy extends Look {
  uid: number; id: string; z: number; gone: boolean;
  /** There's no card to see here, only a place, such as the lost pile. */
  ghost: boolean;
  /** Its picture now, and the one it had before the last thing happened to it. */
  now: Print; old: Print;
  /** It shows its other side on the way: from face up to face down, or the other way round. */
  turns: boolean;
  was: Place; to: Place;
  /** Since when it belongs somewhere else. A `free` one is taken there by the animation, and the others make their own way. */
  moved: number; free: boolean;
  hx: number; hy: number;
  /** Its size on the table. */
  bw: number; bh: number;
  front: HTMLElement | null; el: HTMLElement | null; worn: string;
  /** Another animation, or the game itself, has taken this card over. */
  taken: boolean; since: number;
}
/** What an event does to a card: its Power changes, it goes for good, it goes somewhere else, it arrives, it turns into something, or something else. `call` is only announced: the match shows it afterwards. */
export type Kind = 'power' | 'gone' | 'go' | 'come' | 'turn' | 'state' | 'place' | 'note' | 'call';
export interface Hit { e: GameEvent; c: Copy; kind: Kind; at: number; /** When it sets off, if that's later than when it's out of the match. */ go?: number; n: number; good: boolean; self: boolean; done: boolean; /** About where the card is going. */ aim: Pt; /** What it hangs in or lies on, for rooms and candles. */ box?: number[]; /** The card this one is a copy of, if it can be seen where that is. */ from?: Copy }

export interface Scene {
  t: number; W: number; H: number;
  me: Copy; hits: Hit[]; near: Copy[]; extra: Copy[];
  /** The sign of the room that does it. `me` is then only a spot in the middle of it. */
  sign?: Copy;
  /** The room it happens in, as left, top, right, bottom. */
  room: number[];
  /** All three rooms, in the same way, each with its sign and both of its rows. */
  bays: number[][];
  /** Cards that are about to come out of this one, but aren't in the match yet. They're only seen if the animation draws them. */
  loose: Copy[];
  lost: Pt; deck: Pt;
  /** How bright the table stays, and how far the blow pushes it. */
  dim: number; jar: Pt;
  /** When the match can go on, and when everything has settled. */
  free: number; end: number;
  over(z: number, draw: () => void): void;
  band(pts: Pt[], wide: number | ((u: number) => number), o: BandOf): void;
  bit(t: WebGLTexture, x: number, y: number, w: number, tall: number, o?: BitOf): void;
  fill(tone: Tone, alpha: number, add?: boolean): void;
  rings(src: Pt, far: number[], tone: Tone, alpha: number): void;
  lava(o: Lava): void;
  pic(k: Piece | string): WebGLTexture;
  pal(id: string): WebGLTexture;
  /** A number in place of a card's Power, while it isn't decided. */
  roll(c: Copy, n: number): void;
}
export interface Act {
  /** The events this is for, what else may happen in it, and what it leads up to without showing it. */
  main: string; also?: string; calls?: string;
  /** Whether the cards around take part too: those in the room it happens in. */
  near?: boolean;
  /** Whether it has a moment of its own for Power that changes before the main thing. Otherwise that’s painted on first. */
  early?: boolean;
  /** What follows from it by itself, such as a Sketch that's banished once it's used. */
  then?: string;
  plan(s: Scene): void;
  run(s: Scene): void;
}

/** A whole painting, without a frame. */
export const bareOf = bare;
export const of = (s: Scene, ...kinds: Kind[]) => s.hits.filter((h) => kinds.includes(h.kind));
/** The time between one target and the next: `most`, or less when there are many. */
export const gap = (n: number, most: number, all: number) => (n > 1 ? Math.min(most, all / (n - 1)) : 0);
export const timed = (hits: Hit[], from: number, each: number) => { hits.forEach((h, i) => { h.at = from + i * each; }); return from + Math.max(0, hits.length - 1) * each; };
export const home = (c: Copy, dx = 0, dy = 0): Pt => [c.hx + dx * c.w, c.hy + dy * c.h];
export const size = (c: Copy) => c.w / CW;

/** Put a card somewhere on its way from where it was to where it belongs. */
export function put(c: Copy, k: number): void { const b = mix(c.was.b, c.to.b, k); c.free = true; c.x = mix(c.was.x, c.to.x, k); c.y = mix(c.was.y, c.to.y, k); c.rot = mix(c.was.r, c.to.r, k); c.w = c.bw * b; c.h = c.bh * b; }
/** Show the other side halfway. `k` is how far it has turned. */
export function flip(c: Copy, k: number): void { if (!c.turns) return; c.sx *= Math.max(0.03, Math.abs(Math.cos(Math.PI * k))); if (k < 0.5) c.face = c.old; }
/** The plain way for a card to get somewhere: lifted off, over, and hung up. Says how far it has got. */
export function journey(s: Scene, h: Hit, long = 0.62, up = 70): number {
  const c = h.c; if (!h.done) { if (h.kind === 'come') c.gone = true; return 0; }
  const t0 = h.go ?? h.at, k = seg(s.t, t0, t0 + long), e = smooth(k), arch = Math.sin(e * Math.PI), far = Math.hypot(c.to.x - c.was.x, c.to.y - c.was.y);
  put(c, e); flip(c, seg(k, 0.15, 0.85)); c.y -= Math.min(up, far * 0.3) * arch; c.scl *= 1 + 0.12 * arch; if (k < 1) c.z = 30; if (h.kind === 'come') c.alpha *= seg(k, 0, 0.12); return k;
}

/** The card that does it lifts off the wall a little. */
export function lift(s: Scene, c: Copy, a = 0, b = 0.7): void { const k = bump(s.t, a, a + 0.16, b); c.scl *= 1 + 0.07 * k; c.lit = Math.max(c.lit, 0.35 * k); if (k > 0) { c.glow = Math.max(c.glow, 0.75 * k); c.halo = WARM; c.z = Math.max(c.z, 20); } }
export function jolt(s: Scene, c: Copy, t0: number, much = 9, long = 0.4): void { const k = 1 - seg(s.t, t0, t0 + long), m = much * size(c); if (s.t > t0 && k > 0) { c.x += Math.sin(s.t * 71) * m * k * k; c.rot += Math.sin(s.t * 53) * 0.03 * k * k * (much / 9); } }
export const orb = (s: Scene, x: number, y: number, r: number, tint: Tone, alpha = 1) => s.bit(s.pic('glow'), x, y, r * 2, r * 2, { add: 1, tint, alpha });
/** What happened to a card shows round its frame: green for good, red for bad. */
export function hit(s: Scene, h: Hit, tone = h.good ? GOOD : BAD): void {
  const t = s.t - h.at, c = h.c; if (t < 0) return; const g = t < 0.1 ? t / 0.1 : 1 - smooth(seg(t, 0.3, 0.85)); if (g <= 0) return;
  if (c.ghost) s.over(34, () => orb(s, c.hx, c.hy, 40 + 0.5 * c.w, tone.map((v) => v * 0.5), g)); else { c.glow = Math.max(c.glow, g); c.halo = tone; }
}
export function shine(c: Copy, k: number, tone = WARM): void { if (k > 0) { c.glow = Math.max(c.glow, k); c.halo = tone; } }

/** A stroke of a card's own paint, from it to another one. */
export function stroke(s: Scene, from: Pt, to: Pt, t0: number, tex: WebGLTexture, wide = 21, k = 0.22): void {
  const t = s.t - t0; if (t < 0 || t > 0.9) return; const far = Math.hypot(to[0] - from[0], to[1] - from[1]); if (far < 40) return;
  const pts = bow(from, to, (to[0] >= from[0] ? 1 : -1) * k * Math.min(1, 520 / far)); s.over(30, () => s.band(pts, (u) => wide * Math.min(1, 0.72 + u * 2.4) * (1 - 0.34 * Math.max(0, (u - 0.45) / 0.55) ** 1.5), { style: 0, tex, head: out3(seg(t, 0, 0.32)) * 1.001, alpha: 1 - seg(t, 0.56, 0.9), seed: t0 + to[0] / 999 }));
}
/** A card changes its own Power: its own colours well up from the bottom and glow, or drain out of it. */
export function well(s: Scene, c: Copy, t0: number, up = true): void {
  const t = s.t - t0; if (t < 0 || t > 1.45) return; c.mode = 35; c.at = [up ? 1 : 0, 0]; c.seed = 0.3; c.p = up ? 1 - (1 - seg(t, 0, 0.85)) ** 1.7 : smooth(seg(t, 0, 0.9)); c.q = t < 0.3 ? smooth(seg(t, 0, 0.3)) : 1 - smooth(seg(t, 0.85, 1.45)); c.scl *= 1 + (up ? 0.055 : -0.035) * bump(t, 0, 0.75, 1.4); c.z = Math.max(c.z, 22);
}
/** Fire leaps from one place to another: a few tongues that run ahead of each other, each with its own way. */
export function tongues(s: Scene, a: Pt, z: Pt, t0: number, key = 0, m = 1): void {
  const dir = z[0] >= a[0] ? 1 : -1;
  for (let i = 0; i < 6; i++) {
    const p = (n: number) => dice(i, n, 131 + key), b = t0 + i * 0.06, head = seg(s.t, b, b + 0.5) ** 0.8, tail = in2(seg(s.t, b + 0.3, b + 0.85)); if (head <= 0 || tail >= 1) continue;
    const big = Math.min(1, 0.25 + head * 1.1), pts = wave([a[0] + (p(1) - 0.5) * 80 * m, a[1] + (p(2) - 0.5) * 60 * m], [z[0] + (p(3) - 0.5) * 90 * m, z[1] + (p(4) - 0.5) * 190 * m], (0.42 - i * 0.13) * dir, 44, 14, s.t * 2.4, i * 1.7 + key);
    s.over(31, () => { s.band(pts, 120 * m * big, { style: 3, tone: [0.3, 0.09, 0.01], head: Math.min(1, head + 0.06), tail, alpha: 0.45 }); s.band(pts, (u) => (26 + 34 * Math.sin(Math.min(1, u * 1.15) * 2.8)) * m * big, { style: 10, head: Math.min(1, head * 1.15), tail: tail * 0.96, seed: i * 0.27 + key * 0.13 }); });
  }
}
/** A place in a card's painting, from 0 to 1, wherever the card is at that moment. */
export const inside = (c: Copy, u: number, v: number): Pt => { const [ax, ay, aw, ah] = c.now.art, x = (ax + u * aw - 0.5) * c.w * c.scl * c.sx, y = (ay + v * ah - 0.5) * c.h * c.scl * c.sy, ca = Math.cos(c.rot), sa = Math.sin(c.rot); return [c.x + x * ca - y * sa, c.y + x * sa + y * ca]; };
/** A piece of a card's painting, by its left, top, right and bottom there, drawn in its own place or turned and enlarged round a point of it. */
export function piece(s: Scene, c: Copy, tex: WebGLTexture, [u0, v0, u1, v1]: number[], { k = 1, pivot = [0.5, 0.5], rot = 0, dx = 0, dy = 0, ...o }: BitOf & { k?: number; pivot?: number[]; dx?: number; dy?: number } = {}): void {
  const p = inside(c, pivot[0], pivot[1]), m = inside(c, (u0 + u1) / 2, (v0 + v1) / 2), x = (m[0] - p[0]) * k, y = (m[1] - p[1]) * k, ca = Math.cos(rot), sa = Math.sin(rot), [, , aw, ah] = c.now.art;
  s.bit(tex, p[0] + x * ca - y * sa + dx, p[1] + x * sa + y * ca + dy, (u1 - u0) * aw * c.w * c.scl * k, (v1 - v0) * ah * c.h * c.scl * k, { rot: c.rot + rot, ...o });
}
export const line = (a: Pt, b: Pt, n = 2): Pt[] => Array.from({ length: n }, (_, i): Pt => [mix(a[0], b[0], i / (n - 1)), mix(a[1], b[1], i / (n - 1))]);
/** Whatever an animation has no way of its own for. */
export function also(s: Scene, h: Hit): void {
  if (h.kind === 'note' || h.kind === 'call') return;
  if (h.kind === 'go' || h.kind === 'come') { const k = journey(s, h); if (k >= 1) shine(h.c, bump(s.t, h.at + 0.6, h.at + 0.72, h.at + 1.15)); return; }
  if (h.kind === 'gone') { const c = h.c, k = seg(s.t, h.at, h.at + 0.5); c.face = c.old; c.alpha *= 1 - k; c.shade = k; return; }
  if (h.self) well(s, h.c, h.at - 0.6, h.good); else stroke(s, home(s.me), home(h.c), h.at - 0.22, s.pal(s.me.id));
  hit(s, h, h.kind === 'power' || h.e.t === 'cost' ? undefined : WARM); if (h.kind === 'power' && !h.good) jolt(s, h.c, h.at, 5);
}
/** Times for those, one after the other, once the rest is over. */
export const later = (s: Scene, done: Hit[], t: number): number => { const rest = s.hits.filter((h) => !done.includes(h) && h.kind !== 'note'); return rest.length ? timed(rest, t, gap(rest.length, 0.2, 0.8)) : t; };

// ---- loose things ----------------------------------------------------------------------------------
export const wave = (a: Pt, z: Pt, k: number, n: number, much: number, t: number, key: number): Pt[] => bow(a, z, k, n).map(([x, y], j) => { const e = Math.sin((j / n) * Math.PI); return [x + much * Math.sin(j * 0.23 + t * 3 + key * 2) * e, y + much * 0.8 * Math.cos(j * 0.19 + key + t * 2.4) * e]; });
export interface Crumbs { fall?: number; side?: number; size?: number; tint?: Tone; long?: number; from?: Pt; spread?: Pt; cut?: boolean; up?: number; key?: number; z?: number }
/** Scraps that fly off a card and fall. With `cut` each is a bit of the painting in `tex`. */
export function crumbs(s: Scene, c: { x: number; y: number; w: number; h: number }, n: number, tex: WebGLTexture, t0: number, { fall = 300, side = 90, size: big = 14, tint = [1, 1, 1], long = 0.7, from = [0, 0], spread = [1, 1], cut = false, up = 40, key = 0, z = 33 }: Crumbs = {}): void {
  if (s.t < t0 || s.t > t0 + 0.2 + long * 1.4) return; const m = Math.max(0.35, c.w / CW), { x: cx, y: cy, w: cw, h: ch } = c;
  s.over(z, () => { for (let i = 0; i < n; i++) { const p = (k: number) => dice(i, k, key), f = (s.t - t0 - p(1) * 0.18) / (long * (0.7 + 0.6 * p(2))); if (f <= 0 || f >= 1) continue; const w = (4 + big * p(3) ** 1.6) * m, a = p(4) * 0.82, b = p(5) * 0.82; s.bit(tex, cx + (from[0] + (p(6) - 0.5) * spread[0]) * cw + (p(7) - 0.5) * side * 2 * f * m, cy + (from[1] + (p(8) - 0.5) * spread[1]) * ch + (fall * f * f - up * 4 * f * (1 - f)) * m, w, w * (0.6 + 0.4 * p(9)), { rag: 1, rot: f * 9 * (p(10) - 0.5), cut: cut ? [a, b, a + 0.13, b + 0.1] : [0, 0, 1, 1], tint, alpha: Math.min(1, f * 12) * (1 - f ** 3), seed: p(11) }); } });
}
/** Embers that rise and wander, cut from the ones you already see when a card burns. */
export function sparks(s: Scene, x: number, y: number, n: number, t0: number, long: number, { w = CW, h: tall = CH, rise = 170, key = 0, m = 1 } = {}): void {
  if (s.t < t0 || s.t > t0 + long * 0.75 + 1.1) return;
  s.over(34, () => { for (let i = 0; i < n; i++) { const p = (k: number) => dice(i, k, key, 3), f = (s.t - t0 - p(1) * long * 0.75) / (0.5 + 0.5 * p(2)); if (f <= 0 || f >= 1) continue; const k = i % 13, z = (12 + 22 * p(3)) * m; s.bit(s.pic('embers'), x + (p(4) - 0.5) * w + 24 * m * Math.sin(f * 6 + i), y + (p(5) - 0.5) * tall - rise * m * f, z, z, { cut: [k / 13, 0, (k + 1) / 13, 1], alpha: Math.sin(f * Math.PI), add: 0.8 }); } });
}
const SAND = [0.78, 0.68, 0.52];
export function dust(s: Scene, x: number, y: number, n: number, t0: number, { wide = 90, long = 0.8, size: big = 110, much = 0.4, key = 0, back = 0, z = 27 } = {}): void {
  if (s.t < t0 || s.t > t0 + 0.12 + long * 1.2) return;
  s.over(z, () => { for (let i = 0; i < n; i++) { const p = (k: number) => dice(i, k, key, 41), f = (s.t - t0 - p(1) * 0.12) / (long * (0.7 + 0.5 * p(2))); if (f <= 0 || f >= 1) continue; const w = big * (0.45 + 1.1 * out3(f)) * (0.6 + 0.6 * p(3)), v = 0.8 + 0.3 * p(7); s.bit(s.pic('glow'), x + (p(4) - 0.5) * wide - back * out3(f) * (0.4 + p(6)), y - 34 * f * p(5), w, w * 0.7, { tint: SAND.map((c) => c * v), alpha: much * 1.5 * (1 - f) ** 1.3 }); } });
}
/** The blow is felt by everything that hangs on the wall. */
export function quake(s: Scene, t0: number, much: number): void { const k = 1 - seg(s.t, t0, t0 + 0.42); if (s.t > t0 && k > 0) { s.jar[0] += Math.sin((s.t - t0) * 83) * much * 0.5 * k * k; s.jar[1] += Math.sin((s.t - t0) * 61) * much * k * k; } }
/** Lightning from one place to another, with a few side branches. */
export function lightning(s: Scene, a: Pt, z: Pt, seed: number, on: number, forks: number): void {
  if (on <= 0) return;
  const jag = (p: Pt, q: Pt, n: number, much: number, key: number): Pt[] => { let pts: Pt[] = [p, q]; for (let r = 0; r < n; r++) { const next: Pt[] = [pts[0]]; for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], l = Math.hypot(x1 - x0, y1 - y0) || 1, o = (dice(key, r, i) - 0.5) * l * much; next.push([(x0 + x1) / 2 - ((y1 - y0) / l) * o, (y0 + y1) / 2 + ((x1 - x0) / l) * o], pts[i]); } pts = next; } return pts; };
  const main = jag(a, z, 5, 0.55, seed), draw = (pts: Pt[], w: number) => { s.band(pts, w * 17, { style: 3, tone: [0.2, 0.32, 0.7], alpha: on }); s.band(pts, w * 5.6, { style: 3, tone: [0.6, 0.78, 1], alpha: on }); s.band(pts, w * 2.3, { style: 3, tone: [1.4, 1.4, 1.4], alpha: on }); };
  draw(main, 3);
  for (let i = 0; i < forks; i++) { const j = 7 + Math.floor(dice(seed, i, 9) * 18), p = main[j], q = main[Math.min(main.length - 1, j + 4)], l = 70 + 120 * dice(seed, i, 8), an = Math.atan2(q[1] - p[1], q[0] - p[0]) + (dice(seed, i, 7) < 0.5 ? -1 : 1) * (0.45 + 0.5 * dice(seed, i, 6)); draw(jag(p, [p[0] + Math.cos(an) * l, p[1] + Math.sin(an) * l], 4, 0.6, seed + i * 7), 1.1); }
}
/** The look a card keeps, such as stone or ice, comes through from under the animation. */
export function become(s: Scene, c: Copy, t0: number, t1: number, shade = 0): void { c.face = c.old; const k = smooth(seg(s.t, t0, t1)); if (k >= 1) { c.face = c.now; c.mode = 0; } else if (k > 0) s.extra.push({ ...c, face: c.now, mode: 0, alpha: c.alpha * k, glow: 0, shade, z: c.z + 0.5 }); }
/** Stir a card into another one. The paint turns once all the way round, so that the new picture ends up the right way up. */
export function stir(s: Scene, c: Copy, t0: number, t1: number, tone: Tone): void {
  if (s.t >= t1) return; c.face = c.old; if (s.t <= t0) return;
  const k = seg(s.t, t0, t1); c.mode = 11; c.next = c.now; c.q = smooth(seg(k, 0, 0.3)) * (1 - smooth(seg(k, 0.66, 1))); c.p = smooth(seg(k, 0.2, 0.72)); c.at = [1 - smooth(seg(k, 0, 0.97)), 0]; c.tone = tone; c.scl *= 1 + 0.08 * c.q; c.z = Math.max(c.z, 24);
}
/** One blow: the painting holds still for a moment, cracked, and then flies apart. `push` is the way the blow went. */
export function smash(s: Scene, c: Copy, t0: number, hitAt: Pt, push: Pt, key = 0): void {
  const t = s.t - t0; if (t < 0) return; c.gone = true; const m = size(c), f = Math.max(0, t - 0.07), asp = CH / CW, cut = Array.from({ length: 8 }, (_, i): Pt => [((i + 0.7 * dice(i, 1, key)) / 5 + 0.1 * key) % 1, ((i + 0.7 * dice(i, 2, key)) / 8 + 0.07 * key) % 1]), bites = cut.flatMap(([a, b]) => [a, b, 0, key]), fade = 1 - seg(f, 0.62, 1.05); if (fade <= 0) return;
  for (let i = 0; i < 13; i++) {
    const inner = i < 5, j = inner ? i : i - 5, n = inner ? 5 : 8, a0 = cut[j][inner ? 0 : 1], a1 = cut[(j + 1) % n][inner ? 0 : 1], w = (a1 - a0 + 2) % 1, a = (a0 + w / 2) * Math.PI * 2, r = inner ? 0.17 : 0.46, u = Math.max(0.08, Math.min(0.92, hitAt[0] + Math.cos(a) * r)), v = Math.max(0.07, Math.min(0.93, hitAt[1] + (Math.sin(a) * r) / asp)), p = (k: number) => dice(i, k, key, 21);
    const near = inner ? 1.25 : 1, vx = (Math.cos(a) * (170 + 260 * p(1)) * near + push[0] * (150 + 200 * p(2))) * m, vy = (Math.sin(a) * (150 + 220 * p(3)) * near + push[1] * (150 + 200 * p(4)) - 130 * p(5)) * m, spin = (p(6) - 0.5) * 9, turn = (p(7) - 0.3) * 7, big = 1 + (inner ? 0.55 : 0.2) * p(8) * seg(f, 0, 0.5), sx = Math.cos(turn * f), sxx = Math.sign(sx || 1) * Math.max(0.12, Math.abs(sx)), rot = spin * f * 0.55;
    const lx = (u - 0.5) * c.w, ly = (v - 0.5) * c.h, apart = f > 0 ? 0 : 0.012, cx = c.hx + lx * (1 + apart) + vx * f, cy = c.hy + ly * (1 + apart) + vy * f + 950 * m * f * f, qx = lx * big * sxx, qy = ly * big, ca = Math.cos(rot), sa = Math.sin(rot);
    s.extra.push({ ...c, face: c.old, gone: false, mode: 30, q: i, at: hitAt, p: t < 0.07 ? 0.75 : 0.5 * (1 - seg(f, 0, 0.22)), bites, x: cx - (qx * ca - qy * sa), y: cy - (qx * sa + qy * ca), rot, scl: big, sx: sxx, alpha: fade, z: inner ? 29 : 28, shade: 0.35 * seg(f, 0.1, 0.8) * p(9) + (sx < 0 ? 0.45 : 0), glow: 0 });
  }
  const at = { x: c.hx + (hitAt[0] - 0.5) * c.w, y: c.hy + (hitAt[1] - 0.5) * c.h, w: c.w, h: c.h }; crumbs(s, at, 46, s.pic(c.id), t0 + 0.06, { spread: [0.5, 0.5], side: 330, fall: 330, up: 120, size: 15, cut: true, key: key + 30, long: 0.7 });
  s.over(31, () => { for (let i = 0; i < 10; i++) { const k = seg(s.t, t0 + 0.05, t0 + 0.75 + 0.2 * dice(i, 3, key)); if (k <= 0 || k >= 1) continue; const g = (i / 10) * 6.28 + dice(i, 4, key), w = (70 + 190 * out3(k)) * m; s.bit(s.pic('glow'), at.x + Math.cos(g) * 130 * m * out3(k), at.y + Math.sin(g) * 110 * m * out3(k), w * 1.3, w * 1.1, { tint: [0.66, 0.6, 0.53], alpha: 0.55 * (1 - k) ** 1.4 }); } });
}
/** One flash of a blade, straight across. */
export function slash(s: Scene, c: Copy, t0: number, dir: Pt = [0.85, -0.527]): void {
  const t = s.t - t0, [ux, uy] = dir; if (t <= -0.06 || t >= 0.34) return; const m = size(c), k = out3(seg(t, -0.06, 0.07)), far = 210 * m, pts = Array.from({ length: 30 }, (_, i): Pt => { const u = (i / 29) * 2 - 1; return [c.hx + ux * far * u - uy * 22 * m * (1 - u * u), c.hy + uy * far * u + ux * 22 * m * (1 - u * u)]; });
  s.over(40, () => { s.fill([1, 0.97, 0.9], 0.16 * (1 - seg(t, 0, 0.12)), true); s.band(pts, (u) => 17 * m * Math.sin(u * Math.PI) ** 1.4 * (1 - seg(t, 0.05, 0.34)), { style: 7, head: k, tail: seg(t, 0.06, 0.3) * 0.9 }); });
}
/** A painting that slides apart along a cut. */
export function parted(s: Scene, c: Copy, t0: number): void {
  const t = s.t - t0, m = size(c), ux = 0.85, uy = -0.527; if (t <= 0) return; c.gone = true;
  const part = in2(seg(t, 0.3, 1.25)), slip = out3(seg(t, 0.26, 0.5)) * 10 * m, fade = 1 - seg(t, 1.25, 1.6); if (fade <= 0) return;
  for (const side of [1, -1]) { const x: Copy = { ...c, face: c.old, gone: false, mode: 8, q: side, at: [0, 0], p: 1 - seg(t, 0.1, 0.9), alpha: fade, z: side > 0 ? 24 : 23, glow: 0 }; if (side > 0) { x.x += -ux * slip - part * 90 * m; x.y += -uy * slip * 1.2 + part * 430 * m; x.rot -= part * 0.75; } else { x.x += ux * slip * 0.6 + part * 60 * m; x.y += uy * slip * 0.6 + part * part * 400 * m; x.rot += part * 0.42; } x.shade = 0.5 * part; s.extra.push(x); }
}
