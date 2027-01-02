import type { Clip, Stretch } from '../sound';
import { gap } from './scene';

// What you hear in each animation: which recordings, when, and how loud. The times are those of the animation, in seconds.

/** Recordings that are only used here. Most of them go on for longer, so every take is a stretch of one: the file, where it starts, and how long it is. −1 is wherever the silence ends. */
const from = (...takes: [string, number, number][]): Stretch[] => takes.map(([f, at, long]) => [f.includes('/') ? f : `acts/${f}`, at, long]);
export const STRETCHES = {
  yoo: from(['kabuki', 0.4, 0.7]), snort: from(['rhino', 0, 0.75]), roar: from(['rhino', 8.27, 0.85]), hooves: from(['stampede', 0.5, 2.4], ['stampede', 3, 2.4], ['stampede', 5.4, 2.4]),
  tiger: from(['tiger', 0.98, 1.35]), lion: from(['lion', 0.78, 1.5], ['lion', 3.7, 1.7]), growl: from(['b1060', 19.2, 0.6], ['b1060', 26.4, 0.6], ['b1060', 4.58, 0.6]), bark: from(['b2955', 0, 0.5], ['b1060', 0.27, 0.5], ['b1060', 23.2, 0.5]),
  bow: from(['b0549', 0.08, 0.5]), shot: from(['b0549', 0.64, 0.45]), arrow: from(['b0548', 0.1, 0.6], ['b0548', 1.56, 0.6], ['b0548', 0.76, 0.5]),
  cut: from(['b0127', 0.09, 0.42]), swing: from(['b0128', 0.1, 0.24]), knife: from(['b2574', 0.2, 0.25]), crunch: from(['b1114', 0.57, 0.32], ['b1114', 2.57, 0.32], ['b1114', 0.07, 0.25]), bones: from(['b1408', 0.22, 0.3], ['b1409', 0.2, 0.36]), twigs: from(['b1300', 0.12, 0.5]),
  gulp: from(['b3247', 6.35, 0.5], ['b3249', 8.93, 0.5], ['b3247', 9.95, 0.5], ['b3248', 15.02, 0.4], ['b3249', 1.22, 0.4], ['b3247', 1.03, 0.5]),
  rooster: from(['b0283', 0.38, 1.85], ['b0440', 0.2, 2.1]), heart: from(['b0218', 0.22, 1.75]), wings: from(['b0840', 0.08, 0.85]), chalk: from(['b0541', 9.07, 1.3], ['b0541', 18.38, 1.3]), foil: from(['b0347', 4.2, 1.3], ['b0347', 2.8, 1.3], ['b0347', 5.4, 1.1]),
  marble: from(['b2240', 0, 0.25], ['b2240', 0.29, 0.25], ['b2240', 0.58, 0.22]), ratchet: from(['b0316', 0.12, 3], ['b0316', 2, 3]), nail: from(['b0461', 0.72, 0.75], ['b0461', 3.68, 0.6]),
  rope: from(['b3420', 0.1, 0.75], ['b3421', 0, 1.2]), hawser: from(['b3420', 0.1, 0.75], ['b3421', 0, 1.2], ['b1818', 0.47, 0.75]), squeak: from(['b2517', 3.42, 0.75], ['b2517', 9.66, 0.75], ['b2517', 11.76, 0.75], ['b2517', 5.05, 0.75]),
  match: from(['b1271', 4.27, 0.9]), blow: from(['b1602', 0.28, 0.37]), press: from(['b3407', 0.1, 1.5], ['b3405', 0.5, 1.5]), splash: from(['b1519', 0.12, 1.5]), drop: from(['b1384', 0.1, 0.45], ['b1384', 2.96, 0.45], ['b1384', 4.38, 0.45], ['b1384', 7.24, 0.45], ['b1384', 11.56, 0.45], ['b1384', 14.46, 0.45]),
  wicker: from(['b0865', 12.4, 0.9], ['b0865', 11.4, 0.9], ['b0865', 8.4, 0.8], ['b0865', 9.3, 0.8], ['b0865', 29.2, 0.9]), lid: from(['b0053', 0.25, 0.2], ['b0053', 1.62, 0.38], ['b0053', 3.74, 0.3]), hinge: from(['b0306', 0.9, 1.7]),
  lute: from(['lute', 0.28, 2.3], ['lute', 2.05, 2.3]), guitar: from(['b1563', 1.42, 2], ['b1563', 5.68, 2]), harp: from(['harp', 1.06, 2.4]), pipe: from(['gemshorn', 0.88, 2.1]), flute: from(['bansuri', 2.7, 1.15], ['bansuri', 0.05, 1.35]), voice: from(['siren', 0.1, 2.5]), roll: from(['b2400', 0, 2.25]), bugle: from(['hunthorn', 0.5, 2.4]),
  // The loudest part of three that the rooms have as well.
  bolt: from(['rooms/thunder', 1.35, 1.9], ['rooms/thunder-2', 0.72, 1.9]), storm: from(['rooms/gale', 0.5, 3]), crack: from(['rooms/ice', -1, 9], ['rooms/ice-2', -1, 9]),
};
/** `len` stops it after so long, `to` is how fast it runs at the end, `soft` how long it takes to come in, `low` lets through only what’s below that pitch, and `back` plays it backwards. */
export interface Shape { len?: number; to?: number; soft?: number; low?: number; back?: boolean }
/** When, what, how loud, and how fast. */
export type Row = [at: number, clip: Clip | keyof typeof STRETCHES, loud: number, rate?: number, how?: Shape];
export interface Score {
  /** The moment the first card is hit, in the times written here. If that comes later, all of it does. Without one nothing ever shifts. */
  x?: number;
  /** What counts as hitting one. Anything that happens to a card, if it doesn’t say. */
  of?: 'gone' | 'trip' | 'power' | 'come';
  /** The sound of the whole thing, or how to work it out from the moments in which cards are hit. */
  rows: Row[] | ((hits: number[]) => Row[]);
  /** What every card adds, counted from its own moment; what those after the first one do; and what comes after the last. */
  all?: Row[]; each?: Row[]; last?: Row[];
}

