import { store } from './store';

// Everything is a recording. It runs through one graph: effects (with a little museum-hall echo), the visitors in your museum (with more of it) and music, each with its own volume.
let ctx: AudioContext | null = null;
let master: GainNode, fxBus: GainNode, musicBus: GainNode, crowdBus: GainNode;
const loud = (v: number) => (v / 100) ** 2;

function audio(): AudioContext | null {
  if (ctx) return ctx;
  try {
    ctx = new AudioContext();
    master = ctx.createGain(); fxBus = ctx.createGain(); musicBus = ctx.createGain(); crowdBus = ctx.createGain();
    const hall = ctx.createConvolver(), wet = ctx.createGain(), n = Math.floor(ctx.sampleRate * 1.9);
    const echo = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = echo.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2; }
    hall.buffer = echo; wet.gain.value = 0.2;
    fxBus.connect(master); fxBus.connect(hall).connect(wet).connect(master);
    // The visitors are behind you, so the high notes don't reach you.
    const behind = ctx.createBiquadFilter(), far = ctx.createGain(); behind.type = 'lowpass'; behind.frequency.value = 1800; far.gain.value = 0.5;
    crowdBus.connect(behind).connect(master); behind.connect(far).connect(hall);
    musicBus.connect(master); master.connect(ctx.destination);
    applyVolumes();
    void preload();
  } catch { ctx = null; }
  return ctx;
}

export function applyVolumes(): void {
  if (!ctx) return;
  const v = store.volume, t = ctx.currentTime;
  master.gain.setTargetAtTime(loud(v.master), t, 0.03);
  fxBus.gain.setTargetAtTime(loud(v.effects), t, 0.03);
  musicBus.gain.setTargetAtTime(loud(v.music), t, 0.03);
  crowdBus.gain.setTargetAtTime(loud(v.visitors), t, 0.03);
}

// ---- recorded effects -----------------------------------------------------------------------------

/** How many takes there are of each sound. 0 means a single file. */
const CLIPS = {
  slide: 4, place: 3, shove: 3, page: 3, coin: 3, purse: 2,
  shuffle: 0, shut: 0, gavel: 0, slice: 0, latch: 0, knock: 0,
  // The building and the furniture: books, drawers, doors, footsteps, dice and a watch being wound.
  book: 3, open: 0, close: 0, leaf: 4, step: 6, door: 2, doorshut: 3, wood: 5, leather: 2, fan: 2, pack: 2, rattle: 3, dice: 3, chip: 3, key: 2, lock: 0, toggle: 0, wind: 0,
};
/** Recorded in a studio: a wide paintbrush, a scraper, dust sheets, a pencil, a pendulum clock. */
const STUDIO = {
  stroke: 6, scrape: 4, sheet: 5, tock: 2, tick: 2, pencil: 3, sign: 2, puff: 2, rip: 2, rings: 3, swish: 2, flick: 2,
  strike: 0, crumple: 0, clap: 0,
};
/** What the locations sound like: a few seconds of each, out in the world, already faded in and out. The number is the recording's own on BigSoundBank. */
export const OUTSIDE = {
  rubble: 1022, breeze: 155, gale: 146, applause: 21, chain: 359, rain: 2679, cafe: 481, 'cafe-2': 481, hearth: 2857, burn: 987, terns: 267, snow: 3363, eruption: 1023, falls: 219, stream: 823,
  crows: 956, crow: 3464, crickets: 1020, sea: 266, frog: 819, horn: 261, party: 3515, fireworks: 1050, steam: 228, train: 3009, blackbird: 3474, countryside: 97, playground: 2746, ice: 2205, 'ice-2': 2207,
  gallop: 611, neigh: 863, thunder: 3114, 'thunder-2': 3113, market: 3346, sword: 129, dogs: 2953, owl: 1763, organ: 598, spade: 1305, harbour: 1444,
};
/**
 * The visitors: a theatre in the interval (642), a market hall (2562), a party of 25 (684) and a small restaurant (3542) talking, then whispers (3255), coughs (488, 2184, 654, 1423), a sneeze (3439),
 * a creaking floor (518), and shoes on parquet (376) and boards (1515) and heels (2628). The numbers are the recordings' own on BigSoundBank.
 */
export const HALL = { talk: 8, whisper: 5, 'cough-man': 4, 'cough-lady': 3, 'cough-child': 2, sneeze: 0, creak: 6, parquet: 6, boards: 6, heels: 6 };
export type Clip = keyof typeof CLIPS | keyof typeof STUDIO | keyof typeof OUTSIDE | keyof typeof HALL;
const TAKES: Record<Clip, number> = { ...CLIPS, ...STUDIO, ...HALL, ...Object.fromEntries(Object.keys(OUTSIDE).map((k) => [k, 0])) as Record<keyof typeof OUTSIDE, number> };
/** What a visitor has on their feet. */
export type Shoes = 'step' | 'parquet' | 'boards' | 'heels';
export interface Take { buffer: AudioBuffer; start: number; gain: number }
const takes = new Map<string, Take>();

/** Clips come from several packs, so level them out and skip any silence at the front. */
function measure(buffer: AudioBuffer): Take {
  const d = buffer.getChannelData(0), win = Math.floor(buffer.sampleRate * 0.04);
  let top = 0, first = -1;
  for (let i = 0; i < d.length; i += win) {
    let sum = 0;
    const end = Math.min(d.length, i + win);
    for (let k = i; k < end; k++) { sum += d[k] * d[k]; if (first < 0 && Math.abs(d[k]) > 0.02) first = k; }
    top = Math.max(top, Math.sqrt(sum / (end - i)));
  }
  return { buffer, start: Math.max(0, first / buffer.sampleRate - 0.005), gain: Math.min(5, 0.17 / (top || 1)) };
}
/** Sounds that are still to be fetched, the ones needed first in front. */
const queue: [string, string][] = [];
/** Fetch them a few at a time, so neither the disk nor the game is held up by two hundred of them at once. */
async function preload(): Promise<void> {
  queue.push(...Object.entries(TAKES).flatMap(([c, n]) => (n ? Array.from({ length: n }, (_, i) => `${c}-${i + 1}`) : [c]).map((name): [string, string] => [name, c in OUTSIDE ? `rooms/${name}.ogg` : c in HALL ? `hall/${name}.ogg` : `sfx/${name}.${c in STUDIO ? 'wav' : 'ogg'}`])));
  await Promise.all([1, 2, 3].map(async () => { for (let x = queue.shift(); x; x = queue.shift()) await bring(...x); }));
}
async function bring(name: string, file: string): Promise<void> {
  try {
    const r = await fetch(`./audio/${file}`);
    takes.set(name, measure(await ctx!.decodeAudioData(await r.arrayBuffer())));
  } catch { /* Missing clip: that sound just stays silent. */ }
}

