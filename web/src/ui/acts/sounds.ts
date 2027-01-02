import { decoded, isClip, stageDoor, type Stretch, takeOf } from '../sound';
import type { Hit } from './scene';
import { ALSO, type Row, type Score, SCORES, STRETCHES } from './scores';

// Plays what belongs to an animation, in time with it. The recordings are fetched once a match has started, and only the pieces that are used are kept.

interface Cut { buffer: AudioBuffer; gain: number }
const cuts = new Map<string, Cut[]>(), last = new Map<string, number>();

/** Cut a piece out of its recording, without a click at either end, and measure how loud it is. */
function cut(b: AudioBuffer, [, from, long]: Stretch): Cut {
  const sr = b.sampleRate, d = b.getChannelData(0), a = Math.max(0, from < 0 ? d.findIndex((v) => Math.abs(v) > 0.02) - Math.floor(0.005 * sr) : Math.floor(from * sr)), n = Math.max(1, Math.min(d.length - a, Math.ceil(long * sr))), edge = Math.min(n, Math.floor(0.004 * sr)), tail = Math.min(n, Math.floor(0.05 * sr)), win = Math.floor(sr * 0.04);
  const buffer = new AudioBuffer({ numberOfChannels: b.numberOfChannels, length: n, sampleRate: sr }); let top = 0, high = 0;
  for (let ch = 0; ch < b.numberOfChannels; ch++) {
    const x = b.getChannelData(ch).slice(a, a + n); for (let i = 0; i < edge; i++) x[i] *= i / edge; for (let i = 0; i < tail; i++) x[n - 1 - i] *= i / tail; buffer.copyToChannel(x, ch);
    if (!ch) for (let i = 0; i < n; i += win) { const end = Math.min(n, i + win); let sum = 0; for (let k = i; k < end; k++) { sum += x[k] * x[k]; high = Math.max(high, Math.abs(x[k])); } top = Math.max(top, Math.sqrt(sum / win)); }
  }
  return { buffer, gain: Math.min(60, 0.17 / (top || 1), 1.15 / (high || 1)) };
}
let gathering = false;
/** Fetch everything the animations need, a few recordings at a time, whenever there's time for it. */
export async function gather(): Promise<void> {
  if (gathering) return; gathering = true;
  const files = new Map<string, [string, number, Stretch][]>(), pause = () => new Promise<void>((ok) => { requestIdleCallback(() => ok(), { timeout: 120 }); });
  for (const [name, takes] of Object.entries(STRETCHES)) if (!cuts.has(name)) takes.forEach((t, i) => files.set(t[0], [...(files.get(t[0]) ?? []), [name, i, t]]));
  const got = new Map<string, Cut[]>(); let missed = false;
  const left = [...files];
  await Promise.all([1, 2, 3].map(async () => { for (let next = left.shift(); next && !missed; next = left.shift()) {
    const [file, list] = next; await pause(); if (!stageDoor()) { missed = true; break; }
    try {
      const b = await decoded(file); await pause();
      for (const [name, i, t] of list) { const all = got.get(name) ?? []; all[i] = cut(b, t); got.set(name, all); if (Object.keys(all).length === STRETCHES[name as keyof typeof STRETCHES].length) cuts.set(name, all); }
    } catch { /* That sound isn't there, so its animations keep the plain ones. */ }
  } }));
  // Nothing could be heard just now, so it's worth another try later.
  if (missed) gathering = false;
}