const crash = (t: number, k = 1, r = 1): Row[] => [[t, 'knock', 0.95 * k, 0.5 * r], [t, 'twigs', 0.75 * k, 0.8 * r], [t + 0.02, 'crumple', 0.6 * k, 0.9 * r], [t + 0.05, 'bones', 0.5 * k, 0.75 * r], [t + 0.1, 'rubble', 0.22 * k, 1.35 * r, { len: 0.7 }]];
const chewed = (hits: number[]): Row[] => hits.flatMap((t) => [7, 6, 5, 4, 3, 2, 1, 0].filter((k) => hits.length === 1 || k % 2 === 0).map((k, i): Row => [t - 0.05 - k * (hits.length > 1 ? 0.11 : 0.19), i % 3 === 2 ? 'bones' : 'crunch', 0.8 + 0.1 * (i % 2), [0.85, 0.95, 0.8, 0.9, 1, 0.78, 0.88, 0.7][i]]));

export const SCORES: Record<string, Score> = {
  // Power that comes and goes
  paint: { x: 0.32, rows: [[0.02, 'stroke', 0.95, 0.85]], each: [[-0.14, 'stroke', 0.95, 1]] },
  scraped: { x: 0.32, rows: [[0.08, 'scrape', 0.75, 0.8]], each: [[-0.1, 'scrape', 0.7, 0.88]] },
  self: { x: 0.65, rows: [[0.1, 'stream', 0.55, 0.8, { len: 0.75, to: 1.5, soft: 0.15 }], [0.14, 'stroke', 0.7, 0.72], [0.5, 'stroke', 0.5, 1.05]] },
  drained: { x: 0.65, rows: [[0.2, 'stream', 0.4, 1.3, { len: 0.8, to: 0.6, soft: 0.1 }], [0.25, 'scrape', 0.5, 0.7], [0.6, 'drop', 0.4, 0.8], [0.9, 'drop', 0.32, 0.7]] },
  storm: { x: 0.48, rows: [[0, 'rain', 0.4, 1, { len: 2, soft: 0.3 }], [0.38, 'bolt', 1, 1.1]], each: [[-0.08, 'bolt', 0.9, 1.25, { len: 0.9 }]] },
  roses: { x: 1.4, rows: [[0.1, 'breeze', 0.4, 1.2, { len: 1.5, soft: 0.2 }], [0.15, 'leaf', 0.5, 1.2], [0.4, 'leaf', 0.55, 1.05], [0.62, 'leaf', 0.6, 0.95], [0.85, 'leaf', 0.6, 1.1], [0.85, 'sheet', 0.5, 0.6], [1.08, 'leaf', 0.6, 0.9], [1.3, 'wood', 0.4, 0.8], [2.15, 'leaf', 0.4, 1]] },
  writing: { x: 1.4, rows: [[0.3, 'hearth', 0.3, 1, { len: 1.3, soft: 0.3 }], [0.34, 'chalk', 1, 1.15, { len: 1.05 }], [1.38, 'puff', 0.7, 0.8], [1.4, 'burn', 0.5, 1.2, { len: 0.9 }]] },
  run: { x: 0.95, rows: [[0.12, 'swish', 0.4, 0.8], [0.42, 'splash', 0.8, 1.4, { len: 0.6 }], [0.75, 'stream', 0.35, 1.1, { len: 1.1, to: 0.7 }], [0.95, 'drop', 0.8, 0.9], [1.3, 'drop', 0.7, 0.8], [1.75, 'drop', 0.6, 0.7]], each: [[0, 'drop', 0.6, 0.95]] },
  night: { x: 1.05, rows: [[0, 'storm', 0.35, 0.55, { len: 2.1, soft: 0.5, low: 600 }], [0.08, 'heart', 1, 0.9], [0.55, 'owl', 0.4, 0.85, { len: 1.5 }]] },
  drink: { x: 0.75, of: 'power', rows: [[0.15, 'whisper', 0.3, 0.75, { len: 0.5 }], [0.35, 'gulp', 0.95, 0.9], [0.72, 'gulp', 0.95, 0.95], [1.1, 'gulp', 0.9, 0.85], [1.15, 'stroke', 0.35, 0.75]], each: [[0.5, 'gulp', 0.85, 0.9]] },
  claws: { x: 0.72, of: 'power', rows: [[0.02, 'tiger', 1], [0.3, 'swish', 0.5, 0.8], [0.52, 'rip', 1], [0.55, 'knock', 0.5, 0.7], [0.56, 'rip', 0.7, 0.8], [1.1, 'place', 0.5]], each: [[-0.4, 'swish', 0.5, 0.85], [-0.2, 'rip', 0.95], [-0.17, 'knock', 0.5, 0.75]] },
  thread: { rows: (hits) => { const n = hits.length, step = gap(n, 0.42, 1.2), tug = hits[0] - 0.1; return [...hits.slice(0, 5).flatMap((_, i): Row[] => [[0.1 + i * step, 'rope', i ? 0.55 : 0.7, 1.3 + 0.1 * (i % 2)], [0.36 + i * step, 'leather', 0.35, 1.5 + 0.05 * i]]), [tug, 'rope', 0.95, 0.95], [tug + 0.1, 'knock', 0.35, 1.2]]; } },
  music: { rows: [[0.06, 'guitar', 1]] },
  gold: { x: 1.1, rows: [[0.08, 'foil', 0.8, 1.25, { soft: 0.1 }], [0.5, 'foil', 0.85, 1.1], [1.1, 'stroke', 0.5, 1.1], [1.8, 'foil', 0.28, 1.4, { len: 0.6 }]], each: [[0, 'stroke', 0.4, 1.2]] },
  flight: { x: 1.05, rows: [[0.05, 'breeze', 0.6, 1.3, { len: 1.8, soft: 0.15 }], [0.1, 'leaf', 0.55, 1.25], [0.45, 'leaf', 0.55, 1.1], [0.85, 'leaf', 0.45, 1.35], [1.15, 'leaf', 0.35, 1.2]], each: [[0, 'leaf', 0.4, 1.15]] },
  mirror: { x: 1.1, rows: [[0.13, 'drop', 0.7, 0.8], [0.15, 'stream', 0.45, 0.8, { len: 1.5, soft: 0.3 }], [0.35, 'drop', 0.6, 0.95], [1.15, 'stroke', 0.6, 1]], each: [[0.05, 'stroke', 0.5, 1.1]] },
  measure: { x: 1.5, rows: [[0.18, 'pencil', 0.85], [0.48, 'pencil', 0.8, 0.9], [0.8, 'pencil', 0.85, 1.1], [1.12, 'pencil', 0.7], [1.48, 'latch', 0.5, 1.1], [1.5, 'stroke', 0.6]] },
  restore: { x: 1.55, rows: [[0.5, 'sheet', 0.7, 1.2], [0.82, 'sheet', 0.7, 1.35], [1.14, 'sheet', 0.7, 1.2], [1.46, 'sheet', 0.65, 1.4], [1.76, 'stroke', 0.6, 1.1]], each: [[0.2, 'stroke', 0.45, 1.2]] },
  wheel: { rows: (hits) => { const end = hits[hits.length - 1]; return [[0.1, 'ratchet', 0.8, 1.5, { len: Math.max(0.9, end - 0.14), to: 0.42 }], ...hits.slice(0, 6).map((t, i): Row => [t + 0.05, 'latch', Math.min(0.95, 0.8 + 0.06 * i), 0.9 - 0.05 * i]), [end + 0.05, 'knock', 0.4, 0.8]]; } },
  souls: { x: 1.25, rows: [[0, 'storm', 0.6, 0.62, { len: 2, soft: 0.4, low: 800 }], [0.15, 'whisper', 0.6, 0.7], [0.7, 'whisper', 0.45, 0.62], [1.2, 'stroke', 0.55, 0.7]], each: [[0, 'whisper', 0.35, 0.66]] },
  hunt: { x: 1.05, rows: [[0.02, 'bugle', 0.75], [0.25, 'gallop', 0.85, 1.05, { len: 1.6, soft: 0.15 }], [0.55, 'dogs', 0.4, 1, { len: 1.4, soft: 0.2 }], [1.05, 'stroke', 0.4, 0.8]] },
  aura: { x: 1.2, rows: [[0.05, 'hearth', 0.6, 0.75, { len: 2.3, soft: 0.3 }], [0.1, 'storm', 0.3, 0.8, { len: 1.2, soft: 0.4 }], [1.12, 'puff', 1, 0.6], [1.14, 'burn', 0.9, 0.85, { len: 1.4 }], [1.15, 'knock', 0.5, 0.5]] },
  sunrise: { x: 1.75, rows: [[0, 'breeze', 0.25, 0.8, { len: 2.6, soft: 0.4 }], [0.32, 'rooster', 0.8], [1.5, 'blackbird', 0.35, 1, { len: 1.4, soft: 0.1 }], [1.75, 'stroke', 0.55, 0.9]] },
  pearl: { rows: [[0, 'sea', 0.5, 0.7, { len: 2.9, soft: 0.6, low: 1200 }], [0.2, 'sheet', 0.35, 0.6]], all: [[-0.12, 'marble', 0.7, 0.8], [0.03, 'stroke', 0.3, 1.1]] },
  candle: { rows: [[0.25, 'match', 0.95], [0.5, 'hearth', 0.5, 1.1, { len: 1.8, soft: 0.3 }]], all: [[0.03, 'puff', 0.7, 1.25]] },
  flare: { x: 0.6, rows: [[0, 'match', 0.6], [0.08, 'fireworks', 0.65, 1, { len: 1.7 }], [0.55, 'puff', 0.7, 0.8]], each: [[-0.05, 'puff', 0.6, 0.9]] },

  // Cards that are destroyed, buried or lost
  blade: { x: 0.5, of: 'gone', rows: [[0.05, 'knife', 0.7], [0.34, 'swing', 0.8, 0.9], [0.4, 'cut', 1], [0.68, 'rip', 0.35, 0.8], [0.9, 'sheet', 0.4, 0.8], [1.45, 'knock', 0.55, 0.75], [1.55, 'knock', 0.4, 0.9]], each: [[-0.16, 'swing', 0.7, 0.95], [-0.1, 'cut', 0.95, 1.06], [0.95, 'knock', 0.45, 0.8]] },
  bite: { of: 'gone', rows: (hits) => [[0.12, 'shove', 0.4, 0.8], ...chewed(hits), [hits[hits.length - 1] + 0.2, 'gulp', 0.9, 0.8]] },
  smash: { x: 0.58, of: 'gone', rows: [[0.08, 'leather', 0.4, 0.7], ...crash(0.56)], each: crash(-0.02, 0.6, 1.12) },
  fire: { x: 0.62, of: 'gone', rows: [[0.02, 'match', 0.8], [0.5, 'puff', 0.7, 0.7], [0.58, 'burn', 1, 1, { len: 1.9 }], [1, 'hearth', 0.5, 0.95, { len: 1.5 }], [1.7, 'crumple', 0.35, 0.8]], each: [[-0.12, 'puff', 0.6, 0.8], [-0.04, 'burn', 0.6, 1.15, { len: 1.3 }]] },
  nail: { x: 0.1, of: 'gone', rows: [[0.3, 'wood', 0.5, 1.1], [0.46, 'scrape', 0.45, 1.2], [0.8, 'wood', 0.35, 1.3], [1.34, 'nail', 0.9], [1.4, 'swish', 0.45, 0.9], [1.9, 'knock', 0.8, 0.6], [1.92, 'place', 0.6, 0.8]], each: [[0.3, 'wood', 0.35, 1.2], [1.24, 'nail', 0.7, 1.1], [1.8, 'knock', 0.65, 0.66]] },
  buried: { x: 0.14, of: 'gone', rows: [[0.1, 'slide', 0.7], [0.8, 'spade', 0.8, 0.95, { len: 0.75 }], [1.3, 'spade', 0.7, 1.05, { len: 0.7 }], [1.95, 'shove', 0.5, 0.6], [2.25, 'knock', 0.4, 0.5]], each: [[0, 'slide', 0.5], [1.3, 'spade', 0.6, 1.1, { len: 0.7 }], [2.1, 'knock', 0.35, 0.55]] },

  // Cards that go somewhere, and cards that arrive
  water: { rows: [[0, 'sea', 1, 1.05, { len: 2.8 }], [0.35, 'splash', 0.9, 0.65], [0.95, 'splash', 0.8, 0.8], [1.3, 'shove', 0.4, 0.8], [1.55, 'splash', 0.5, 1]] },
  wake: { x: 0.1, of: 'trip', rows: [[0.25, 'sea', 0.8, 1.15, { len: 2.1, soft: 0.15 }], [0.25, 'wood', 0.7, 0.7], [0.95, 'wood', 0.6, 0.8], [1.55, 'splash', 0.4, 1.1], [1.9, 'knock', 0.35, 0.8]], each: [[0.15, 'wood', 0.5, 0.78], [1.5, 'splash', 0.35, 1.2]] },
  wind: { x: 0.72, rows: [[0.05, 'storm', 1, 1, { len: 2.1, soft: 0.2 }], [0.55, 'sheet', 0.7, 1.1], [0.76, 'sheet', 0.7, 1.3], [1.2, 'sheet', 0.6, 0.8]], each: [[-0.17, 'sheet', 0.75, 1.15]] },
  haul: { rows: [...([[0.2, 0.9], [0.9, 1], [1.58, 0.85]] as const).flatMap(([t, r]): Row[] => [[t - 0.05, 'hawser', 0.8, 0.9 * r], [t + 0.05, 'squeak', 0.5, r], [t + 0.05, 'shove', 0.5, 0.7 * r]]), [2.2, 'knock', 0.95, 0.48], [2.2, 'wood', 0.7, 0.6]] },
  taken: { of: 'trip', rows: [], all: [[-0.37, 'sheet', 0.85, 0.95], [0.33, 'slide', 0.65]] },
  cards: { x: 0.5, of: 'trip', rows: [[0.08, 'stroke', 0.6, 0.8], [0.35, 'sheet', 0.45, 0.8], [0.55, 'flick', 0.8], [0.6, 'swish', 0.3], [1.34, 'place', 0.85]], each: [[0.05, 'flick', 0.6], [0.84, 'place', 0.65]] },
  print: { x: 0.38, of: 'trip', rows: [[0.1, 'press', 0.95, 1, { len: 0.9 }], [0.55, 'knock', 0.4, 0.7], [0.95, 'leaf', 0.5], [1, 'slide', 0.5], [1.7, 'place', 0.75], [1.8, 'stroke', 0.5, 1.05]], each: [[-0.28, 'press', 0.6, 1.05, { len: 0.5 }], [0.62, 'slide', 0.4], [1.32, 'place', 0.6]] },
  rubble: { x: 0.28, of: 'trip', rows: [[0.05, 'leather', 0.5, 0.7], [0.3, 'rubble', 0.95, 0.95], [0.62, 'knock', 1, 0.42], [0.7, 'rubble', 0.5, 1.15, { len: 1 }]], each: [[0.34, 'knock', 0.85, 0.48]] },
  earth: { x: 0.25, rows: [[0.2, 'spade', 0.9, 0.95, { len: 0.75 }], [0.78, 'spade', 0.8, 1.1, { len: 0.7 }], [1.15, 'place', 0.8, 0.85], [1.4, 'rubble', 0.2, 1.5, { len: 0.6 }]], each: [[-0.05, 'spade', 0.6, 1.05, { len: 0.6 }], [0.9, 'place', 0.6, 0.9]] },
  ashes: { x: 0.95, of: 'trip', rows: [[0.05, 'puff', 0.7, 0.7], [0.1, 'burn', 0.9, 1.05, { len: 0.85 }], [0.55, 'wings', 0.7, 0.95], [1, 'wings', 0.6, 0.8], [1.18, 'burn', 0.8, 1, { len: 1.15, back: true }], [2.3, 'puff', 0.8, 0.9], [2.33, 'stroke', 0.5, 1.05]], each: [[0.25, 'burn', 0.5, 1.1, { len: 1, back: true }]] },
  arisen: { x: 0.3, of: 'trip', rows: [[0.12, 'wings', 0.6, 0.85], [0.3, 'hearth', 0.4, 0.9, { len: 0.8, soft: 0.2 }], [0.85, 'burn', 0.85, 1, { len: 1.15, back: true }], [1.97, 'puff', 0.8, 0.9], [2, 'stroke', 0.5, 1.05]], each: [[0.55, 'burn', 0.5, 1.1, { len: 1, back: true }]] },

  // Cards that are changed
  spell: { x: 0.5, rows: [[0.08, 'swish', 0.4, 0.7], [0.45, 'stream', 0.8, 0.55, { len: 1.6, to: 1.15, soft: 0.25 }], [2.15, 'place', 0.5]], each: [[-0.05, 'stream', 0.4, 0.7, { len: 1.1, to: 1.2, soft: 0.2 }]] },
  once: { x: 0.95, rows: [[0.05, 'wind', 0.7, 1.1, { len: 0.9 }], [0.35, 'tock', 0.55, 1.3], [0.6, 'tock', 0.55, 1.3], [0.85, 'tock', 0.55, 1.3], [1.1, 'tock', 0.6, 1.3], [1.25, 'stroke', 0.6, 0.9]] },
  circle: { x: 1.15, rows: [[0.14, 'chalk', 0.8, 0.9, { len: 1 }], [0.15, 'swish', 0.3, 0.6], [1.12, 'knock', 0.6, 0.75], [1.16, 'sheet', 0.3, 1.3]] },
  /** The same circle, when it has just kept something out. */
  warded: { x: 0.5, rows: [[0.05, 'chalk', 0.5, 1.4, { len: 0.4 }], [0.28, 'swish', 0.35, 0.9], [0.5, 'knock', 0.95, 0.62], [0.63, 'knock', 0.75, 0.55]], each: [[0, 'knock', 0.7, 0.66]] },
  snuff: { x: 1.15, rows: [[0.32, 'blow', 1], [0.55, 'puff', 0.4, 0.8]] },
  room: { x: 0.5, rows: [[0.15, 'whisper', 0.35, 0.8], [0.5, 'door', 0.6, 0.85], [0.55, 'stream', 0.7, 0.5, { len: 1.5, to: 1, soft: 0.25 }], [0.7, 'storm', 0.4, 0.9, { len: 1.6, soft: 0.4 }], [1.35, 'sheet', 0.5, 0.65], [1.85, 'doorshut', 0.6, 0.9], [1.95, 'crack', 0.5, 0.85]] },
  stone: { x: 1.45, rows: [[0.5, 'scrape', 0.8, 0.55], [0.75, 'bones', 0.5, 0.6], [0.85, 'scrape', 0.75, 0.5], [0.95, 'rubble', 0.25, 1.4, { len: 0.9 }], [1.1, 'bones', 0.5, 0.55], [1.2, 'scrape', 0.7, 0.6], [1.55, 'knock', 0.9, 0.5]], each: [[0.1, 'knock', 0.7, 0.56]] },
  frost: { x: 1.15, rows: [[0, 'breeze', 0.45, 0.7, { len: 2.4, soft: 0.2 }], [0.45, 'crack', 0.8, 0.9], [0.95, 'crack', 0.65, 1.15], [1.4, 'crack', 0.45, 1.3, { len: 0.8 }]] },

  // Cards with an animation of their own
  stampede: { rows: [[0.05, 'snort', 1, 0.9], [0.12, 'shove', 0.35, 0.7], [0.45, 'hooves', 1, 1, { len: 1.5, soft: 0.08 }], [0.55, 'roar', 0.75, 0.92], [0.98, 'knock', 0.7, 0.65], [1, 'shove', 0.7, 0.95], [2.12, 'knock', 1, 0.45], [2.12, 'place', 0.8, 0.8], [2.2, 'snort', 0.35, 1.05, { len: 0.5 }]], of: 'trip', all: [[0, 'knock', 0.9, 0.55], [0.01, 'shove', 0.8, 0.8], [0.02, 'rubble', 0.3, 1.1, { len: 1 }]] },
  arrow: { x: 0.98, of: 'come', rows: [[0.1, 'bow', 0.8, 0.9], [0.58, 'shot', 1], [0.58, 'swish', 0.4, 1.5], [0.7, 'arrow', 1], [1, 'slide', 0.6], [1.1, 'swish', 0.2], [1.72, 'place', 0.7], [1.75, 'stroke', 0.45, 1.1]], each: [[-0.4, 'shot', 0.8, 1.05], [-0.28, 'arrow', 0.85], [0.02, 'slide', 0.5], [0.74, 'place', 0.6]] },
  sunstop: { rows: [[0.1, 'tock', 0.7, 1.05], [0.27, 'tock', 0.7, 1.02], [0.3, 'breeze', 0.35, 0.75, { len: 2.2, soft: 0.5 }], [0.4, 'sheet', 0.7, 0.75], [0.47, 'tock', 0.72, 0.98], [0.5, 'leather', 0.4, 0.8], [0.72, 'tock', 0.76, 0.92], [1.02, 'tock', 0.82, 0.84], [1.3, 'hearth', 0.3, 0.8, { len: 1.4, soft: 0.4 }], [1.4, 'tock', 0.95, 0.68], [2.6, 'sheet', 0.4, 0.9], [2.98, 'place', 0.55, 0.9]] },
  leap: { x: 0.72, of: 'gone', rows: [[0.02, 'growl', 0.85, 0.6, { len: 0.4 }], [0.34, 'swish', 0.5, 0.8], [0.5, 'bark', 1, 0.62], ...crash(0.66, 0.7), [0.7, 'rip', 0.6]], each: [[-0.38, 'swish', 0.45, 0.75], [-0.22, 'bark', 1, 0.7], ...crash(-0.06, 0.7, 1.1), [-0.03, 'rip', 0.6, 1.1]], last: [[0.28, 'bark', 0.8, 0.55], [0.69, 'knock', 0.75, 0.55], [0.76, 'growl', 0.4, 0.62, { len: 0.5 }]] },
  web: { x: 0.62, of: 'trip', rows: [[0, 'swish', 0.55, 1.5], [0.04, 'swish', 0.45, 1.8], [0.18, 'rope', 0.75, 1.5], [0.54, 'rope', 0.8, 1.1], [0.62, 'shove', 0.8, 0.95], [1.18, 'place', 0.8, 0.85], [1.2, 'knock', 0.4, 0.8]], each: [[-0.08, 'rope', 0.6, 1.25], [0.56, 'place', 0.7, 0.9]] },
  box: { rows: [[0.08, 'lid', 0.5], [0.22, 'lid', 0.55, 1.1], [0.34, 'lid', 0.6, 0.95], [0.42, 'hinge', 0.9, 1.5, { len: 0.65 }], [0.55, 'storm', 0.55, 0.72, { len: 1.7, soft: 0.3, low: 900 }], [0.75, 'whisper', 0.6, 0.72], [0.82, 'flick', 0.6], [1.02, 'flick', 0.6], [1.15, 'whisper', 0.55, 0.85], [1.22, 'flick', 0.6], [1.42, 'place', 0.5], [1.62, 'place', 0.5], [1.82, 'place', 0.5], [1.98, 'hinge', 0.4, 1.9, { len: 0.3 }], [2.28, 'lid', 0.9, 0.8], [2.3, 'knock', 0.7, 0.7]] },
  baskets: { x: 0.36, of: 'come', rows: [[0.05, 'wicker', 0.5, 0.9, { len: 0.35 }], [0.38, 'swish', 0.5, 0.6], [0.66, 'knock', 1, 0.42], [0.67, 'wicker', 0.9, 0.7], [0.7, 'rubble', 0.3, 0.9, { len: 0.9 }]], each: [[0.2, 'wicker', 0.45, 1.5, { len: 0.5 }], [0.3, 'place', 0.45, 1.1]] },
  hatch: { x: 0.55, of: 'gone', rows: [[0.04, 'wicker', 0.95, 0.8], [0.38, 'lion', 0.85, 0.7], [0.38, 'twigs', 0.8, 0.8], [0.4, 'storm', 0.35, 0.7, { len: 1, low: 1000 }], [0.52, 'puff', 0.6, 0.8], [0.55, 'burn', 0.7, 1.15, { len: 1 }]], each: [[0.02, 'puff', 0.5, 0.95]] },
  kabuki: { of: 'trip', rows: [...[0.12, 0.38, 0.59, 0.75, 0.87, 0.96].map((t, i): Row => [t, 'knock', 0.45 + 0.08 * i, 1.9 + 0.03 * i]), [1.03, 'yoo', 1], [1.05, 'knock', 0.9, 1.5], [1.08, 'knock', 0.5, 0.5]], all: [[-0.4, 'sheet', 0.7, 0.95], [0.3, 'slide', 0.55]] },

  // Rooms
  erupt: { x: 0.85, of: 'gone', rows: [[0, 'eruption', 1], [0.45, 'rubble', 0.5, 0.85], [0.6, 'eruption', 0.6, 0.62, { len: 2, soft: 0.3, low: 700 }], [0.85, 'burn', 0.9, 0.8, { len: 2 }], [0.95, 'puff', 0.7, 0.7], [1.2, 'hearth', 0.6, 0.8, { len: 1.8 }], [1.9, 'crumple', 0.35, 0.8]] },
  collapse: { x: 0.84, of: 'gone', rows: [[0, 'rubble', 0.55, 0.85, { len: 0.9 }], [0.05, 'bolt', 0.3, 0.75], [0.7, 'rubble', 0.9, 0.8], [0.84, 'knock', 1, 0.45], [0.84, 'twigs', 0.7, 0.8], [0.86, 'crumple', 0.6]], each: [[0, 'knock', 0.95, 0.5], [0.01, 'bones', 0.5, 0.8], [0.02, 'crumple', 0.5, 0.85]] },
  swell: { rows: [[0, 'sea', 1, 0.95, { len: 2.5 }], [0.1, 'storm', 0.35, 0.9, { len: 2, soft: 0.3 }], [0.25, 'splash', 0.9, 0.7], [0.7, 'shove', 0.5, 0.9], [1, 'splash', 0.6, 0.9], [1.05, 'shove', 0.45, 0.8]] },
  trace: { x: 0.78, of: 'come', rows: [[0.02, 'step', 0.35, 0.9], [0.15, 'press', 0.8, 1, { len: 0.7 }], [0.2, 'pencil', 0.6], [0.8, 'slide', 0.7], [1.55, 'place', 0.8], [1.6, 'stroke', 0.5, 1.05]], each: [[0.02, 'slide', 0.5], [0.77, 'place', 0.6]] },
  snowed: { x: 0.85, rows: [[0, 'snow', 0.75, 0.9, { len: 1.4 }], [0, 'breeze', 0.4, 0.75, { len: 2.4, soft: 0.2 }], [0.55, 'crack', 0.75, 0.85], [1.1, 'crack', 0.6, 1.1]] },
  graveyard: { x: 0.4, of: 'trip', rows: [[0, 'breeze', 0.45, 0.7, { len: 2.3, soft: 0.3 }], [0.3, 'spade', 0.85, 0.95, { len: 0.8 }], [0.95, 'spade', 0.7, 1.1, { len: 0.7 }], [1.3, 'place', 0.85, 0.85], [1.6, 'rubble', 0.18, 1.5, { len: 0.5 }]], each: [[-0.1, 'spade', 0.5, 1.1, { len: 0.6 }], [0.9, 'place', 0.6, 0.9]] },
  ripples: { rows: [[0.18, 'drop', 0.9, 0.7], [0.25, 'stream', 0.35, 0.9, { len: 1.9, soft: 0.3 }], [0.42, 'drop', 0.45, 0.95], [0.9, 'drop', 0.5, 1.1], [1.15, 'frog', 0.4, 1, { len: 1 }]] },
};
/** The same animation, for a card that has to sound different. */
export const ALSO: Record<string, Score> = {
  'lute-player': { rows: [[0.06, 'lute', 0.9]] }, orpheus: { rows: [[0.06, 'harp', 1]] }, 'lyre-player': { rows: [[0.06, 'harp', 0.85, 1.15]] }, 'pied-piper': { rows: [[0.04, 'pipe', 0.7]] }, 'snake-charmer': { rows: [[0.06, 'flute', 0.8], [1.2, 'flute', 0.7]] }, 'drummer-boy': { rows: [[0.05, 'roll', 0.9]] },
  'siren-flock': { rows: [[0.02, 'voice', 0.8, 1, { soft: 0.1 }], [0.1, 'sea', 0.3, 0.9, { len: 2, soft: 0.3 }]] }, 'the-scream': { rows: [[0, 'storm', 0.9, 0.85, { len: 2.1, soft: 0.3 }], [0.2, 'storm', 0.4, 1.4, { len: 1.6, soft: 0.5 }]] },
  'hungry-lion': { of: 'gone', rows: (hits) => [[0, 'lion', 1, 0.95], ...chewed(hits)] },
};