const ready = (what: 'effects' | 'visitors' = 'effects') => { const a = audio(); return a && a.state === 'running' && store.volume[what] > 0 ? a : null; };

const lastTake = new Map<Clip, number>();
/** One of the takes of a sound, and never the same twice in a row. If it hasn't been fetched yet, this kind of sound is next. */
export function takeOf(name: Clip): Take | undefined {
  const n = TAKES[name], k = n && ((lastTake.get(name) ?? Math.floor(Math.random() * n)) + 1 + Math.floor(Math.random() * (n - 1))) % n;
  lastTake.set(name, k);
  const which = n ? `${name}-${k + 1}` : name, take = takes.get(which);
  if (!take) { const kin = queue.filter(([x]) => x === which || x.startsWith(`${name}-`)); if (kin.length) queue.unshift(...kin.map((x) => queue.splice(queue.indexOf(x), 1)[0])); }
  return take;
}
/** Whether the game has this sound itself. */
export const isClip = (name: string): name is Clip => name in TAKES;
/** A piece of a longer recording: the file, where it starts, and how long it is. */
export type Stretch = [file: string, at: number, long: number];
let stageBus: DynamicsCompressorNode | undefined;
/** Where the animations play their sounds, as long as there's anything to hear. Several of them can make a lot of noise at once, so nothing gets louder than it should. */
export function stageDoor(): { a: AudioContext; to: AudioNode } | null {
  const a = ready(); if (!a) return null;
  if (!stageBus) { stageBus = a.createDynamicsCompressor(); stageBus.threshold.value = -5; stageBus.knee.value = 2; stageBus.ratio.value = 18; stageBus.attack.value = 0.001; stageBus.release.value = 0.09; stageBus.connect(fxBus); }
  return { a, to: stageBus };
}
/** Read a recording that isn't one of the game's own clips. */
export async function decoded(file: string): Promise<AudioBuffer> { const r = await fetch(`./audio/${file}.ogg`); if (!r.ok) throw new Error(file); return ctx!.decodeAudioData(await r.arrayBuffer()); }

/** `length` cuts a long recording short, with a quick fade. With `side`, it's one of the visitors in your museum, from −1 on the left to 1 on the right. */
function clip(name: Clip, gain = 1, delay = 0, rate = 1, length = 0, side?: number): void {
  const a = ready(side === undefined ? 'effects' : 'visitors'), take = a && takeOf(name);
  if (!a || !take) return;
  const s = a.createBufferSource(), g = a.createGain();
  s.buffer = take.buffer; s.playbackRate.value = rate * (0.96 + Math.random() * 0.08); g.gain.value = take.gain * gain;
  if (side === undefined) s.connect(g).connect(fxBus); else { const from = a.createStereoPanner(); from.pan.value = side; s.connect(g).connect(from).connect(crowdBus); }
  const at = a.currentTime + delay;
  s.start(at, take.start);
  if (length) { g.gain.setTargetAtTime(0, at + length, 0.05); s.stop(at + length + 0.4); }
}

