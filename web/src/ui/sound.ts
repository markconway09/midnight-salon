import { store } from './store';

// Everything is a recording. It runs through one graph: effects (with a little museum-hall echo) and music, each with its own volume.
let ctx: AudioContext | null = null;
let master: GainNode, fxBus: GainNode, musicBus: GainNode;
const loud = (v: number) => (v / 100) ** 2;

function audio(): AudioContext | null {
  if (ctx) return ctx;
  try {
    ctx = new AudioContext();
    master = ctx.createGain(); fxBus = ctx.createGain(); musicBus = ctx.createGain();
    const hall = ctx.createConvolver(), wet = ctx.createGain(), n = Math.floor(ctx.sampleRate * 1.9);
    const echo = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = echo.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2; }
    hall.buffer = echo; wet.gain.value = 0.2;
    fxBus.connect(master); fxBus.connect(hall).connect(wet).connect(master);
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
}

// ---- recorded effects -----------------------------------------------------------------------------

/** How many takes there are of each sound. 0 means a single file. */
const CLIPS = {
  slide: 4, place: 3, shove: 3, page: 3, coin: 3, purse: 2,
  shuffle: 0, shut: 0, creak: 0, gavel: 0, slice: 0, latch: 0, knock: 0,
  // The building and the furniture: books, drawers, doors, footsteps, dice and a watch being wound.
  book: 3, open: 0, close: 0, leaf: 4, step: 6, door: 2, doorshut: 3, wood: 5, leather: 2, fan: 2, pack: 2, rattle: 3, dice: 3, chip: 3, key: 2, lock: 0, toggle: 0, wind: 0,
};
/** Recorded in a studio: a wide paintbrush, a scraper, dust sheets, a pencil, a pendulum clock. */
const STUDIO = {
  stroke: 6, scrape: 4, sheet: 5, tock: 2, tick: 2, pencil: 3, sign: 2, puff: 2, rip: 2, rings: 3, swish: 2, flick: 2,
  strike: 0, crumple: 0, clap: 0,
};
type Clip = keyof typeof CLIPS | keyof typeof STUDIO;
const TAKES: Record<Clip, number> = { ...CLIPS, ...STUDIO };
interface Take { buffer: AudioBuffer; start: number; gain: number }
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
async function preload(): Promise<void> {
  const names = Object.entries(TAKES).flatMap(([c, n]) => (n ? Array.from({ length: n }, (_, i) => `${c}-${i + 1}`) : [c]).map((name) => [name, c in STUDIO ? 'wav' : 'ogg']));
  await Promise.all(names.map(async ([name, type]) => {
    try {
      const r = await fetch(`./audio/sfx/${name}.${type}`);
      takes.set(name, measure(await ctx!.decodeAudioData(await r.arrayBuffer())));
    } catch { /* Missing clip: that sound just stays silent. */ }
  }));
}

const ready = () => { const a = audio(); return a && a.state === 'running' && store.volume.effects > 0 ? a : null; };