/** The next take of a sound, and from where it starts. */
function take(name: Row[1]): { buffer: AudioBuffer; gain: number; start: number } | undefined {
  if (name in STRETCHES) { const all = cuts.get(name); if (!all) return undefined; const n = all.length, k = n > 1 ? ((last.get(name) ?? Math.floor(Math.random() * n)) + 1 + Math.floor(Math.random() * (n - 1))) % n : 0; last.set(name, k); return { ...all[k], start: 0 }; }
  return isClip(name) ? takeOf(name) : undefined;
}
function sound([, name, loud, rate = 1, { len, to, soft, low, back } = {}]: Row, pace: number): void {
  const door = stageDoor(), t = door && take(name); if (!door || !t) return;
  const { a } = door, when = a.currentTime, s = a.createBufferSource(), g = a.createGain(), r = rate * (0.97 + Math.random() * 0.06), whole = (t.buffer.duration - t.start) / r, long = Math.min((len ?? whole) / Math.max(1, pace), to ? 1e9 : whole), v = t.gain * loud; let { buffer, start } = t;
  if (back) { const m = Math.max(1, Math.min(buffer.length, Math.floor(long * r * buffer.sampleRate))), from = Math.floor(start * buffer.sampleRate), b = new AudioBuffer({ numberOfChannels: 1, length: m, sampleRate: buffer.sampleRate }); b.copyToChannel(buffer.getChannelData(0).slice(from, from + m).reverse(), 0); buffer = b; start = 0; }
  s.buffer = buffer; s.playbackRate.setValueAtTime(r, when); if (to) s.playbackRate.linearRampToValueAtTime(to, when + long);
  if (soft) { g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(v, when + soft); } else g.gain.setValueAtTime(v, when);
  const fade = when + Math.max(soft ?? 0, long); if (len && !back) { g.gain.setValueAtTime(v, fade); g.gain.setTargetAtTime(0, fade, 0.07); }
  s.connect(g); if (low) { const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = low; g.connect(f).connect(door.to); } else g.connect(door.to);
  s.start(when, start); if (len && !back) s.stop(fade + 0.5);
}

/** An animation can have another sound than its name says: for what it does this time, or for whose it is. */
function pick(name: string, id: string, hits: Hit[]): Score | undefined {
  const all = (f: (h: Hit) => boolean) => hits.length > 0 && hits.every(f);
  if (name === 'hatch' && all((h) => h.kind === 'power')) name = 'paint';
  if (name === 'paint' && all((h) => h.self && h.kind === 'power')) name = 'self';
  if (all((h) => h.kind === 'power' && !h.good)) name = ({ paint: 'scraped', self: 'drained' } as Record<string, string>)[name] ?? name;
  if (name === 'circle' && all((h) => h.e.t === 'blocked' || h.e.t === 'resist')) name = 'warded';
  if (name === 'ashes' && !hits.some((h) => h.kind === 'go')) name = 'arisen';
  return ((name === 'music' || name === 'bite') && ALSO[id]) || SCORES[name];
}
const among: Record<NonNullable<Score['of']>, (h: Hit) => boolean> = { gone: (h) => h.kind === 'gone', trip: (h) => h.kind === 'go' || h.kind === 'come', come: (h) => h.kind === 'come', power: (h) => h.kind === 'power' };
/** `play` is told where the animation is, and how fast time passes in it. In a hurry only the loudest sounds are left. */
export interface Track { play(t: number, pace: number): void }
/** Everything you hear in this animation. Null if it has no sounds, or if they aren't all here yet. */
export function begin(name: string, id: string, list: Hit[], mute: Set<Hit>): Track | null {
  if (!stageDoor()) return null;
  const hits = list.filter((h) => h.kind !== 'note' && !mute.has(h)), score = pick(name, id, hits); if (!score) return null;
  // Cards that are hit together make one sound.
  const main = score.of ? hits.filter(among[score.of]) : hits.filter((h) => !h.self), times = [...new Set((main.length ? main : hits.length ? hits : list).map((h) => Math.round(h.at * 1000) / 1000))].sort((a, b) => a - b), heard = times.filter((t, i) => i === 0 || t - times[i - 1] > 0.02); if (!heard.length) return null;
  const moved = (rows: Row[] | undefined, by: number, k = 1, r = 1): Row[] => (rows ?? []).map(([t, n, loud, rate = 1, how]) => [Math.max(0, t + by), n, loud * k, rate * r, how]), first = heard[0], rows: Row[] = typeof score.rows === 'function' ? [...score.rows(heard)] : moved(score.rows, score.x === undefined ? 0 : first - score.x);
  let said = first; heard.forEach((t, i) => { if (i && (i > 5 || t - said < 0.09)) return; said = t; rows.push(...moved(score.all, t, 0.9 ** i, 1 + 0.04 * (i % 3))); if (i) rows.push(...moved(score.each, t, 0.9 ** i, 1 + 0.04 * (i % 3))); });
  rows.push(...moved(score.last, heard[heard.length - 1])); rows.sort((a, b) => a[0] - b[0]);
  if (rows.some(([, n]) => n in STRETCHES && !cuts.has(n))) { void gather(); return null; }
  let next = 0;
  return { play(t, pace) { if (pace <= 0) return; for (; next < rows.length && rows[next][0] <= t; next++) if (pace < 2.5 || rows[next][2] >= 0.8) sound(rows[next], pace); } };
}