/** What each location sounds like. You hear it when its curtains open, and whenever its rule does something. */
export const VOICES: Record<string, (k: number) => void> = {
  'ruined-gallery': (k) => clip('rubble', 0.55 * k),
  'abbey-in-the-oaks': (k) => { clip('breeze', 0.5 * k); clip('crow', 0.22 * k, 0.9, 0.9); },
  'opera-stage': (k) => clip('applause', 0.5 * k),
  // A boat pulled up the sand, and the sea behind it.
  'homeward-beach': (k) => { clip('sea', 0.5 * k, 0, 1.12); clip('shove', 0.6 * k, 0.5, 0.8); clip('terns', 0.25 * k, 0.9); },
  // Hammers on hot iron, and the engine that drives the rollers.
  'iron-works': (k) => { clip('steam', 0.5 * k); for (const [t, r] of [[0.25, 0.6], [0.7, 0.56], [1.15, 0.62]]) clip('sword', 0.35 * k, t, r); clip('hearth', 0.5 * k, 0.3, 0.8); },
  'prison-of-stairs': (k) => clip('chain', 0.8 * k, 0, 0.9),
  'rainy-street': (k) => clip('rain', 0.6 * k),
  'night-cafe': (k) => clip('cafe', 0.65 * k),
  'hall-of-embers': (k) => clip('hearth', 0.75 * k),
  'chalk-cliffs': (k) => clip('terns', 0.6 * k),
  'snowy-pass': (k) => clip('snow', 0.75 * k),
  'smoking-summit': (k) => { clip('eruption', 0.4 * k, 0, 0.75); clip('gale', 0.3 * k); },
  'titans-goblet': (k) => clip('falls', 0.5 * k),
  'northern-lights': (k) => { clip('gale', 0.45 * k, 0, 1.1); clip('ice-2', 0.3 * k, 1.1); },
  'moonlit-river': (k) => clip('stream', 0.6 * k),
  'field-of-crows': (k) => clip('crows', 0.55 * k),
  // Old beams leaning on each other.
  'crooked-town': (k) => { for (const [t, r] of [[0, 0.62], [0.45, 0.8], [0.95, 0.55]]) clip('wood', 0.8 * k, t, r); clip('breeze', 0.25 * k, 0.2, 0.85); },
  // The hut's door, a few steps from the water.
  'bathing-hut': (k) => { clip('door', 0.8 * k); clip('sea', 0.4 * k, 0.3, 1.05); },
  'sheringham-beach': (k) => { clip('gale', 0.35 * k, 0, 0.95); clip('sea', 0.5 * k, 0, 0.88); },
  // Boats hauled up from the beach.
  'sheringham-gap': (k) => { clip('shove', 0.7 * k, 0, 0.75); clip('shove', 0.6 * k, 0.6, 0.85); clip('terns', 0.35 * k, 0.2, 1.05); },
  // A whole beach of children, somebody's dog, and the sea they came for.
  'ramsgate-sands': (k) => { clip('playground', 0.45 * k, 0, 0.96); clip('sea', 0.35 * k); clip('dogs', 0.14 * k, 0.9, 1.15); },
  // Masons at work.
  'unfinished-tower': (k) => { for (const [t, r] of [[0, 1.5], [0.34, 1.4], [0.68, 1.55]]) clip('knock', 0.7 * k, t, r); clip('rubble', 0.35 * k, 0.9, 1.1); },
  'starry-village': (k) => { clip('crickets', 0.38 * k); clip('owl', 0.16 * k, 1); },
  'isle-of-the-dead': (k) => { clip('sea', 0.5 * k, 0, 0.78); clip('breeze', 0.25 * k, 0.4, 0.8); },
  'erupting-mountain': (k) => { clip('eruption', 1 * k); clip('rubble', 0.55 * k, 0.6, 0.85); },
  'river-bend': (k) => clip('stream', 0.65 * k, 0, 1.12),
  'falling-city': (k) => { clip('rubble', 0.95 * k, 0, 0.78); clip('thunder-2', 0.3 * k, 0.2, 0.8); },
  'lily-pond': (k) => clip('frog', 0.5 * k),
  'last-voyage': (k) => { clip('horn', 0.38 * k, 0, 0.85); clip('sea', 0.3 * k); },
  'painters-studio': (k) => { clip('stroke', 0.7 * k, 0, 0.9); clip('stroke', 0.7 * k, 0.34, 1.05); clip('pencil', 0.7 * k, 0.75); },
  'masked-ball': (k) => clip('party', 0.6 * k),
  'falling-rocket': (k) => clip('fireworks', 0.65 * k),
  'steam-railway': (k) => { clip('train', 0.55 * k); clip('steam', 0.35 * k, 0.3); },
  'sunday-island': (k) => { clip('countryside', 0.4 * k); clip('blackbird', 0.3 * k, 0.4); },
  'mirror-bar': (k) => clip('cafe-2', 0.65 * k),
  playground: (k) => clip('playground', 0.6 * k),
  'sea-of-ice': (k) => { clip('ice', 0.8 * k, 0, 0.85); clip('ice-2', 0.7 * k, 1.1, 0.8); },
  'great-hall': (k) => { for (const t of [0, 0.42, 0.84]) clip('step', 0.6 * k, t, 0.92); clip('doorshut', 0.5 * k, 1.2, 0.8); },
  'slow-ford': (k) => { clip('stream', 0.6 * k, 0, 0.88); clip('neigh', 0.2 * k, 0.8, 0.95); },
  'horse-fair': (k) => { clip('gallop', 0.7 * k); clip('neigh', 0.38 * k, 0.5); },
  'last-day': (k) => clip('thunder', 0.8 * k, 0, 0.85),
  'silent-sphinx': (k) => clip('breeze', 0.5 * k, 0, 0.8),
  'waters-of-forgetting': (k) => clip('falls', 0.5 * k, 0, 0.82),
  'lonely-shore': (k) => clip('sea', 0.6 * k),
  // A great door, and what's behind it.
  'golden-castle': (k) => { clip('key', 0.6 * k); clip('door', 0.6 * k, 0.35, 0.85); clip('purse', 0.7 * k, 1); },
  'quiet-bedroom': (k) => { for (const t of [0, 0.95, 1.9]) clip('tock', 0.5 * k, t); clip('crickets', 0.16 * k); },
  'hunting-wood': (k) => { clip('dogs', 0.5 * k); clip('gallop', 0.4 * k, 0.3); },
  'storm-city': (k) => { clip('thunder-2', 0.8 * k); clip('rain', 0.4 * k); },
  'quiet-town': (k) => clip('countryside', 0.4 * k),
  'carpet-bazaar': (k) => clip('market', 0.6 * k),
  // Animals of every kind, some of them a long way off.
  'first-garden': (k) => { clip('stream', 0.24 * k); clip('frog', 0.3 * k, 0.1); clip('blackbird', 0.26 * k, 0.5, 0.9); clip('neigh', 0.15 * k, 1.1, 1.1); },
  // A pencil here and a brush there, and somebody walking between the easels.
  'copyists-room': (k) => { clip('step', 0.4 * k, 0, 0.9); clip('step', 0.4 * k, 0.5, 0.95); clip('pencil', 0.8 * k, 0.3); clip('stroke', 0.6 * k, 0.8); },
  // A palace over the sea, and a door that opens by itself.
  'enchanted-castle': (k) => { clip('sea', 0.4 * k, 0, 0.84); clip('blackbird', 0.2 * k, 0.5, 0.78); clip('door', 0.5 * k, 0.9, 0.72); },
  // Two careful steps down, and somebody whispering in the next room.
  'listening-stairs': (k) => { clip('step', 0.4 * k, 0, 0.88); clip('step', 0.35 * k, 0.55, 0.94); clip('whisper', 0.7 * k, 0.9); clip('whisper', 0.5 * k, 1.5, 1.1); },
  // Loose stones, and something very large breathing out at the back of the cave.
  'dragons-den': (k) => { clip('rubble', 0.4 * k, 0, 0.75); clip('burn', 0.6 * k, 0.5, 0.6); clip('eruption', 0.3 * k, 0.6, 0.55); },
  // An afternoon outside, after a very large meal.
  'land-of-plenty': (k) => { clip('countryside', 0.35 * k, 0, 0.94); clip('rattle', 0.5 * k, 0.4, 0.8); clip('coin', 0.5 * k, 0.8, 0.9); clip('coin', 0.45 * k, 0.95); },
  // Morning over the fjord.
  'rising-sun': (k) => { clip('sea', 0.4 * k, 0, 1.2); clip('blackbird', 0.32 * k, 0.3, 1.05); clip('terns', 0.16 * k, 1.1, 1.1); },
  // The chains take the weight, and the planks come down over the canal.
  drawbridge: (k) => { clip('chain', 0.6 * k, 0, 1.1); clip('stream', 0.25 * k); clip('wood', 0.9 * k, 1, 0.6); clip('wood', 0.7 * k, 1.25, 0.7); },
  // Fresh snow under somebody's sandals, and hardly any wind.
  'snowbound-village': (k) => { clip('snow', 0.7 * k, 0, 0.9); clip('breeze', 0.2 * k, 0.3, 0.75); clip('ice-2', 0.2 * k, 1.2, 1.15); },
  // Ropes and planks that give a little with every step, a long way above the birds.
  'swaying-bridge': (k) => { for (const [t, r] of [[0, 1.2], [0.5, 1.35], [1.05, 1.15]]) clip('wood', 0.7 * k, t, r); clip('breeze', 0.35 * k, 0, 0.95); clip('blackbird', 0.12 * k, 0.9, 1.1); },
  // A gust, and a letter that gets away.
  'windy-road': (k) => { clip('gale', 0.6 * k, 0, 1.12); clip('page', 0.6 * k, 0.4, 1.1); clip('leaf', 0.55 * k, 0.75, 1.2); clip('page', 0.4 * k, 1.1, 1.3); },
  // A boat on dark water, in summer.
  'firefly-river': (k) => { clip('stream', 0.4 * k, 0, 0.85); clip('crickets', 0.3 * k, 0.2, 1.05); clip('frog', 0.14 * k, 1, 0.9); },
  // Swords, and thousands of people who like that.
  arena: (k) => { clip('applause', 0.45 * k, 0, 0.8); clip('sword', 0.6 * k, 0.3, 0.9); clip('sword', 0.5 * k, 0.75, 1.05); },
  // Plaster scraped smooth, and a cast set down on its stand.
  'plaster-casts': (k) => { clip('scrape', 0.6 * k, 0, 1.15); clip('scrape', 0.5 * k, 0.4, 0.95); clip('knock', 0.6 * k, 0.9, 0.8); clip('rubble', 0.16 * k, 0.95, 1.3); },
  // Thirteen at a table, and the hour striking.
  'last-supper': (k) => { clip('cafe', 0.4 * k, 0, 0.85); clip('strike', 0.6 * k, 0.7, 0.8); },
  'hall-of-the-slain': (k) => { clip('sword', 0.7 * k); clip('sword', 0.6 * k, 0.38, 0.82); },
  'cabinet-of-wonders': (k) => { clip('key', 0.5 * k); clip('wood', 0.7 * k, 0.4, 0.9); clip('wood', 0.7 * k, 0.8, 1.05); clip('leaf', 0.6 * k, 1.1); },
  'ninth-wave': (k) => { clip('sea', 0.95 * k, 0, 0.9); clip('gale', 0.4 * k); },
  // Wind in the branches, and the petals it shakes off.
  'almond-orchard': (k) => { clip('breeze', 0.55 * k, 0, 1.2); clip('leaf', 0.35 * k, 0.5, 1.2); clip('leaf', 0.3 * k, 1.05, 1.35); },
  'white-church': (k) => clip('organ', 0.5 * k),
  // Somebody is digging, a little way off.
  'old-cemetery': (k) => { clip('spade', 0.6 * k, 0.2, 0.9); clip('breeze', 0.4 * k, 0, 0.8); },
  // Old leaves underfoot, and a bird somewhere among all those trunks.
  'beech-grove': (k) => { clip('leaf', 0.55 * k, 0, 0.85); clip('leaf', 0.5 * k, 0.55, 0.95); clip('breeze', 0.3 * k, 0.1, 0.9); clip('blackbird', 0.26 * k, 0.9, 0.95); },
  // Hardly a ripple.
  'still-lake': (k) => { clip('stream', 0.22 * k, 0, 0.6); clip('breeze', 0.22 * k, 0.2, 0.7); clip('terns', 0.1 * k, 1.1, 0.85); },
  // A procession crosses the square.
  venice: (k) => { clip('organ', 0.3 * k); for (const t of [0.1, 0.55, 1, 1.45]) clip('step', 0.5 * k, t, 0.88); clip('market', 0.2 * k, 0.2, 0.9); },
  whitby: (k) => clip('harbour', 0.7 * k),
  'architects-dream': (k) => { clip('pencil', 0.9 * k); clip('pencil', 0.8 * k, 0.28, 0.9); clip('page', 0.6 * k, 0.75); },
};
const spoken = new Map<string, number>();

