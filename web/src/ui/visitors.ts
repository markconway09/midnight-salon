import { h } from './dom';
import { murmur, type Shoes, sound, type Voice } from './sound';

/**
 * The people in your museum. They stand behind you, so all you see of them is the shadows they throw on the wall in front, and all you hear is their talking, their steps, and now and then a cough or a page.
 * tools/shades.mjs cuts the shadows. There are more of them the more visitors an hour you have, and most of them stand where the biggest crowds are.
 */

/** Which way each of them looks in the picture: 1 is right, −1 left, and 0 straight ahead. */
const WHO: [name: string, looks: -1 | 0 | 1][] = [['wanderer', 0], ['lady', 1], ['doctor', 0], ['hat', -1], ['girl', 1], ['bustle', -1], ['old', 1], ['cavalier', -1], ['child', -1]];
/** Who coughs like whom, and who wears heels. Everybody else is a man, in shoes of his own. */
const voice = (who: number): Voice => ({ lady: 'lady', bustle: 'lady', girl: 'child', child: 'child' } as Record<string, Voice>)[WHO[who][0]] ?? 'man';
const shoes = (who: number): Shoes => (voice(who) === 'lady' ? 'heels' : voice(who) === 'child' ? 'boards' : (['step', 'parquet', 'boards'] as const)[who % 3]);
/** How much of the window's height a shadow takes, so that the heads are just below the paintings. */
const SHARE = 0.41;
/** How much of a shadow is below the edge of the window, so that you never see where it's cut off, not even when a step lifts it. */
const BELOW = 0.05;
/** How many you see for this many visitors an hour. A few make a small museum lively, and more than nine would only be one big shadow. */
export const howMany = (hourly: number): number => (hourly > 0 ? Math.min(9, Math.max(1, Math.round(0.52 * Math.log2(hourly / 6)))) : 0);

interface Visitor {
  el: HTMLImageElement; who: number; size: number;
  /** Where the middle of the shadow is and where it's going, as a part of the width of the window. */
  x: number; to: number;
  /** Steps a second, how far along the next one is, and how many seconds they'll stand here. */
  pace: number; step: number; stays: number;
  /** Which way they're turned, and which way they want to be. */
  side: number; turn: number;
  phase: number; leaving: boolean;
}
export interface Visitors {
  el: HTMLElement;
  /** This many people are here now. The others come in or leave one by one. */
  set(count: number): void;
}

const between = (a: number, b: number) => a + Math.random() * (b - a);

