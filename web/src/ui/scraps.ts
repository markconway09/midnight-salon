import { h } from './dom';
import { type Brush, Easel, type Pic } from './stage';

// Small things that float.ts and deep.ts both need to move and draw the pieces cut from paintings.

/** A number from 0 to 1 that's always the same for the same question. */
export function dice(...of: number[]): number {
  let x = 2166136261;
  for (const n of of) x = Math.imul(x ^ (n + 1013), 16777619);
  x = Math.imul(x ^ (x >>> 13), 1540483477); x = Math.imul(x ^ (x >>> 15), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
export const between = (a: number, b: number, f: number) => a + (b - a) * f, within = (x: number) => Math.max(0, Math.min(1, x)), ease = (x: number) => x * x * (3 - 2 * x);
/** Which round something is on, and how far into it, when every round takes `long` seconds. */
export const round = (t: number, long: number): [number, number] => { const k = Math.floor(t / long); return [k, t / long - k]; };

export type { Pic };
export const wide = (im: Pic) => ('naturalWidth' in im ? im.naturalWidth : im.width), high = (im: Pic) => ('naturalHeight' in im ? im.naturalHeight : im.height);
interface Bent { turn?: number; flip?: boolean; sy?: number; a?: number; axis?: number; curl?: number; cuts?: number; over?: number }
/** Draw a piece that bends. It's fixed at its right end, `axis` down, and turns `curl` more towards its left end. The slices it's cut into lie `over` each other a little, so no gaps open between them. `from` and `to` pick a part of the picture. */
export function bend(c: Brush, im: Pic, x: number, y: number, w: number, { turn = 0, flip = false, sy = 1, a = 1, axis = 0.5, curl = 0, cuts = 12, over = 1.4 }: Bent = {}, from = 0, to = wide(im)): void {
  if (a <= 0.004) return;
  const iw = to - from, ih = high(im), tall = ((w * ih) / iw) * sy, step = w / cuts, own = iw / cuts, more = (over * iw) / w;
  c.save(); c.translate(x, y); if (flip) c.scale(-1, 1); c.rotate(turn); c.globalAlpha *= a;
  for (let j = 0; j < cuts; j++) {
    c.rotate((curl / cuts) * (0.4 + (1.2 * j) / cuts));
    const at = Math.max(0, iw - (j + 1) * own - more), much = iw - j * own - at;
    c.drawImage(im, from + at, 0, much, ih, (-much * w) / iw, -axis * tall, (much * w) / iw, tall);
    c.translate(-step, 0);
  }
  c.restore();
}
let below: CanvasRenderingContext2D | null = null;
/** Shadows drawn together, so none gets darker where two cross or where a bent piece overlaps itself. */
export function shadows(to: Brush, a: number, draw: (c: Brush) => void): void {
  if (to instanceof Easel) { to.shadow(a, draw); return; }
  const c = to as CanvasRenderingContext2D;
  const s = (below ??= h('canvas').getContext('2d')!), { width, height } = c.canvas, cv = s.canvas;
  if (cv.width < width || cv.height < height) { cv.width = Math.max(width, cv.width); cv.height = Math.max(height, cv.height); }
  s.setTransform(1, 0, 0, 1, 0, 0); s.clearRect(0, 0, width, height); s.setTransform(c.getTransform()); draw(s);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = a; c.drawImage(cv, 0, 0, width, height, 0, 0, width, height); c.restore();
}