/** Gains that follow each other quickly are painted a little faster each time, so a long chain builds up. */
let run = 0, lastGain = 0;

/** What opens in front of you, and what it's made of. */
export type Sheet = 'picture' | 'room' | 'cards' | 'folio' | 'note' | 'silent';

export const sound = {
  pick: () => clip('flick', 0.35),
  draw: () => { clip('slide', 0.7); clip('swish', 0.12); },
  shuffle: () => clip('shuffle', 0.6),
  /** A small frame going up on the wall. */
  hang: () => { clip('place', 0.9); clip('knock', 0.5, 0.05); },
  /** A card lifts off the wall and turns over. */
  reveal: () => { clip('swish', 0.3); clip('flick', 0.9, 0.14); clip('sheet', 0.5, 0.1); },
  /** The dust sheet comes off. */
  unveil: () => clip('sheet', 1),
  /** One stroke of paint going on. */
  gain: () => {
    const now = performance.now();
    run = now - lastGain < 1500 ? Math.min(run + 1, 8) : 0;
    lastGain = now;
    clip('stroke', 0.95, 0, 0.85 + run * 0.07);
  },
  /** Paint being scraped off. */
  loss: () => clip('scrape', 0.7, 0, 0.8),
  /** It catches, burns away, and what's left of the frame falls. */
  destroy: () => { clip('puff', 0.7, 0, 0.7); clip('burn', 1, 0.04, 1.05); clip('crumple', 0.35, 0.3, 0.8); clip('knock', 0.5, 0.95, 0.7); },
  /** A location, by name. Never twice in a row for one thing it does. */
  voice: (id: string, k = 1) => {
    const now = performance.now();
    if (now - (spoken.get(id) ?? -1e9) < 2400) return;
    spoken.set(id, now); VOICES[id]?.(k);
  },
  /** A room is about to do something: the clock leans in, and then you hear the place itself. */
  due: (id: string) => { clip('tock', 0.7, 0, 0.8); clip('tock', 0.8, 0.42, 0.8); setTimeout(() => sound.voice(id, 1.15), 640); },
  /** Someone locks a room behind them. */
  bolt: () => { clip('key', 0.6); clip('lock', 0.8, 0.3); },
  /** Midnight, and the last hour before dawn. */
  owl: () => clip('owl', 0.3, 0.5), dawn: () => clip('blackbird', 0.34, 0.6),
  discard: () => { clip('crumple', 0.8); clip('swish', 0.25, 0.35); },
  move: () => { clip('shove', 0.9); clip('swish', 0.25); },
  arrive: () => clip('place', 0.9),
  /** A card slides out of a hand and is laid face down. */
  lay: () => { clip('slide', 0.6); clip('place', 0.75, 0.4); },
  /** Earth going onto a card, and coming off one again. */
  bury: () => { clip('slide', 0.7); clip('spade', 0.75, 0.5, 0.95, 0.9); },
  exhume: () => { clip('spade', 0.8, 0, 1.08, 0.7); clip('place', 0.9, 0.62); },
  /** A new picture being painted. */
  create: () => { clip('stroke', 0.8, 0, 0.8); clip('stroke', 0.8, 0.2, 0.95); clip('stroke', 0.7, 0.38, 1.1); },
  back: () => { clip('slide', 0.9); clip('page', 0.4, 0.08); },
  /** Curtains drawn back along a rail. */
  room: () => { clip('rings', 0.6); clip('sheet', 1.3, 0.04, 0.62); clip('rings', 0.5, 0.22); clip('sheet', 1, 0.4, 0.7); clip('knock', 0.5, 0.95, 0.8); },
  /** The big curtain, before a match. */
  curtain: () => { clip('rings', 0.5); clip('sheet', 1.2, 0.05, 0.55); clip('sheet', 0.9, 0.42, 0.62); },
  /** The clock moves on and the candles are lit. */
  clock: () => { clip('tock', 0.8); clip('tock', 0.8, 0.45); clip('strike', 0.45, 0.62); },
  tickTock: () => { clip('tick', 0.8); clip('tick', 0.7, 0.2); },
  /** The last seconds of an hour against another person. */
  tick10: () => clip('tick', 0.55),
  tock10: () => clip('tock', 0.4),
  /** Somebody is at the door. */
  visitor: () => { clip('knock', 0.9); clip('knock', 0.85, 0.22); clip('knock', 0.95, 0.46); clip('door', 0.5, 1, 1, 0.8); },
  touch: () => { clip('knock', 0.7); clip('knock', 0.5, 0.11, 1.15); clip('sheet', 0.5, 0.18); },
  /** Somebody in the lobby is ready. */
  knock: () => { clip('knock', 0.6); clip('knock', 0.5, 0.2); },
  tick: () => clip('pencil', 0.8),
  /** The patron signs, and it's settled. */
  paid: () => { clip('sign', 0.9); clip('gavel', 0.7, 0.75); },
  stake: () => { clip('purse', 1); clip('coin', 0.8, 0.22); clip('coin', 0.8, 0.36); },
  coin: () => clip('coin', 0.7),
  buy: () => { clip('gavel', 1); clip('gavel', 0.9, 0.24); clip('purse', 0.8, 0.5); },
  /** Two blades drawn, and a third stroke that settles it. */
  duel: () => { clip('slice', 0.55, 0, 1.25); clip('slice', 0.6, 0.13, 0.95); clip('knock', 0.5, 0.2, 1.5); },
  veil: () => { clip('sheet', 0.9, 0, 0.7); clip('sheet', 0.5, 0.22, 0.9); },
  /** A Trap snaps shut. */
  trap: () => { clip('latch', 1, 0, 0.9); clip('shut', 0.6, 0.05, 1.35); clip('chain', 0.16, 0.1, 1.3); },
  /** Two dull knocks on wood. */
  blocked: () => { clip('knock', 0.9, 0, 0.62); clip('knock', 0.7, 0.13, 0.55); },
  snuff: () => clip('puff', 0.5),
  // A pencil at work, a sheet rolled up and put away, and a chisel on marble.
  sketch: () => { clip('pencil', 1); clip('pencil', 0.9, 0.22, 1.12); clip('page', 0.5, 0.4); },
  banish: () => { clip('sheet', 0.6, 0, 1.25); clip('slide', 0.6, 0.45); clip('shut', 0.35, 0.72, 1.2); },
  dream: () => { clip('sheet', 0.5, 0, 0.6); clip('page', 0.4, 0.2, 0.75); },
  stone: () => { clip('scrape', 0.8, 0, 0.62); clip('knock', 0.8, 0.16, 1.5); clip('knock', 0.6, 0.34, 1.3); },
  steal: () => { clip('shove', 0.9); clip('shut', 0.8, 0.2); },
  transform: () => { clip('scrape', 0.5, 0, 1.1); clip('stroke', 0.9, 0.25, 0.85); clip('stroke', 0.8, 0.45); },
  /** Canvas being pulled out of shape. */
  distort: () => { clip('leather', 0.9, 0, 0.62); clip('sheet', 0.7, 0.12, 0.55); clip('stroke', 0.6, 0.42, 0.7); },
  press: () => { clip('latch', 0.35); clip('wood', 0.2, 0.05); },
  /** Winding the watch on to the next hour. */
  wind: () => { clip('wind', 0.6, 0, 1.15, 0.6); clip('latch', 0.3, 0.55); },
  // ---- the furniture: menus, shelves, drawers and doors
  tap: () => clip('leather', 0.45),
  token: () => clip('chip', 0.45),
  toggle: () => clip('toggle', 0.5),
  notch: () => clip('tick', 0.16, 0, 1.3),
  drawer: () => clip('wood', 0.45),
  plaque: () => { clip('wood', 0.3, 0, 1.25); clip('knock', 0.25, 0.05, 1.4); },
  frame: () => { clip('wood', 0.45, 0, 0.9); clip('knock', 0.4, 0.09, 1.2); },
  effect: () => { clip('sheet', 0.5, 0, 1.1); clip('stroke', 0.45, 0.2, 0.8); },
  leaf: () => clip('leaf', 0.35),
  daub: () => clip('stroke', 0.32, 0, 1.15),
  /** A card is enhanced: two strokes of the brush, and it goes back in its frame. */
  gild: () => { clip('stroke', 0.55, 0, 0.95); clip('stroke', 0.5, 0.26, 1.12); clip('place', 0.8, 0.6); },
  takeUp: () => { clip('slide', 0.35, 0, 1.2); clip('latch', 0.3, 0.09, 1.2); },
  write: () => clip('pencil', 0.22, 0, 1.2, 0.16),
  copy: () => { clip('sign', 0.7); clip('leaf', 0.3, 0.5); },
  dice: () => { clip('rattle', 0.6, 0, 1, 0.5); clip('dice', 0.75, 0.5); },
  takeBook: () => { clip('leather', 0.4); clip('book', 0.6, 0.09); },
  openBook: () => { clip('open', 0.6); clip('page', 0.45, 0.12); },
  closeBook: () => clip('close', 0.7),
  /** Up to one shelf of the bookcase, or back from it. */
  stepUp: () => { clip('step', 0.36); clip('leather', 0.3, 0.17); },
  browse: () => { clip('step', 0.35); clip('open', 0.6, 0.25); clip('page', 0.5, 0.4); clip('page', 0.4, 0.68, 1.1); },
  addCard: () => { clip('slide', 0.5); clip('place', 0.55, 0.1); },
  removeCard: () => { clip('flick', 0.4); clip('slide', 0.45, 0.06, 0.88); },
  unpack: () => { clip('pack', 0.6); clip('fan', 0.5, 0.4); },
  steps: () => { clip('step', 0.45); clip('step', 0.4, 0.3); },
  walkIn: () => { clip('door', 0.45, 0, 1, 0.7); clip('step', 0.4, 0.45); clip('step', 0.33, 0.76); },
  shutDoor: () => { clip('step', 0.35); clip('doorshut', 0.45, 0.24); },
  /** The door won't open. */
  stay: () => { clip('lock', 0.55); },
  unlock: () => { clip('key', 0.5); clip('door', 0.5, 0.34, 0.92); clip('step', 0.4, 0.85); },
  retreat: () => { clip('step', 0.5); clip('step', 0.45, 0.24); clip('doorshut', 0.6, 0.5); clip('lock', 0.5, 0.95); },
  /** Somebody walks past behind you, or comes in. */
  tread: (side: number, shoes: Shoes = 'step', rate = 0.92) => clip(shoes, shoes === 'step' ? 0.42 : 0.36, 0, rate, 0, side),
  /** One of those who stand there coughs, whispers, turns a page, or shifts from one foot to the other. */
  fidget,
  comeIn: (side: number) => clip('door', 0.4, 0, 0.95, 0.8, side),
  /** What the visitors sound like, for whoever is setting how loud they are. */
  visitors: () => { [0, 0.45, 0.9].forEach((at) => clip('parquet', 0.36, at, 0.95, 0, -0.4 + at)); if (!talking.size) chat(9); },
  overFrame: () => clip('wood', 0.1, 0, 1.2),
  overBook: () => clip('leather', 0.11, 0, 1.15),
  overCard: () => clip('flick', 0.09, 0, 1.2),
  openSheet: (kind: Sheet) => {
    if (kind === 'picture') { clip('place', 0.35, 0, 1.15); clip('swish', 0.16, 0.05); }
    else if (kind === 'room') clip('door', 0.3, 0, 1.1, 0.5);
    else if (kind === 'cards') clip('fan', 0.6);
    else if (kind === 'folio') { clip('leather', 0.5); clip('leaf', 0.3, 0.12); }
    else if (kind === 'note') clip('leaf', 0.45);
  },
  closeSheet: (kind: Sheet) => {
    if (kind === 'picture') clip('place', 0.4, 0, 0.9);
    else if (kind === 'room') clip('doorshut', 0.25, 0, 1.1);
    else if (kind === 'cards') clip('pack', 0.45);
    else if (kind === 'folio') clip('close', 0.5);
    else if (kind === 'note') clip('leaf', 0.3, 0, 0.9);
  },
  /** An organ, as the Lady plays one, and the hammer that settles it. */
  claim: () => { clip('organ', 0.55); clip('gavel', 0.8, 0.12); },
  verdict: (won: boolean) => (won ? clip('gavel', 0.9) : clip('shut', 0.5)),
  win: () => { clip('clap', 1); clip('purse', 0.8, 0.9); },
  lose: () => { clip('puff', 0.5); clip('shut', 0.7, 0.8); },
};