const lastTake = new Map<Clip, number>();
/** `length` cuts a long recording short, with a quick fade. */
function clip(name: Clip, gain = 1, delay = 0, rate = 1, length = 0): void {
  const a = ready(), n = TAKES[name];
  if (!a) return;
  // Never the same take twice in a row.
  const k = n && ((lastTake.get(name) ?? Math.floor(Math.random() * n)) + 1 + Math.floor(Math.random() * (n - 1))) % n;
  lastTake.set(name, k);
  const take = takes.get(n ? `${name}-${k + 1}` : name);
  if (!take) return;
  const s = a.createBufferSource(), g = a.createGain();
  s.buffer = take.buffer; s.playbackRate.value = rate * (0.96 + Math.random() * 0.08); g.gain.value = take.gain * gain;
  s.connect(g).connect(fxBus);
  const at = a.currentTime + delay;
  s.start(at, take.start);
  if (length) { g.gain.setTargetAtTime(0, at + length, 0.05); s.stop(at + length + 0.4); }
}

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
  /** Canvas ripped out of its frame. */
  destroy: () => { clip('slice', 0.6); clip('rip', 1.2, 0.05); clip('knock', 0.8, 0.5, 0.7); },
  discard: () => { clip('crumple', 0.8); clip('swish', 0.25, 0.35); },
  move: () => { clip('shove', 0.9); clip('swish', 0.25); },
  arrive: () => clip('place', 0.9),
  /** A new picture being painted. */
  create: () => { clip('stroke', 0.8, 0, 0.8); clip('stroke', 0.8, 0.2, 0.95); clip('stroke', 0.7, 0.38, 1.1); },
  back: () => { clip('slide', 0.9); clip('page', 0.4, 0.08); },
  /** Curtains drawn back along a rail. */
  room: () => { clip('rings', 0.6); clip('sheet', 1.3, 0.04, 0.62); clip('rings', 0.5, 0.22); clip('sheet', 1, 0.4, 0.7); clip('knock', 0.5, 0.95, 0.8); },
  /** The clock moves on and the candles are lit. */
  clock: () => { clip('tock', 0.8); clip('tock', 0.8, 0.45); clip('strike', 0.45, 0.62); },
  tickTock: () => { clip('tick', 0.8); clip('tick', 0.7, 0.2); },
  touch: () => { clip('knock', 0.7); clip('knock', 0.5, 0.11, 1.15); clip('sheet', 0.5, 0.18); },
  tick: () => clip('pencil', 0.8),
  /** The patron signs, and it's settled. */
  paid: () => { clip('sign', 0.9); clip('gavel', 0.7, 0.75); },
  stake: () => { clip('purse', 1); clip('coin', 0.8, 0.22); clip('coin', 0.8, 0.36); },
  coin: () => clip('coin', 0.7),
  buy: () => { clip('gavel', 1); clip('gavel', 0.9, 0.24); clip('purse', 0.8, 0.5); },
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
  creak: () => clip('creak', 0.9),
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
  wallpaper: () => { clip('sheet', 0.5, 0, 1.1); clip('stroke', 0.45, 0.2, 0.8); },
  leaf: () => clip('leaf', 0.35),
  write: () => clip('pencil', 0.22, 0, 1.2, 0.16),
  copy: () => { clip('sign', 0.7); clip('leaf', 0.3, 0.5); },
  dice: () => { clip('rattle', 0.6, 0, 1, 0.5); clip('dice', 0.75, 0.5); },
  takeBook: () => { clip('leather', 0.4); clip('book', 0.6, 0.09); },
  openBook: () => { clip('open', 0.6); clip('page', 0.45, 0.12); },
  closeBook: () => clip('close', 0.7),
  browse: () => { clip('step', 0.35); clip('open', 0.6, 0.25); clip('page', 0.5, 0.4); clip('page', 0.4, 0.68, 1.1); },
  addCard: () => { clip('slide', 0.5); clip('place', 0.55, 0.1); },
  removeCard: () => { clip('flick', 0.4); clip('slide', 0.45, 0.06, 0.88); },
  unpack: () => { clip('pack', 0.6); clip('fan', 0.5, 0.4); },
  steps: () => { clip('step', 0.45); clip('step', 0.4, 0.3); },
  walkIn: () => { clip('door', 0.45, 0, 1, 0.7); clip('step', 0.4, 0.45); clip('step', 0.33, 0.76); },
  shutDoor: () => { clip('step', 0.35); clip('doorshut', 0.45, 0.24); },
  unlock: () => { clip('key', 0.5); clip('door', 0.5, 0.34, 0.92); clip('step', 0.4, 0.85); },
  retreat: () => { clip('step', 0.5); clip('step', 0.45, 0.24); clip('doorshut', 0.6, 0.5); clip('lock', 0.5, 0.95); },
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
  verdict: (won: boolean) => (won ? clip('gavel', 0.9) : clip('shut', 0.5)),
  win: () => { clip('clap', 1); clip('purse', 0.8, 0.9); },
  lose: () => { clip('puff', 0.5); clip('shut', 0.7, 0.8); },
};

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
