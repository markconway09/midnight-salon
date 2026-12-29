import { calm, h } from './dom';

// What floats over a card. Each effect is a handful of pieces cut from a painting (tools/looks.mjs), and every piece finds its own way: petals rock, leaves go round in a whirlwind, moths fly about and settle.
// Where a piece is follows from the time alone, so a card that's drawn again carries on where it was.
// Everything here is measured on a card of 360 by 480.

const W = 360, H = 480, TAU = Math.PI * 2;
/** How much is drawn beyond the card's edge, so that nothing is missing there when a tilted card shifts it. */
const BEYOND = 20;
type Row = { img: HTMLImageElement; dark: HTMLCanvasElement | null; n: number };

// ---- helpers --------------------------------------------------------------------------------------

/** A number from 0 to 1 that's always the same for the same question. */
function dice(...of: number[]): number {
  let x = 2166136261;
  for (const n of of) x = Math.imul(x ^ (n + 1013), 16777619);
  x = Math.imul(x ^ (x >>> 13), 1540483477); x = Math.imul(x ^ (x >>> 15), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
const between = (a: number, b: number, f: number) => a + (b - a) * f, within = (x: number) => Math.max(0, Math.min(1, x)), ease = (x: number) => x * x * (3 - 2 * x);
/** Which round something is on, and how far into it, when every round takes `long` seconds. */
const round = (t: number, long: number): [number, number] => { const k = Math.floor(t / long); return [k, t / long - k]; };

interface How { turn?: number; sx?: number; sy?: number; a?: number; shade?: number; side?: -1 | 1; core?: number; spin?: number }
class Pen {
  constructor(readonly c: CanvasRenderingContext2D, readonly row: Row, readonly k: number, readonly floor: number) {}
  /** Piece `i`, `w` wide and with its middle at x and y. `spin` turns it before it's squeezed and `turn` after. `shade` darkens it, `side` draws only that half of it, and `core` only that much of its middle. */
  put(i: number, x: number, y: number, w: number, { turn = 0, sx = 1, sy = 1, a = 1, shade = 0, side, core, spin = 0 }: How = {}): void {
    if (a <= 0.004 || w <= 0) return;
    const { c, row, k } = this, cw = row.img.naturalWidth / row.n, ch = row.img.naturalHeight, tall = (w * ch) / cw, cos = Math.cos(turn), sin = Math.sin(turn);
    c.setTransform(k * cos * sx, k * sin * sx, -k * sin * sy, k * cos * sy, k * (x + BEYOND), k * (y + BEYOND));
    if (spin) c.rotate(spin);
    // From where to where across the piece, as parts of its width.
    const from = core ? 0.5 - core / 2 : side === 1 ? 0.5 : 0, part = core ?? (side ? 0.5 : 1), at = (i % row.n) * cw + from * cw;
    const lay = (img: CanvasImageSource) => c.drawImage(img, at, 0, part * cw, ch, (from - 0.5) * w, -tall / 2, part * w, tall);
    c.globalAlpha = a;
    if (shade < 1) lay(row.img);
    if (shade > 0 && row.dark) { c.globalAlpha = a * shade; lay(row.dark); }
  }
}
type Move = (pen: Pen, t: number) => void;

// ---- how each of them moves -----------------------------------------------------------------------

/** Rain comes down hard and at a slant, and splashes on the brass plate. */
const rain: Move = (pen, t) => {
  const slant = 0.2 + 0.05 * Math.sin(t * 0.37), turn = Math.atan(slant);
  for (let i = 0; i < 36; i++) {
    const near = i % 3 === 0, tall = near ? 250 : between(120, 190, dice(i, 1)), [k, f] = round(t + dice(i) * 9, (H + tall) / (near ? 1350 : 900)), y = f * (H + tall) - tall / 2;
    const x = dice(i, k, 2) * (W + 110) + 10 - slant * y, w = tall * 0.1733, a = near ? 1 : 0.7;
    // A dark line beside every light one, so it can be seen in front of a white cloud as well.
    pen.put(i, x + 2, y, w, { turn, sx: 1.3, a: 0.45 * a, shade: 1 }); pen.put(i, x, y, w, { turn, sx: 1.3, a });
  }
  for (let i = 0; i < 9; i++) {
    const [k, f] = round(t + dice(i, 7) * 5, 0.34), x = 12 + dice(i, k, 8) * (W - 24), up = 1 - (1 - f) ** 2;
    for (const s of [-1, 0, 1]) pen.put(2 + (i % 3), x + s * 9 * up, pen.floor - 13 * up + 9 * f * f, 9, { turn: s * 0.8, sx: 2.2, sy: 0.34, a: 1 - f });
  }
};
/** A petal rocks from side to side like a little boat, slower at the ends, and now and then it turns over. */
const petals: Move = (pen, t) => {
  for (let i = 0; i < 12; i++) {
    const long = between(8, 13, dice(i, 1)), [k, f] = round(t + dice(i) * 40, long), w = between(30, 58, dice(i, 2) ** 1.4), wide = between(26, 54, dice(i, 3)), beat = t * between(1.2, 1.9, dice(i, 4)) + dice(i, 5) * TAU, swing = Math.sin(beat);
    const over = ease(within((Math.sin(t * 0.55 + dice(i, 6) * TAU) - 0.35) * 1.6)) * Math.PI, face = Math.cos(over + 0.5 * Math.cos(beat));
    pen.put(i, dice(i, k, 7) * W + wide * swing, between(-40, H + 40, f) - 11 * Math.cos(2 * beat), w, { turn: 0.75 * Math.cos(beat) + dice(i, k, 8) * TAU, sx: 1, sy: Math.sign(face || 1) * Math.max(0.16, Math.abs(face)), shade: face < 0 ? 0.3 : 0.34 * (1 - face) });
  }
};
/** A whirlwind picks leaves up from the ground and carries them round and round, further out the higher they get. */
const leaves: Move = (pen, t) => {
  const eye = W / 2 + 40 * Math.sin(t * 0.43), all = Array.from({ length: 16 }, (_, i) => {
    const [k, f] = round(t + dice(i) * 30, between(6, 8.5, dice(i, 1))), a = t * between(2, 2.7, dice(i, 2)) + dice(i, k, 3) * TAU, reach = between(34, between(100, 168, dice(i, k, 4)), f ** 0.7);
    return { i, k, f, z: Math.sin(a), x: eye * (1 - f * 0.3) + (W / 2) * f * 0.3 + reach * Math.cos(a), y: between(pen.floor + 40, -50, f) + 24 * Math.sin(a) };
  });
  for (const { i, k, x, y, z } of all.sort((p, q) => p.z - q.z)) {
    const flip = Math.cos(t * between(1.6, 3, dice(i, 5)) + i), near = 0.76 + 0.3 * z;
    pen.put(i, x, y, between(56, 96, dice(i, 6)) * near, { turn: dice(i, k, 7) * TAU + t * (dice(i, 8) - 0.35) * 2.6, sy: Math.sign(flip || 1) * Math.max(0.2, Math.abs(flip)), shade: 0.11 * (1 - z) + (flip < 0 ? 0.12 : 0) });
  }
};
/** Somebody blows bubbles from below. They swell, wobble upwards and burst. */
const bubbles: Move = (pen, t) => {
  for (let i = 0; i < 10; i++) {
    const [k, f] = round(t + dice(i) * 40, between(5.5, 9, dice(i, 1))), w = between(20, 92, dice(i, k, 2) ** 1.7), top = between(24, 250, dice(i, k, 3)), x0 = between(26, W - 26, dice(i, k, 4)), beat = t * 1.15 + dice(i, k, 5) * TAU;
    const rise = within(f / 0.965), pop = within((f - 0.965) / 0.035), grown = ease(within(f / 0.13)), wobble = 0.045 * Math.sin(t * 3.4 + i) * (1 + 2 * (1 - grown));
    const x = x0 + 20 * Math.sin(beat) * rise, y = between(pen.floor + 6, top, rise ** 1.25), size = w * between(0.12, 1, grown) * (1 + 0.3 * pop);
    pen.put(0, x, y, size, { turn: 0.16 * Math.sin(beat), sx: 1 + wobble, sy: 1 - wobble, a: 0.96 * (1 - pop) ** 1.6 });
    if (pop) for (let j = 0; j < 9; j++) { const a = (j / 9 + dice(i, k, j, 6) * 0.08) * TAU, far = (w / 2) * (1 + 0.75 * pop); pen.put(0, x + far * Math.cos(a), y + far * Math.sin(a) + 12 * pop * pop, between(3.5, 7, dice(i, j)), { a: 1 - pop }); }
  }
};
/** How many seconds there are from one wave of crows to the next. They're gone in less than two, so the picture is clear for a moment. */
const WAVE = 2.8;
/** Crows burst up from below in waves and fly out in every direction, coming closer as they go. They're seen from above, and one wing turned over makes the other. */
const crows: Move = (pen, t) => {
  const MANY = 10, out: [number, number, number, number, number, number][] = [], [k, f] = round(t, WAVE);
  for (let i = 0; i < MANY; i++) {
    const p = (n: number) => dice(k, i, n), g = (f * WAVE - 0.7 * p(1)) / between(1.15, 1.7, p(2));
    if (g <= 0 || g >= 1) continue;
    // They leave the card in every direction: up, to both sides, and a little down again. Each one takes its own part of the round, so a wave never leaves a side empty.
    const way = -Math.PI / 2 + ((i + p(3)) / MANY - 0.5) * 4.3, x0 = W / 2 + (p(4) - 0.5) * 190, y0 = pen.floor + 40, x2 = W / 2 + 350 * Math.cos(way), y2 = H * 0.47 + 440 * Math.sin(way), x1 = between(x0, x2, 0.16), y1 = H * between(0.5, 0.74, p(5));
    const u = g ** 1.12, x = (1 - u) ** 2 * x0 + 2 * u * (1 - u) * x1 + u * u * x2, y = (1 - u) ** 2 * y0 + 2 * u * (1 - u) * y1 + u * u * y2;
    const turn = Math.atan2((1 - u) * (y1 - y0) + u * (y2 - y1), (1 - u) * (x1 - x0) + u * (x2 - x1)) + Math.PI / 2;
    out.push([between(72, 154, p(6) ** 1.6) * between(0.26, 1, g ** 0.75), x, y, turn, t * between(27, 34, p(7)) + p(8) * TAU, Math.sin(way + Math.PI / 2)]);
  }
  for (const [w, x, y, turn, beat, lean] of out.sort((a, b) => a[0] - b[0])) {
    const cos = Math.cos(turn), sin = Math.sin(turn), open = 0.5 + 0.5 * Math.sin(beat + 0.4 * Math.cos(beat));
    const wings = ([-1, 1] as const).map((side): [number, number, How] => {
      // Wide open and forward as it beats down, folded and swept back as it comes up. In a bend the inner wing looks shorter.
      const hx = side * 0.058 * w, hy = -0.035 * w;
      return [x + hx * cos - hy * sin, y + hx * sin + hy * cos, { turn, sx: -side * between(0.4, 1, open) * (1 - 0.22 * side * lean), sy: between(0.86, 1, open), spin: between(-0.62, 0.2, open) }];
    });
    for (const [hx, hy, how] of wings) pen.put(3, hx, hy, w * 1.32, how);
    pen.put(2, x, y, w, { turn });
    for (const [hx, hy, how] of wings) pen.put(1, hx, hy, w * 1.32, how);
    pen.put(0, x, y, w, { turn });
  }
};
/** Moths fly in loops, settle on the picture for a moment with their wings half open, and go on. */
const moths: Move = (pen, t) => {
  for (let i = 0; i < 3; i++) {
    const w = [156, 108, 82][i], p = (n: number) => dice(i, n) * TAU, [k, f] = round(t + dice(i) * 30, between(8, 11, dice(i, 1))), going = within(f / 0.66), u = (k + ease(going)) * 5.5, fast = 4 * going * (1 - going);
    const at = (v: number) => [W / 2 + 118 * Math.sin(0.83 * v + p(2)) + 42 * Math.sin(2.1 * v + p(3)), H * 0.42 + 122 * Math.sin(0.62 * v + p(4)) + 50 * Math.sin(1.8 * v + p(5))];
    const [x, y] = at(u), [nx, ny] = at(u + 0.02), flutter = 1 - (1 - fast) ** 6, turn = Math.atan2(ny - y, nx - x) + Math.PI / 2 + 0.22 * flutter * Math.sin(t * 7.3 + i);
    const open = between(0.8 + 0.2 * Math.cos(t * 1.7 + i), 0.36 + 0.64 * Math.abs(Math.cos(t * 19 + i)), flutter), dy = 5 * flutter * Math.sin(t * 9 + i), high = 13 * flutter;
    for (const s of [-1, 1] as const) pen.put(0, x + 3 + high * 0.7, y + 4 + high + dy, w, { turn, sx: open, side: s, a: 0.3, shade: 1 });
    for (const s of [-1, 1] as const) pen.put(0, x, y + dy, w, { turn, sx: open, side: s, shade: 0.34 * (1 - open) });
    pen.put(0, x, y + dy, w, { turn, core: 0.11 });
  }
};
/** The stars stay where they are. They turn slowly, like Van Gogh's, and burn brighter and dimmer. Sometimes one falls. */
const stars: Move = (pen, t) => {
  for (let i = 0; i < 13; i++) {
    const x = ((i % 3) + between(0.16, 0.84, dice(i, 1))) * (W / 3), y = (Math.floor(i / 3) + between(0.12, 0.88, dice(i, 2))) * (H / 4.6), glow = 0.5 + 0.5 * Math.sin(t * between(0.7, 1.7, dice(i, 3)) + dice(i, 4) * TAU);
    pen.put(i, x, y, between(26, 88, dice(i, 5) ** 1.8) * between(0.82, 1.1, glow), { turn: t * between(0.15, 0.5, dice(i, 6)) * (i % 2 ? 1 : -1), a: between(0.45, 1, glow) });
  }
  const [k, f] = round(t + 3, 6.5), gone = f / 0.13;
  if (gone < 1.35) {
    const way = dice(k) < 0.5 ? -1 : 1, x0 = way > 0 ? between(-20, 110, dice(k, 1)) : between(W - 110, W + 20, dice(k, 1)), y0 = between(10, 150, dice(k, 2));
    for (let j = 0; j < 26; j++) { const g = gone - j * 0.013; if (g > 0 && g < 1) pen.put(1, x0 + way * 270 * g, y0 + 150 * g + 26 * g * g, 34 * (1 - j / 28), { a: (j ? 0.4 : 1) * (1 - j / 26) * within((1 - g) * 5) }); }
  }
};
/** Rockets go up, burst, and rain gold. */
const rocket: Move = (pen, t) => {
  for (let r = 0; r < 3; r++) {
    const [k, f] = round(t + r * 1.55, 4.65), s = f * 4.65, x0 = between(90, W - 90, dice(r, k)), x1 = x0 + between(-70, 70, dice(r, k, 1)), y1 = between(80, 220, dice(r, k, 2)), up = 0.95;
    const path = (v: number) => { const e = 1 - (1 - v) ** 2; return [between(x0, x1, v), between(H + 20, y1, e)]; };
    if (s < up + 0.3) for (let j = 0; j < 14; j++) { const v = s / up - j * 0.028; if (v > 0 && v < 1) { const [x, y] = path(v); pen.put(j, x + 5 * (dice(r, k, j, 3) - 0.5) * j * 0.4, y + j * 0.8, j ? 24 * (1 - j / 16) : 34, { a: (1 - j / 14) * between(0.5, 1, dice(j, Math.floor(t * 24))) }); } }
    const b = s - up; if (b <= 0) continue;
    if (b < 0.26) pen.put(4, x1, y1, 260 * (0.5 + b * 2), { a: (1 - b / 0.26) ** 1.5 });
    const many = 44, power = between(250, 340, dice(r, k, 5));
    for (let j = 0; j < many; j++) {
      const life = between(1.7, 3.1, dice(r, k, j, 6)); if (b > life) continue;
      // As if thrown out evenly in every direction, towards you as well.
      const a = j * 2.39996 + dice(r, k) * 9, out = Math.sqrt(1 - (1 - (2 * (j + 0.5)) / many) ** 2), go = (v: number) => { const d = (power * out * (1 - Math.exp(-2.3 * v))) / 2.3; return [x1 + d * Math.cos(a), y1 + d * Math.sin(a) + 30 * v * v]; };
      const old = b / life, a0 = (1 - old) ** 0.9 * (old > 0.45 ? between(0.35, 1, dice(j, Math.floor(t * 18))) : 1);
      for (const [lag, much] of [[0.09, 0.35], [0, 1]]) { const [x, y] = go(Math.max(0, b - lag)); pen.put(j, x, y, between(34, 15, old) * (much < 1 ? 0.8 : 1), { a: a0 * much, turn: j }); }
    }
  }
};
/** Coins drop from above, spinning, and bounce on the brass plate before they roll off behind it. */
const florins: Move = (pen, t) => {
  const g = 1050, coin = (x: number, y: number, w: number, spin: number, lean: number, dim: number) => {
    const c = Math.cos(spin), s = Math.sin(spin), how = { turn: lean, sy: Math.sign(c || 1) * Math.max(0.05, Math.abs(c)) }, thick = w * 0.085 * s * Math.sign(c || 1);
    for (const e of [1, 0.5]) pen.put(0, x + Math.sin(lean) * thick * e, y - Math.cos(lean) * thick * e, w, { ...how, shade: 0.5 + dim * 0.4 });
    pen.put(0, x, y, w, { ...how, shade: dim + 0.4 * (1 - Math.abs(c)) * (1 - dim) });
    // It flashes for a moment when it faces the light.
    const flash = within((Math.cos(spin - 0.35) ** 2 - 0.9) * 10) * (1 - dim * 1.6); if (flash > 0) { pen.c.globalCompositeOperation = 'lighter'; pen.put(0, x, y, w, { ...how, a: flash * 0.55 }); pen.c.globalCompositeOperation = 'source-over'; }
  };
  for (let i = 0; i < 6; i++) { const [k, f] = round(t + dice(i, 20) * 9, between(1.5, 2.1, dice(i, 21))); coin(dice(i, k, 22) * W, between(-30, H + 30, f ** 1.5), between(17, 25, dice(i, 23)), t * between(7, 11, dice(i, 24)) + i, dice(i, k, 25) * TAU, 0.42); }
  for (let i = 0; i < 8; i++) {
    const long = between(3.1, 4.3, dice(i, 1)), [k, f] = round(t + dice(i) * 25, long), s = f * long, w = between(36, 58, dice(i, 2)), ground = pen.floor - w * 0.42, side = between(-70, 70, dice(i, k, 4));
    let y = -60, x = between(34, W - 34, dice(i, k, 3)), spin = s * between(8, 13, dice(i, 5)), left = s, v = 0;
    const hit = Math.sqrt((2 * (ground + 60)) / g), hops = [0.4, 0.17].map((e) => g * hit * e);
    if (left < hit) y = -60 + (g * left * left) / 2;
    else {
      left -= hit; x += side * left; spin = hit * 9 + left * 6.5; y = ground;
      for (const up of [...hops, 0]) { v = up; const air = (2 * up) / g; if (left < air || !up) break; left -= air; }
      y = v ? ground - v * left + (g * left * left) / 2 : ground + 260 * left * left;
    }
    if (y < H + 60) coin(x, y, w, spin, dice(i, k, 6) * TAU, 0);
  }
};

/** Snowflakes come down slowly, each spinning in its own plane while it tips over and back, and they catch the light when they lie right. The far ones are small and slow, and now and then one passes close by. Some land on the brass plate and melt. */
const snowflakes: Move = (pen, t) => {
  const wind = 15 * Math.sin(t * 0.31) + 8 * Math.sin(t * 0.83 + 1);
  for (let i = 0; i < 38; i++) {
    // From far away to close by. They're drawn in that order.
    const near = i / 37, w = between(11, 66, near ** 1.9) * between(0.85, 1.15, dice(i, 1)), lands = i % 3 === 1 && near > 0.25, [k, f] = round(t + dice(i) * 60, between(17, 8.5, near) * between(0.85, 1.15, dice(i, 2)));
    const down = lands ? within(f / 0.8) : f, rest = lands ? within((f - 0.8) / 0.2) : 0, calmly = lands ? 1 - ease(within((down - 0.86) / 0.14)) : 1, ground = pen.floor - w * 0.08;
    const beat = t * between(0.7, 1.5, dice(i, 3)) + dice(i, 4) * TAU, y = lands ? between(-40, ground, down) : between(-40, H + 44, f), x = dice(i, k, 5) * (W + 60) - 30 + (between(8, 24, near) * Math.sin(beat * 0.8) + wind * (0.4 + near)) * calmly;
    const tip = 0.68 + 0.32 * Math.cos(beat * 1.3), sy = between(0.3, tip, calmly), turn = dice(i, k, 6) * Math.PI * calmly, spin = (t * between(0.12, 0.55, dice(i, 7)) * (i % 2 ? 1 : -1)) * (rest ? 0 : 1) + dice(i, k, 8) * TAU, a = between(0.5, 1, near) * (1 - ease(rest)) * within(f * 30), size = w * (1 - 0.25 * rest);
    // Its shadow on the painting. On a white one that's what you see it by.
    if (!rest) pen.put(i % 5, x + 1 + 5 * near, y + 2 + 7 * near, size, { turn, sy, spin, a: 0.34 * a, shade: 1 });
    pen.put(i % 5, x, y, size, { turn, sy, spin, a });
    const flash = within((tip - 0.93) * 14) * calmly * near; if (flash > 0) { pen.c.globalCompositeOperation = 'lighter'; pen.put(i % 5, x, y, size, { turn, sy, spin, a: 0.7 * flash }); pen.c.globalCompositeOperation = 'source-over'; }
  }
  for (let i = 0; i < 2; i++) { const [k, f] = round(t + i * 6.1 + 2, 11.5), g = f / 0.42; if (g < 1) pen.put(5 + i, dice(i, k, 11) * W + 46 * Math.sin(g * 2.4) + wind, between(-90, H + 90, g), between(130, 185, dice(i, k, 12)), { spin: g * 1.1 + i, a: 0.42 }); }
};
/** Embers rise on hot air that winds from side to side. They leave the fire nearly white, cool to orange and to red, and go out one by one. The fire breathes below them, and sometimes it cracks and throws up a handful at once. */
const embers: Move = (pen, t) => {
  const { c } = pen, breath = 0.62 + 0.2 * Math.sin(t * 1.9) + 0.12 * Math.sin(t * 5.3 + 1) + 0.08 * Math.sin(t * 11.7 + 2);
  c.globalCompositeOperation = 'lighter';
  for (const [x, w, much] of [[0.2, 340, 0.5], [0.55, 460, 0.55], [0.88, 320, 0.46]]) pen.put(12, W * x + 14 * Math.sin(t * 0.7 + w), pen.floor + 8, w * (0.92 + 0.14 * breath), { sy: 0.62, a: much * breath });
  // They're laid over the painting first and then added to it as light, so they also show on white. All of them at once, because changing from one to the other takes long.
  const lit: [number, number, number, number, How][] = [];
  /** One ember, `heat` from 1 to 0. Between two colours it's a little of both. */
  const glow = (i: number, x: number, y: number, w: number, turn: number, long: number, heat: number, a: number) => {
    const at = (1 - heat) * 2, step = Math.min(1, Math.floor(at)), part = ease(within((at - step - 0.2) / 0.6));
    for (const [s, much] of [[step, 1 - part], [step + 1, part]]) if (a * much > 0.02) lit.push([s * 4 + (i % 4), x, y, w, { turn, sx: long, a: a * much }]);
  };
  for (let i = 0; i < 66; i++) {
    const [k, f] = round(t + dice(i) * 40, between(2.6, 6.4, dice(i, 1))), big = dice(i, 2) ** 2.4, high = between(170, 520, dice(i, k, 3) ** 0.8), own = t * between(0.8, 1.5, dice(i, 4)) + dice(i, 5) * TAU;
    const x0 = dice(i, k, 6) * (W + 20) - 10, path = (v: number) => [x0 + 52 * Math.sin(1.5 * v * 3 + t * 0.35 + x0 * 0.012) * v + (16 * Math.sin(own * 1.7 + v * 5) + 6 * Math.sin(own * 4.1)) * Math.sqrt(v), pen.floor + 14 - high * (1 - (1 - v) ** 1.7)];
    const [x, y] = path(f), [nx, ny] = path(f + 0.012), fast = Math.hypot(nx - x, ny - y), flicker = between(0.55, 1, 0.5 + 0.5 * Math.sin(t * between(9, 23, dice(i, 7)) + i)), out = within((1 - f) * 3.2);
    glow(i, x, y, between(20, 92, big) * between(1, 0.6, f), Math.atan2(ny - y, nx - x), 1 + Math.min(0.7, fast * 0.12), within(1.06 - f * 1.25 + 0.12 * (flicker - 0.8)), flicker * out * within(f * 14));
  }
  for (let r = 0; r < 2; r++) {
    const [k, f] = round(t + r * 2.7, 5.3), s = f * 5.3, x0 = between(50, W - 50, dice(r, k, 20));
    if (s < 0.16) pen.put(12, x0, pen.floor + 4, 230, { a: 0.8 * (1 - s / 0.16) });
    for (let j = 0; j < 17; j++) {
      const life = between(0.7, 1.9, dice(r, k, j, 21)); if (s > life) continue;
      const a = -Math.PI / 2 + (dice(r, k, j, 22) - 0.5) * 1.5, v = between(230, 620, dice(r, k, j, 23)), path = (q: number) => { const d = (v * (1 - Math.exp(-2.6 * q))) / 2.6; return [x0 + d * Math.cos(a) + 9 * Math.sin(q * 6 + j) * q, pen.floor + 6 + d * Math.sin(a) + 34 * q * q]; };
      const [x, y] = path(s), [px, py] = path(Math.max(0, s - 0.02)), old = s / life;
      glow(j, x, y, between(18, 46, dice(r, k, j, 24)) * within(0.35 + s * 5) * between(1, 0.5, old), Math.atan2(y - py, x - px), 1 + Math.min(1.6, Math.hypot(x - px, y - py) * 0.16), within(1.1 - old * 1.1), within((1 - old) * 3));
    }
  }
  c.globalCompositeOperation = 'source-over'; for (const s of lit) pen.put(...s);
  c.globalCompositeOperation = 'lighter'; for (const [s, x, y, w, how] of lit) pen.put(s, x, y, w, { ...how, a: how.a! * 0.7 });
  c.globalCompositeOperation = 'source-over';
};

/** How many pieces each picture has, and how they move. */
const MOVES = { rain: [5, rain], petals: [6, petals], leaves: [6, leaves], bubbles: [1, bubbles], crows: [4, crows], moths: [1, moths], stars: [5, stars], rocket: [6, rocket], florins: [1, florins], snowflakes: [7, snowflakes], embers: [13, embers] } as const satisfies Record<string, readonly [number, Move]>;
type Floating = keyof typeof MOVES;

// ---- drawing --------------------------------------------------------------------------------------

const rows = new Map<Floating, Row>();
/** The pieces of an effect, and the same ones in black, for shadows. Whoever is waiting for them is drawn as soon as they're there. */
function rowOf(id: Floating): Row {
  const had = rows.get(id); if (had) return had;
  const img = new Image(), row: Row = { img, dark: null, n: MOVES[id][0] };
  rows.set(id, row);
  img.onload = () => {
    const cv = h('canvas', { width: String(img.naturalWidth), height: String(img.naturalHeight) }), c = cv.getContext('2d')!;
    c.drawImage(img, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = '#0b0609'; c.fillRect(0, 0, cv.width, cv.height);
    row.dark = cv;
    for (const i of shown) if (i.id === id) i.stale = true;
    stir();
  };
  img.src = `./ui/motes/${id}.webp`;
  return row;
}

interface Item { cv: HTMLCanvasElement; c: CanvasRenderingContext2D; id: Floating; k: number; floor: number; lag: number; stale: boolean; card: HTMLElement | null; listed: boolean; seen: boolean }
const items = new WeakMap<Element, Item>(), shown = new Set<Item>();
/** In a long list only the card you point at moves, and with movement turned off none does. */
const resting = (i: Item) => calm.matches || (i.listed && !i.card!.matches(':hover, :focus-visible'));
function paint(i: Item, now: number): void {
  const row = rowOf(i.id);
  if (!row.dark) return;
  i.stale = false;
  i.c.setTransform(1, 0, 0, 1, 0, 0); i.c.globalAlpha = 1; i.c.clearRect(0, 0, i.cv.width, i.cv.height);
  MOVES[i.id][1](new Pen(i.c, row, i.k, i.floor), now / 1000 - i.lag);
}
let frame = 0, before = 0;
function tick(now: number): void {
  frame = 0;
  if (!shown.size) return;
  // Fast screens don't need every frame.
  if (now - before < 1000 / 125) { frame = requestAnimationFrame(tick); return; }
  const dt = (now - before) / 1000;
  before = now;
  for (const i of shown) {
    if (!i.cv.isConnected) { shown.delete(i); continue; }
    if (!i.seen) { if (calm.matches || i.listed) i.lag += dt; continue; }
    // Something that was still picks up where it stopped.
    if (resting(i)) { i.lag += dt; if (!i.stale) continue; }
    paint(i, now);
  }
  frame = requestAnimationFrame(tick);
}
function stir(): void { if (!frame && shown.size) { before = performance.now(); frame = requestAnimationFrame(tick); } }

/** Finds out how large a card is and where its brass plate begins, and when it comes and goes. It runs before the screen is drawn. */
const sizes = new ResizeObserver((list) => {
  for (const { target: at, contentRect: r } of list) {
    const target = at as HTMLElement, i = items.get(target)!, { cv } = i;
    if (!r.width || !cv.isConnected) { shown.delete(i); continue; }
    const face = target.parentElement!, plate = face.querySelector<HTMLElement>(':scope > .name'), band = parseFloat(getComputedStyle(face).getPropertyValue('--band')) || 0;
    i.card = cv.closest<HTMLElement>('.card'); i.listed = !!i.card?.closest('.grid, .fan');
    i.k = (r.width / W) * Math.min(2, devicePixelRatio);
    i.floor = plate?.offsetHeight && !face.classList.contains('paper') ? (plate.offsetTop / r.width) * W + 2 : H - (band / 100) * W;
    // Crows come up from behind the brass plate. A Sketch has none, so there they come from behind the strip of paper with the name on it.
    if (i.id === 'crows') {
      const art = face.querySelector<HTMLElement>(':scope > img'), end = plate?.offsetHeight && face.classList.contains('paper') && art ? art.offsetTop + art.offsetHeight : 0;
      if (end) i.floor = (end / r.width) * W;
      target.style.clipPath = end ? `inset(0 0 ${Math.max(0, r.height - end)}px 0)` : '';
    }
    cv.width = Math.max(1, Math.round((W + 2 * BEYOND) * i.k)); cv.height = Math.max(1, Math.round((H + 2 * BEYOND) * i.k));
    i.c.imageSmoothingQuality = 'medium';
    if (!shown.has(i)) {
      shown.add(i); eyes.observe(target);
      // A card that keeps still shows the crows in the middle of a wave, not the pause between two.
      if (i.id === 'crows' && resting(i)) i.lag += round(performance.now() / 1000 - i.lag, WAVE)[1] * WAVE - 0.95;
    }
    paint(i, performance.now());
  }
  stir();
});
const eyes = new IntersectionObserver((list) => { for (const { target, isIntersecting } of list) items.get(target)!.seen = isIntersecting; }, { rootMargin: '80px' });

/** An effect for a card. `whose` keeps two cards with the same one from moving as one. */
export function floating(name: string, whose = ''): HTMLElement | null {
  if (!(name in MOVES)) return null;
  const id = name as Floating;
  const cv = h('canvas'), el = h('span.motes', { 'aria-hidden': 'true' }, cv);
  rowOf(id);
  items.set(el, { cv, c: cv.getContext('2d')!, id, k: 1, floor: H, lag: -([...whose].reduce((n, x) => (n * 31 + x.charCodeAt(0)) % 977, 7)), stale: true, card: null, listed: false, seen: true });
  sizes.observe(el);
  return el;
}