// ---- the visitors in your museum --------------------------------------------------------------------

/** What people standing in front of a painting do, and how often next to the others. A cough belongs to whoever has it. */
const FIDGETS: [what: Fidget, often: number][] = [['creak', 5], ['coat', 5], ['whisper', 4], ['page', 4], ['cough', 3], ['pencil', 2], ['coin', 2], ['cane', 1], ['sneeze', 0.6]];
type Fidget = 'creak' | 'coat' | 'whisper' | 'page' | 'cough' | 'pencil' | 'coin' | 'cane' | 'sneeze';
export type Voice = 'man' | 'lady' | 'child';
const DO: Record<Fidget, (side: number, who: Voice) => void> = {
  creak: (side) => clip('creak', 0.42, 0, 0.85 + Math.random() * 0.2, 0, side),
  coat: (side) => clip(Math.random() < 0.5 ? 'swish' : 'sheet', 0.4, 0, 0.85 + Math.random() * 0.2, 0.7, side),
  whisper: (side) => { clip('whisper', 0.55, 0, 0.92 + Math.random() * 0.2, 0, side); if (Math.random() < 0.5) clip('whisper', 0.42, 1.9, 1.08, 0, side + 0.08); },
  page: (side) => { clip('leaf', 0.45, 0, 0.92, 0, side); if (Math.random() < 0.4) clip('page', 0.4, 0.8, 0.95, 0, side); },
  cough: (side, who) => clip(`cough-${who}`, who === 'child' ? 0.3 : 0.36, 0, 0.95 + Math.random() * 0.1, 0, side),
  pencil: (side) => { clip('pencil', 0.5, 0, 0.95, 0, side); clip('pencil', 0.42, 0.7, 1.05, 0, side); },
  coin: (side) => { clip('coin', 0.36, 0, 0.9, 0, side); if (Math.random() < 0.5) clip('coin', 0.28, 0.32, 1, 0, side); },
  cane: (side) => { clip('knock', 0.34, 0, 0.8, 0, side); clip('knock', 0.26, 0.62, 0.84, 0, side); },
  sneeze: (side, who) => clip('sneeze', 0.3, 0, who === 'man' ? 0.82 : who === 'child' ? 1.16 : 1, 0, side),
};
let lately: Fidget[] = [];
/** One of the visitors does something small. The last three things anybody did don't come up again yet. */
function fidget(side: number, who: Voice): void {
  const free = FIDGETS.filter(([what]) => !lately.includes(what));
  let at = Math.random() * free.reduce((n, [, often]) => n + often, 0);
  const [what] = free.find(([, often]) => (at -= often) < 0) ?? free[0];
  lately = [what, ...lately].slice(0, 3);
  DO[what](side, who);
}