/** `spots` tells where the paintings hang, as parts of the width of the window, and how many people each of them draws. */
export function visitors(spots: () => [x: number, crowd: number][]): Visitors {
  const el = h('div.visitors', { 'aria-hidden': 'true' }), here: Visitor[] = [];
  let want = 0, seen = false, running = 0, last = 0, next = 0, quiet = 0, stir = 0;
  const ear = (v: Visitor) => Math.max(-0.8, Math.min(0.8, 1.6 * v.x - 0.8));

  /** In front of a painting, preferably one that draws many and has few people yet. */
  function place(): number {
    const all = spots();
    if (!all.length) return between(0.2, 0.8);
    const odds = all.map(([x, n]) => Math.sqrt(Math.max(1, n)) / (1 + 1.6 * here.filter((v) => !v.leaving && Math.abs(v.to - x) < 0.06).length));
    let at = Math.random() * odds.reduce((a, b) => a + b, 0);
    const [x] = all.find((_, i) => (at -= odds[i]) < 0) ?? all[0];
    return Math.min(0.97, Math.max(0.03, x + between(-0.05, 0.05)));
  }
  function enter(standing: boolean): void {
    const used = here.map((v) => v.who), free = WHO.map((_, i) => i).filter((i) => !used.includes(i)), pool = free.length ? free : WHO.map((_, i) => i);
    const who = pool[Math.floor(Math.random() * pool.length)], to = place(), from = to < 0.5 ? -0.12 : 1.12, img = h('img', { src: `./ui/shades/${WHO[who][0]}.webp`, alt: '' });
    const v: Visitor = { el: img, who, size: between(0.88, 1.14), x: standing ? to : from, to, pace: between(1.35, 1.75), step: Math.random(), stays: between(4, 30), side: 1, turn: 1, phase: Math.random() * 9, leaving: false };
    v.turn = v.side = facing(v, Math.random() < 0.5 ? 1 : -1);
    here.push(v); el.append(img);
    if (!standing && Math.random() < 0.35) sound.comeIn(from < 0 ? -0.8 : 0.8);
  }
  /** Mirrored or not, to look this way. Whoever looks straight ahead can stay as they are. */
  const facing = (v: Visitor, way: number) => (WHO[v.who][1] ? way * WHO[v.who][1] : v.turn);
  function go(v: Visitor, to: number): void { v.to = to; v.turn = facing(v, Math.sign(to - v.x) || 1); }
  function leave(v: Visitor): void { v.leaving = true; go(v, v.x < 0.5 ? -0.16 : 1.16); }
  function gone(v: Visitor): void { here.splice(here.indexOf(v), 1); v.el.remove(); }

  function draw(v: Visitor, t: number): void {
    const wide = innerWidth, high = innerHeight * SHARE * v.size, walking = v.x !== v.to, child = WHO[v.who][0] === 'child';
    // Up and down with every step, and a little from one foot to the other while they look.
    const up = walking ? Math.abs(Math.sin(Math.PI * v.step)) * high * 0.012 : 0, lean = Math.sin(t * 0.5 + v.phase) * high * 0.005;
    const turned = Math.sign(v.side || 1) * Math.max(0.45, Math.abs(v.side));
    v.el.style.height = `${high.toFixed(1)}px`;
    v.el.style.transform = `translate(${(v.x * wide + lean).toFixed(2)}px, ${((child ? 0.2 : BELOW) * high - up).toFixed(2)}px) translateX(-50%) scaleX(${turned.toFixed(3)})`;
  }
  function tick(now: number): void {
    if (!el.isConnected) { if (seen) { murmur(0); running = 0; return; } running = requestAnimationFrame(tick); return; }
    // Whoever was here before you already stands where they want to be. Before now, nobody could tell where the paintings hang.
    if (!seen) { seen = true; for (let i = 0; i < want; i++) enter(true); }
    const t = now / 1000, dt = Math.min(0.1, t - last || 0); last = t;
    const staying = here.filter((v) => !v.leaving);
    if (staying.length < want && t > next) { enter(false); next = t + between(0.8, 3.2); }
    if (staying.length > want && t > next) { leave(staying[Math.floor(Math.random() * staying.length)]); next = t + between(0.3, 1.2); }
    // Now and then somebody who's standing there coughs, whispers or turns a page, more often when there are more of them.
    if (t > stir) { const still = here.filter((v) => v.x === v.to && !v.leaving); if (stir && still.length) { const v = still[Math.floor(Math.random() * still.length)]; sound.fidget(ear(v), voice(v.who)); } stir = t + between(4, 13) * (1.5 - 0.06 * want); }
    let heard = false;
    for (const v of [...here]) {
      const way = v.to - v.x;
      if (way) {
        const far = (0.24 * v.pace * v.size * innerHeight * SHARE * dt) / innerWidth, before = Math.floor(v.step);
        v.x = Math.abs(way) <= far ? v.to : v.x + Math.sign(way) * far; v.step += v.pace * dt;
        // You only hear one of them at a time, or it sounds like a parade.
        if (Math.floor(v.step) !== before && !heard && v.x > -0.05 && v.x < 1.05) { heard = true; if (t > quiet) { sound.tread(ear(v), shoes(v.who), voice(v.who) === 'child' ? 1.15 : 0.98 - 0.08 * (v.size - 1) * 8); quiet = t + 0.42; } }
        if (v.x === v.to && v.leaving) { gone(v); continue; }
      } else if ((v.stays -= dt) < 0) {
        v.stays = between(9, 32);
        if (Math.random() < 0.3) leave(v); else go(v, place());
      }
      if (v.side !== v.turn) v.side = Math.abs(v.turn - v.side) < 4 * dt ? v.turn : v.side + Math.sign(v.turn - v.side) * 4 * dt;
      draw(v, t);
    }
    running = here.length || want ? requestAnimationFrame(tick) : 0;
  }

  return {
    el,
    set(count) {
      want = count; murmur(count);
      running ||= requestAnimationFrame(tick);
    },
  };
}