/** Two pieces of each recording of people talking, in this order. */
const HALLS = 4;
let people = 0, next = 0, halls: number[] = [];
const talking = new Set<{ s: AudioBufferSourceNode; g: GainNode }>();
/**
 * People talking, too far behind you to make out a word. A few of them say something for a while, somewhere in the hall, and then it's quiet until others do.
 * Each time it's a different recording from the last two, from another moment in it.
 */
function chat(n: number): number {
  const a = ready('visitors'), free = Array.from({ length: HALLS }, (_, i) => i).filter((i) => !halls.includes(i)), hall = free[Math.floor(Math.random() * free.length)];
  const take = takes.get(`talk-${2 * hall + 1 + Math.floor(Math.random() * 2)}`);
  // One person alone doesn't talk.
  if (!a || !take || n < 2) return 1;
  halls = [hall, ...halls].slice(0, 2);
  const rate = 0.88 + Math.random() * 0.16, length = between(4.5, Math.min(10, (take.buffer.duration - 0.2) / rate)), at = a.currentTime, s = a.createBufferSource(), g = a.createGain(), from = a.createStereoPanner(), one = { s, g };
  s.buffer = take.buffer; s.playbackRate.value = rate; from.pan.value = between(-0.7, 0.7);
  const loudest = take.gain * (0.26 + 0.07 * n) * between(0.7, 1);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loudest, at + length * 0.3); g.gain.setValueAtTime(loudest, at + length * 0.6); g.gain.linearRampToValueAtTime(0, at + length);
  s.connect(g).connect(from).connect(crowdBus);
  s.start(at, Math.random() * Math.max(0, take.buffer.duration - 0.1 - length * rate)); s.stop(at + length + 0.05);
  talking.add(one); s.onended = () => talking.delete(one);
  return length;
}
const between = (a: number, b: number) => a + Math.random() * (b - a);
/** After each other with a pause between them. In a full hall the next ones start before the last ones are done. */
function talk(): void { const length = chat(people); next = window.setTimeout(talk, 1000 * Math.max(1, length + between(1.5, 9) - people * 0.6)); }
/** This many people are in the hall. None at all is silence. */
export function murmur(n: number): void {
  people = n;
  if (n && !next) next = window.setTimeout(talk, 700);
  else if (!n) {
    clearTimeout(next); next = 0;
    for (const { s, g } of talking) { const t = ctx!.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.15); s.stop(t + 0.8); }
  }
}

// ---- music ----------------------------------------------------------------------------------------

export interface Track { file: string; title: string; composer: string; player?: string; source: string; /** Levels the recordings out, measured from each file. */ gain: number }
const wiki = 'https://commons.wikimedia.org/wiki/File:', pictures = wiki + 'Modest_Mussorgsky_-_pictures_at_an_exhibition_-_';
const musopen = 'a Musopen recording';
export const TRACKS: Record<string, Track> = {
  menu: { file: 'forget-me-not.ogg', title: 'Forget Me Not', composer: 'Kistol', source: 'https://opengameart.org/content/forget-me-not', gain: 1.1 },
  promenade: { file: 'promenade.ogg', title: 'Pictures at an Exhibition: Promenade', composer: 'Modest Mussorgsky', player: musopen, source: pictures + 'promenade_-_allegro_giusto,_nel_modo_russico_senza_allegrezza,_ma.ogg', gain: 0.53 },
  tuileries: { file: 'tuileries.ogg', title: 'Pictures at an Exhibition: Tuileries', composer: 'Modest Mussorgsky', player: musopen, source: pictures + 'iii._tuileries_-_allegretto_non_troppo,_capriccioso.ogg', gain: 1.9 },
  chicks: { file: 'chicks.ogg', title: 'Pictures at an Exhibition: Ballet of the Unhatched Chicks', composer: 'Modest Mussorgsky', player: musopen, source: pictures + 'v._ballet_des_poussins_dans_leurs_coques_-_scherzino._vivo_leggiero.ogg', gain: 2.7 },
  limoges: { file: 'limoges.ogg', title: 'Pictures at an Exhibition: The Market at Limoges', composer: 'Modest Mussorgsky', player: musopen, source: pictures + 'vii._limoges._le_marche_-_allegretto_vivo,_sempre_scherzando.ogg', gain: 0.85 },
  hut: { file: 'hut.ogg', title: 'Pictures at an Exhibition: The Hut on Hen’s Legs', composer: 'Modest Mussorgsky', player: musopen, source: pictures + 'ix._la_cabane_sur_des_pattes_de_poule_-_allegro_con_brio,_feroce_-_andante_mosso_-_allegro_molto.ogg', gain: 0.61 },
  gate: { file: 'gate.ogg', title: 'Pictures at an Exhibition: The Great Gate of Kiev', composer: 'Modest Mussorgsky', player: musopen, source: pictures + 'x._la_grande_porte_de_kiev_-_allegro_alla_breve._maestoso._con_grandezza.ogg', gain: 0.41 },
  winter: { file: 'winter.ogg', title: 'Winter, 1st movement', composer: 'Antonio Vivaldi', player: 'the USAF Concert Band', source: wiki + 'Vivaldi_Winter_mvt_1_Allegro_non_molto_-_The_USAF_Concert.ogg', gain: 2 },
  hungarian: { file: 'hungarian.mp3', title: 'Hungarian Dance No. 1', composer: 'Johannes Brahms', player: 'the USAF Strolling Strings', source: wiki + 'Hungarian_Dance_No._1_-_Strolling_Strings_-_United_States_Air_Force_Band.mp3', gain: 1.15 },
  holberg: { file: 'holberg.mp3', title: 'Holberg Suite: Praeludium', composer: 'Edvard Grieg', player: 'the US Marine Chamber Orchestra', source: 'https://commons.wikimedia.org/wiki/File:Grieg%27s_Suite_for_Strings,_Op._40,_%22From_Holberg%E2%80%99s_Time%22_-_I._Praeludium_-_Chamber_Orchestra_-_United_States_Marine_Band.mp3', gain: 1.85 },
  mountain: { file: 'mountain.ogg', title: 'In the Hall of the Mountain King', composer: 'Edvard Grieg', player: 'the Musopen Symphony', source: wiki + 'Musopen_-_In_the_Hall_Of_The_Mountain_King.ogg', gain: 0.75 },
};
const SCENES = {
  /** One quiet piece that loops without a gap. */
  menu: ['menu'],
  match: ['promenade', 'winter', 'limoges', 'hungarian', 'hut', 'holberg', 'tuileries', 'gate', 'chicks'],
  /** Starts on tiptoe and ends at a gallop, much like a last hour. */
  last: ['mountain'],
};
export type Scene = keyof typeof SCENES;

interface Playing { gain: GainNode; stop(): void; el?: HTMLAudioElement }
let scene: Scene | null = null, at = 0, current: Playing | null = null, ticket = 0;
export let nowPlaying: Track | null = null;
export const canSkip = () => !!scene && SCENES[scene].length > 1;
const listeners = new Set<() => void>();
export const onTrack = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

function fadeOut(p: Playing | null, secs: number): void {
  if (!p || !ctx) return;
  p.gain.gain.setTargetAtTime(0, ctx.currentTime, secs / 3);
  setTimeout(() => p.stop(), secs * 1000 + 300);
}

async function start(): Promise<void> {
  const a = audio();
  if (!a || !scene) return;
  const mine = ++ticket, list = SCENES[scene], track = TRACKS[list[at % list.length]], loop = list.length === 1;
  const old = current;
  current = null;
  fadeOut(old, 2);
  try {
    // Loaded whole, because the launcher's built-in file server doesn't do partial requests.
    const file = await (await fetch(`./audio/music/${track.file}`)).blob(), gain = a.createGain();
    const buffer = loop ? await a.decodeAudioData(await file.arrayBuffer()) : null;
    if (mine !== ticket) return;
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(track.gain, a.currentTime + (old ? 0.8 : 0), 0.7);
    gain.connect(musicBus);
    nowPlaying = track;
    if (buffer) {
      const s = a.createBufferSource();
      s.buffer = buffer; s.loop = true;
      s.connect(gain); s.start();
      current = { gain, stop: () => s.stop() };
    } else {
      const url = URL.createObjectURL(file), el = new Audio(url);
      a.createMediaElementSource(el).connect(gain);
      el.onended = () => { if (mine === ticket) music.next(); };
      current = { gain, el, stop: () => { el.pause(); URL.revokeObjectURL(url); } };
      listeners.forEach((f) => f());
      await el.play();
    }
    listeners.forEach((f) => f());
  } catch { /* Not allowed yet, or no file: the next click tries again. */ }
}

export const music = {
  scene(next: Scene): void {
    if (scene === next) return;
    scene = next;
    at = Math.floor(Math.random() * SCENES[next].length);
    void start();
  },
  next(): void { at++; void start(); },
};

/** Browsers only allow sound after the first click or key press. */
function wake(): void {
  const a = audio();
  if (!a) return;
  if (a.state !== 'running' && !document.hidden) void a.resume();
  if (current?.el?.paused) void current.el!.play().catch(() => {});
}
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, wake, { capture: true });
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) { void ctx.suspend(); current?.el?.pause(); } else wake();
});
