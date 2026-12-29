import { lang, tr, trn } from '../lang';
import credits from '../art-credits.json';
import { CARDS, PAINTINGS } from '../engine/cards';
import { STARTER_DECKS } from '../engine/decks';
import { Game } from '../engine/game';
import type { Archetype, Card, Side, State } from '../engine/types';
import { MENDS } from './looks';
import type { Museum } from './meta';
import { rivalOf } from './rivals';
import { tagName } from './tags';

/**
 * The museum goes on by itself, also while the game is closed. Every painting on the wall draws a crowd, and every visitor leaves a soldo in the collection box.
 * Soldi pay for restorations and places on the wall. Florins, which you win at the table, pay for paintings. Neither can be changed for the other, and nothing here makes a card stronger in a match.
 */

// ---- what there is ----------------------------------------------------------------------------------

/** A painting you own. Its Power is what it had at the end of the match you saw it in. */
export interface Painting {
  id: string;
  power: number;
  /** Your opponent won the room it was in. */
  beat?: boolean;
  /** The abilities it uses on the wall: one, or two in Rome. */
  use: Archetype[];
  /** How many times it has been restored. */
  fixed: number;
  /** When it was hung, as a time. */
  since: number;
  /** It has hung on a wall before, so it isn't new any more. */
  hung?: boolean;
  /** The last day its ability was used by hand. */
  used?: string;
  /** Per cent it has grown by since you came to this city. */
  fame?: number;
  /** It draws double until then. */
  until?: number;
  /** It has been repainted, and it has come back once. */
  done?: boolean;
  back?: boolean;
}
/** A painting in the auction: one your last opponent played. */
export interface Lot { id: string; power: number; beat: boolean; /** A unique one: buy it, and its card has a name plate in every colour for good. */ unique?: boolean; /** Unique ones stay until you buy them. This one was already here before the last match. */ kept?: boolean }

const MINUTE = 60_000, HOUR = 60 * MINUTE;
/** Visitors an hour: for any painting, for each point of its Power, and for one whose room was won. The first helps the weak ones most, but with everything else the same, more Power always draws more. */
export const BASE = 10, EACH = 2, BEAT = 5;
/** In Antwerp no painting counts for less Power than this. */
export const FLOOR = 5;
/** Hours the collection box holds, minutes your crowd is doubled after a win, hours until the next rival, how many wait at the door, and per cent for each one you've beaten. */
export const BOX = 8, CHEER = 30, KNOCK = 4, WAITING = 3, FAMOUS = 2;
/** One in this many paintings at the auction is unique. */
export const RARE = 100;
/** What each restoration costs, and each place on the wall. The first place is yours. */
export const MEND_COST = [50, 500, 5_000, 60_000, 600_000, 5_000_000, 30_000_000, 150_000_000];
export const PLACE_COST = [0, 200, 2_000, 10_000, 100_000, 1_000_000, 6_000_000, 30_000_000, 100_000_000, 300_000_000];
/** The most that abilities can take off a restoration, in per cent. */
export const MOST_OFF = 50;

/** Your museum moves from city to city. Crowds double with every move. `visitors` and `rivals` are what it takes to go on to the next one. */
export interface City { id: string; name: string; places: number; mends: number; abilities: number; visitors: number; rivals: number; rule(): string }
export const CITIES: City[] = [
  { id: 'berlin', name: 'Berlin', places: 4, mends: 3, abilities: 1, visitors: 100_000, rivals: 5, rule: () => '' },
  { id: 'antwerp', name: 'Antwerp', places: 5, mends: 4, abilities: 1, visitors: 1_500_000, rivals: 12, rule: () => tr('Paintings with less than {n} Power draw as if they had {n}.', { n: FLOOR }) },
  { id: 'amsterdam', name: 'Amsterdam', places: 6, mends: 5, abilities: 1, visitors: 12_000_000, rivals: 22, rule: () => tr('A painting beside another one by its painter draws 50% more.') },
  { id: 'florence', name: 'Florence', places: 7, mends: 6, abilities: 1, visitors: 100_000_000, rivals: 35, rule: () => tr('Every match you win pays 3 more florins.') },
  { id: 'london', name: 'London', places: 8, mends: 7, abilities: 1, visitors: 700_000_000, rivals: 50, rule: () => tr('Rivals come twice as often.') },
  { id: 'rome', name: 'Rome', places: 10, mends: 8, abilities: 2, visitors: 5_000_000_000, rivals: 75, rule: () => tr('Every painting uses two of its abilities.') },
];
export const cityOf = (m: Museum) => CITIES[m.city];

// ---- what paintings do on the wall --------------------------------------------------------------------

/** What you can do with a painting by hand because of its ability. */
export type Act = 'touch' | 'rehang' | 'burn' | 'repaint';
interface Trait { /** How much it does, whatever the painting's Power, and how much beside a Distort painting. */ n: [number, number]; says(n: number, tag: Archetype): string; act?: Act }
const number = (n: number) => new Intl.NumberFormat(lang === 'es' ? 'es' : 'en-GB').format(n);
export const TRAITS: Record<Archetype, Trait> = {
  Crowd: { n: [2, 3], says: (n) => tr('Your whole wall draws {n}% more for each painting on it.', { n }) },
  Patrons: { n: [50, 75], says: (n) => tr('Paintings beside it draw {n}% more.', { n }) },
  'Grand Works': { n: [60, 90], says: (n) => tr('Your biggest crowd grows by {n}%.', { n }) },
  Nocturne: { n: [30, 45], says: (n) => tr('Your whole wall draws {n}% more while the game is closed.', { n }) },
  Caprichos: { n: [0, 0], says: () => tr('Makes the abilities of the paintings beside it stronger.') },
  Echo: { n: [8, 12], says: (n) => tr('A new painting hung beside it draws double for {n} hours.', { n }) },
  'Golden Ratio': { n: [30, 45], says: (n) => tr('Your whole wall draws {n}% more while all its Power adds up to a multiple of 10.', { n }) },
  Fixtures: { n: [3, 4], says: (n) => tr('Draws 1% more for every hour it hangs, up to {n} times its crowd.', { n }) },
  Solitude: { n: [4, 5], says: (n) => tr('Draws {n} times its crowd while nothing hangs beside it.', { n }) },
  'Still Lifes': { n: [2.5, 3], says: (n) => tr('Always draws {n} times its crowd.', { n: number(n) }) },
  Forgers: { n: [75, 100], says: (n) => tr('Adds {n}% of the crowd on its left to its own.', { n }) },
  Sanguine: { n: [20, 30], says: (n) => tr('Takes {n}% of your biggest other crowd, and draws three times that many itself.', { n }) },
  Duels: { n: [60, 90], says: (n) => tr('Compares crowds with the painting on its right. The bigger one draws {n}% more.', { n }) },
  'Wild Hunt': { n: [4, 6], says: (n, tag) => tr('When you win a match, all your {kind} paintings draw {n}% more until you move city.', { n, kind: tagName(tag) }) },
  Meddlers: { n: [2, 3], act: 'touch', says: (n) => tr('Press it once a day: paintings beside it draw double for {n} hours.', { n }) },
  Wayfarers: { n: [20, 30], says: (n) => tr('Move it once a day: your whole wall draws {n}% more for 4 hours.', { n }) },
  Encore: { n: [4, 6], act: 'rehang', says: (n) => tr('Rehang it once a day: {n} hours of its crowd come at once.', { n }) },
  Embers: { n: [10, 15], act: 'burn', says: (n) => tr('Burn it: a painting beside it draws {n}% more until you move city.', { n }) },
  Vanitas: { n: [2, 3], says: (n) => tr('Sell it: {n} hours of your whole wall’s crowd come at once.', { n }) },
  Revenants: { n: [2, 3], says: (n) => tr('The first {n} paintings you burn or sell each day come back, once each.', { n }) },
  Pentimento: { n: [2, 3], act: 'repaint', says: (n) => tr('Repaint it, once: it becomes a random painting that costs {n} more candles and keeps its restorations.', { n }) },
  Gamblers: { n: [2, 3], says: (n) => tr('When you win a match after raising the stakes, your crowd doubles for {n} hours.', { n }) },
  Candlelight: { n: [2, 3], says: (n) => tr('The collection box holds {n} more hours.', { n }) },
  Procession: { n: [20, 30], says: (n) => tr('Emptying a full collection box pays {n}% more.', { n }) },
  Sketchbook: { n: [10, 15], says: (n) => tr('Every visitor pays {n}% more.', { n }) },
  Blight: { n: [10, 15], says: (n) => tr('Restorations cost {n}% less.', { n }) },
  Commissions: { n: [2, 1], says: (n) => (n > 1 ? tr('Every second restoration pays 1 florin.') : tr('Every restoration pays 1 florin.')) },
  Wardens: { n: [3, 4], says: (n) => tr('Rivals drawn by the paintings beside it come {n} times as often.', { n }) },
};
/** What an ability does, in words. */
export const traitText = (tag: Archetype, stronger = false) => TRAITS[tag].says(TRAITS[tag].n[Number(stronger)], tag);

const painterOf = (id: string) => { const a = (credits as Record<string, { artist: string }>)[id]?.artist ?? ''; return a.startsWith('Unknown') ? '' : a; };

/** Whether the ability of the painting in this place is stronger, because of a Distort painting beside it. */
export const distorted = (m: Museum, i: number): boolean => [m.up[i - 1], m.up[i + 1]].some((p) => p?.use.includes('Caprichos'));
/** Every ability at work on the wall, with where it is and how much it does there. */
function working(m: Museum): { tag: Archetype; n: number; i: number }[] {
  return m.up.flatMap((p, i) => (p ? p.use.map((tag) => ({ tag, n: TRAITS[tag].n[Number(distorted(m, i))], i })) : []));
}
const sumOf = (m: Museum, tag: Archetype, but = -1) => working(m).reduce((n, x) => n + (x.tag === tag && x.i !== but ? x.n : 0), 0);

export interface Crowd { n: number; /** Where the visitors come from, and how many of them. */ why: [string, number][] }
export interface Crowds {
  each: (Crowd | null)[];
  /** What counts for the whole wall. */
  wall: [string, string][];
  /** Visitors an hour, and the soldi they leave. */
  all: number; coins: number;
}
/** Who comes to see each painting in an hour, right now. Percentages of one crowd add up, and doubling comes last. */
export function crowds(m: Museum, now = Date.now(), away = false): Crowds {
  const { up } = m, city = cityOf(m), work = working(m);
  const each = up.map((p, i): Crowd | null => {
    if (!p) return null;
    const why: Crowd['why'] = [[tr('Any painting'), BASE]], x: Crowd = { n: BASE, why };
    const more = (what: string, by: number) => { if (by) { why.push([what, by]); x.n += by; } };
    more(tr('Its Power'), EACH * p.power); if (city.id === 'antwerp') more(tr('Less than {n} Power, in Antwerp', { n: FLOOR }), EACH * Math.max(0, FLOOR - p.power));
    if (p.beat) more(tr('It won its room'), BEAT);
    if (p.fixed) more(trn(p.fixed, '{n} restoration', '{n} restorations'), x.n * (2 ** p.fixed - 1));
    if (m.city) more(tr(city.name), x.n * (2 ** m.city - 1));
    const own = x.n;
    for (const { tag, n } of work.filter((w) => w.i === i)) {
      if (tag === 'Fixtures') more(tagName(tag), own * Math.min(n - 1, Math.floor(Math.max(0, now - p.since) / HOUR) / 100));
      if (tag === 'Still Lifes' || (tag === 'Solitude' && !up[i - 1] && !up[i + 1])) more(tagName(tag), own * (n - 1));
    }
    if (p.fame) more(tr('Grown since you came to {city}', { city: tr(city.name) }), (own * p.fame) / 100);
    return x;
  });
  const was = each.map((x) => x?.n ?? 0), top = (but = -1) => was.reduce((best, n, i) => (i !== but && up[i] && (best < 0 || n > was[best]) ? i : best), -1);
  const give = (i: number, what: string, by: number) => { const x = each[i]; if (x && by) { x.why.push([what, by]); x.n += by; } };
  for (const { tag, n, i } of work) {
    const name = tagName(tag);
    if (tag === 'Patrons') for (const k of [i - 1, i + 1]) give(k, name, (was[k] * n) / 100);
    if (tag === 'Grand Works') give(top(), name, (was[top()] * n) / 100);
    if (tag === 'Forgers') give(i, name, (was[i - 1] * n) / 100);
    if (tag === 'Sanguine') { const from = top(i), took = (was[from] * n) / 100; give(from, name, -took); give(i, name, 3 * took); }
    if (tag === 'Duels' && up[i + 1]) { const w = was[i] >= was[i + 1] ? i : i + 1; give(w, name, (was[w] * n) / 100); }
  }
  up.forEach((p, i) => {
    if (!p) return;
    const x = each[i]!, by = painterOf(p.id);
    if (city.id === 'amsterdam' && by && [up[i - 1], up[i + 1]].some((q) => q && painterOf(q.id) === by)) give(i, tr('Beside another by {painter}', { painter: tr(by) }), was[i] / 2);
    if (x.n < 0) x.n = 0;
    if ((p.until ?? 0) > now) give(i, tr('Doubled for {time}', { time: lasting(p.until! - now) }), x.n);
  });
  const count = up.filter(Boolean).length, total = up.reduce((n, p) => n + (p?.power ?? 0), 0), wall: Crowds['wall'] = [];
  let more = 0;
  const add = (what: string, by: number, counts = true) => { if (!by) return; if (counts) more += by; wall.push([what, `+${by}%`]); };
  if (count) {
    add(tagName('Crowd'), count * sumOf(m, 'Crowd'));
    add(tr('{kind}, while the game is closed', { kind: tagName('Nocturne') }), sumOf(m, 'Nocturne'), away);
    if (total && total % 10 === 0) add(tr('{kind}: {n} Power', { kind: tagName('Golden Ratio'), n: total }), sumOf(m, 'Golden Ratio'));
    for (const b of m.boosts) if (b.until > now) add(tr('{kind}, for {time}', { kind: tagName('Wayfarers'), time: lasting(b.until - now) }), b.by);
    add(trn(m.beaten.length, '{n} rival beaten', '{n} rivals beaten'), FAMOUS * m.beaten.length);
  }
  const twice = m.double > now;
  if (twice && count) wall.push([tr('Everybody heard you won, for {time}', { time: lasting(m.double - now) }), '×2']);
  const times = (1 + more / 100) * (twice ? 2 : 1);
  if (times !== 1) each.forEach((x, i) => { if (x) give(i, tr('Your whole wall'), x.n * (times - 1)); });
  const all = each.reduce((n, x) => n + (x?.n ?? 0), 0), pay = sumOf(m, 'Sketchbook');
  if (pay && count) wall.push([tagName('Sketchbook'), tr('+{n}% soldi', { n: pay })]);
  return { each, wall, all, coins: all * (1 + pay / 100) };
}

// ---- time ---------------------------------------------------------------------------------------------

export const today = (now = Date.now()) => new Date(now).toDateString();
/** "3 h 12 min", rounded up, so it never says 0. */
export function lasting(ms: number): string { const n = Math.max(1, Math.ceil(ms / MINUTE)), h = Math.floor(n / 60); return h ? (n % 60 ? tr('{h} h {m} min', { h, m: n % 60 }) : tr('{h} h', { h })) : tr('{m} min', { m: n }); }
export const boxHours = (m: Museum) => BOX + sumOf(m, 'Candlelight');
export const fullAt = (m: Museum) => m.emptied + boxHours(m) * HOUR;
export const isFull = (m: Museum, now = Date.now()) => m.box >= 1 && now >= fullAt(m);

/** What has happened since the last time anybody looked. */
export interface Passing { visitors: number; guests: string[] }
/** Let the time go by until now. Nobody comes in once the box is full. A longer gap means the game was closed, or the computer asleep. */
export function pass(m: Museum, now = Date.now(), away = false, rnd = Math.random): Passing {
  const out: Passing = { visitors: 0, guests: [] };
  // A clock that has been set back starts again from here.
  if (!m.at || now < m.at) { m.at = now; m.emptied = Math.min(m.emptied || now, now); }
  const closed = away || now - m.at > 3 * MINUTE, busy = m.up.some(Boolean);
  if (!busy) { m.emptied += m.box ? 0 : now - m.at; m.at = now; return out; }
  for (let t = m.at; t < now;) {
    const next = Math.min(now, t + 10 * MINUTE), open = Math.max(0, Math.min(next, fullAt(m)) - t) / HOUR;
    if (!open && m.door.length >= WAITING) break;
    if (open) { const c = crowds(m, t, closed); m.visitors += c.all * open; m.box += c.coins * open; out.visitors += c.all * open; }
    if (m.door.length < WAITING) {
      m.knock += ((next - t) / HOUR) * callRate(m);
      if (m.knock >= KNOCK) { const who = caller(m, rnd); if (who) { m.door.push(who); out.guests.push(who); m.knock = 0; } else m.knock = KNOCK; }
    }
    t = next;
  }
  m.at = now;
  m.boosts = m.boosts.filter((b) => b.until > now);
  return out;
}

/** Empty the collection box. Returns the soldi in it, and how many of them were extra. */
export function empty(m: Museum, now = Date.now()): { paid: number; extra: number } {
  const n = Math.floor(m.box), extra = isFull(m, now) ? Math.floor((n * sumOf(m, 'Procession')) / 100) : 0;
  m.soldi += n + extra; m.box = 0; m.emptied = now;
  return { paid: n + extra, extra };
}
/** Visitors who come all at once, and pay at the door. */
function rush(m: Museum, visitors: number): number {
  const paid = Math.floor(visitors * (1 + sumOf(m, 'Sketchbook') / 100));
  m.visitors += visitors; m.soldi += paid;
  return paid;
}

// ---- rivals ---------------------------------------------------------------------------------------------

/** Who would come to see this painting: whoever painted it, and whoever plays a deck of one of its archetypes. */
const callers = new Map<string, string[]>();
export function drawnBy(id: string): string[] {
  if (!callers.has(id)) callers.set(id, STARTER_DECKS.filter((d) => d.tags.some((x) => CARDS[id].tags.includes(x)) || (painterOf(id) && painterOf(rivalOf(d)!.face) === painterOf(id))).map((d) => d.id));
  return callers.get(id)!;
}
/** How much each painting on the wall counts when somebody comes: more beside a Control painting. */
const pull = (m: Museum) => { const wards = working(m).filter((x) => x.tag === 'Wardens'); return m.up.map((p, i) => (p ? wards.reduce((n, w) => (Math.abs(w.i - i) === 1 ? n * w.n : n), 1) : 0)); };
/** How many times as fast as usual rivals come. */
export const callRate = (m: Museum) => { const all = pull(m), n = m.up.filter(Boolean).length; return n ? (all.reduce((a, b) => a + b, 0) / n) * (cityOf(m).id === 'london' ? 2 : 1) : 0; };
/** Who knocks next. Somebody you haven't beaten yet, if any painting on the wall would bring one. */
function caller(m: Museum, rnd: () => number): string | undefined {
  const pulls = pull(m), pick = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  let at = rnd() * pulls.reduce((a, b) => a + b, 0);
  const first = pulls.findIndex((n) => n && (at -= n) < 0), order = [first, ...m.up.keys()].filter((i) => m.up[i]);
  const free = (i: number) => drawnBy(m.up[i]!.id).filter((x) => !m.door.includes(x));
  for (const i of order) { const fresh = free(i).filter((x) => !m.beaten.includes(x)); if (fresh.length) return pick(fresh); }
  for (const i of order) if (free(i).length) return pick(free(i));
  return undefined;
}

// ---- the auction ----------------------------------------------------------------------------------------

export const price = (power: number) => 5 + power;
/** What the other side played in a match, with the Power each of them ended with. `seen` knows the cards you can't see any more, by their number. */
export function played(view: State, side: Side, seen: Record<number, string> = {}): Lot[] {
  const g = new Game(view), all = new Map<number, Card>(), out = new Map<string, Lot>();
  for (const p of view.players) for (const c of [...p.deck, ...p.hand, ...p.discard, ...p.destroyed, ...p.banished]) all.set(c.uid, c);
  for (const r of view.rooms) for (const c of r.cards.flat()) all.set(c.uid, c);
  const real = (id = '') => CARDS[id] && !CARDS[id].token && !CARDS[id].sketch;
  for (const uid of view.rooms.flatMap((r) => r.line[side])) {
    const c = all.get(uid), same = !!c && real(c.def), id = same ? c.def : seen[uid];
    if (!real(id)) continue;
    const here = same && c.room >= 0, power = Math.max(0, same ? (here ? g.power(c) : c.base + c.mod) : CARDS[id].power), was = out.get(id);
    if (!was || power > was.power) out.set(id, { id, power, beat: here && g.winning(c.room) === side });
  }
  return [...out.values()];
}
/** The next auction: the unique paintings you haven't bought yet, and then these. Now and then one of them is unique too, but never one whose unique version you have or could already buy. */
export function appraise(m: Museum, lots: Lot[], rnd = Math.random): Lot[] {
  const kept = m.lots.filter((x) => x.unique && !m.plates.includes(x.id)).map((x) => ({ ...x, kept: true })), not = [...m.plates, ...kept.map((x) => x.id)];
  return [...kept, ...lots.map((x) => (rnd() < 1 - 1 / RARE || not.includes(x.id) ? x : { ...x, unique: true }))];
}
/** Whether this is the one you bought. The same painting can be here twice, if a unique one stayed and the next opponent played it too. */
export const took = (m: Museum, lot: Lot) => m.sold === lot.id && !!lot.unique === m.lots.some((x) => x.unique && x.id === lot.id && m.plates.includes(x.id));
export const owned = (m: Museum, id: string) => [...m.up, ...m.depot].find((p) => p?.id === id) ?? undefined;
export const onShow = (m: Museum, id: string) => m.up.some((p) => p?.id === id);
/** The abilities a painting starts with in this city. */
const firstUse = (m: Museum, id: string) => CARDS[id].tags.slice(0, cityOf(m).abilities);
/** Whether you can buy it: one from each auction, and of a painting you own only one with more Power or a unique one, which takes the other one's place. */
export const wants = (m: Museum, lot: Lot) => !m.sold && (!!lot.unique || (owned(m, lot.id)?.power ?? -1) < lot.power);
/** Buy a painting. It goes straight to a free place on the wall, or to the storeroom. Returns what it cost, or nothing. */
export function buy(m: Museum, lot: Lot, purse: number, now = Date.now()): number {
  const cost = price(lot.power), mine = owned(m, lot.id);
  if (!m.lots.includes(lot) || !wants(m, lot) || cost > purse) return 0;
  m.sold = lot.id;
  if (lot.unique) m.plates = [...new Set([...m.plates, lot.id])];
  if (mine) { mine.power = Math.max(mine.power, lot.power); mine.beat = mine.beat || lot.beat; return cost; }
  const p: Painting = { id: lot.id, power: lot.power, beat: lot.beat, use: firstUse(m, lot.id), fixed: 0, since: now }, at = m.up.indexOf(null);
  if (!m.had.includes(lot.id)) m.had.push(lot.id);
  if (at >= 0) hangAt(m, p, at, now); else m.depot.push(p);
  return cost;
}

// ---- on the wall ----------------------------------------------------------------------------------------

/** Hang a painting in a place. Whatever hung there goes to the storeroom. Returns the hours it draws double for, if it's new and hangs beside an Unveil painting. */
export function hangAt(m: Museum, p: Painting, at: number, now = Date.now()): number {
  if (at < 0 || at >= m.up.length) return 0;
  const was = m.up[at];
  m.depot = m.depot.filter((x) => x !== p);
  if (was) m.depot.push(was);
  m.up[at] = p; p.since = now;
  const hours = p.hung ? 0 : working(m).reduce((n, x) => n + (x.tag === 'Echo' && Math.abs(x.i - at) === 1 ? x.n : 0), 0);
  p.hung = true;
  if (hours) p.until = Math.max(p.until ?? 0, now) + hours * HOUR;
  return hours;
}
export function takeDown(m: Museum, p: Painting): void { const at = m.up.indexOf(p); if (at < 0) return; m.up[at] = null; m.depot.push(p); }
/** Move a painting to another place. If something hangs there, the two change places. Returns how much more the wall draws, for a Move painting's first move of the day. */
export function move(m: Museum, from: number, to: number, now = Date.now()): number {
  const p = m.up[from];
  if (!p || from === to || to < 0 || to >= m.up.length) return 0;
  const mine = working(m).find((x) => x.i === from && x.tag === 'Wayfarers');
  [m.up[from], m.up[to]] = [m.up[to], p];
  if (!mine || p.used === today(now)) return 0;
  p.used = today(now); m.boosts.push({ by: mine.n, until: now + 4 * HOUR });
  return mine.n;
}
export const usedToday = (p: Painting, now = Date.now()) => p.used === today(now);
/** What this painting can be made to do by hand, now that it hangs where it does. */
export const actsOf = (m: Museum, p: Painting): Act[] => (m.up.includes(p) ? p.use.map((x) => TRAITS[x].act).filter((a): a is Act => !!a && !(a === 'repaint' && p.done)) : []);
const strength = (m: Museum, p: Painting, tag: Archetype) => working(m).find((x) => m.up[x.i] === p && x.tag === tag)?.n ?? 0;

/** Press a Touch painting. Returns the hours its neighbours draw double for. */
export function touch(m: Museum, p: Painting, now = Date.now()): number {
  const n = strength(m, p, 'Meddlers'), i = m.up.indexOf(p);
  if (!n || usedToday(p, now)) return 0;
  p.used = today(now);
  for (const q of [m.up[i - 1], m.up[i + 1]]) if (q) q.until = Math.max(q.until ?? 0, now) + n * HOUR;
  return n;
}
/** Take a Return painting off its nail and hang it again. Returns the soldi that come at once. */
export function rehang(m: Museum, p: Painting, now = Date.now()): number {
  const n = strength(m, p, 'Encore');
  if (!n || usedToday(p, now)) return 0;
  p.used = today(now);
  return rush(m, crowds(m, now).each[m.up.indexOf(p)]!.n * n);
}
/** A painting is gone. If an Exhume painting hangs, the first ones each day come back to the storeroom, once each. */
function leave(m: Museum, p: Painting, now: number): boolean {
  const quota = sumOf(m, 'Revenants', m.up.indexOf(p));
  if (m.raised.day !== today(now)) m.raised = { day: today(now), n: 0 };
  m.up = m.up.map((x) => (x === p ? null : x)); m.depot = m.depot.filter((x) => x !== p);
  if (p.back || m.raised.n >= quota) return false;
  m.raised.n++; p.back = true; m.depot.push(p);
  return true;
}
/** Burn a Destroy painting for one that hangs beside it. */
export function burn(m: Museum, p: Painting, beside: Painting, now = Date.now()): { n: number; back: boolean } | null {
  const n = strength(m, p, 'Embers');
  if (!n || Math.abs(m.up.indexOf(p) - m.up.indexOf(beside)) !== 1) return null;
  beside.fame = (beside.fame ?? 0) + n;
  return { n, back: leave(m, p, now) };
}
export const worth = (p: Painting) => Math.floor(price(p.power) / 2);
/** Sell a painting for half its price. A Discard painting that hangs on the wall brings a crowd as it goes. */
export function sell(m: Museum, p: Painting, now = Date.now()): { florins: number; soldi: number; back: boolean } {
  const n = strength(m, p, 'Vanitas'), soldi = n ? rush(m, crowds(m, now).all * n) : 0;
  return { florins: worth(p), soldi, back: leave(m, p, now) };
}
/** Paint a Repaint painting over, once. It becomes one you don't own, that costs more candles if there is one. */
export function repaint(m: Museum, p: Painting, rnd = Math.random): boolean {
  const n = strength(m, p, 'Pentimento'), old = CARDS[p.id], goal = old.cost + n;
  if (!n || p.done) return false;
  const free = PAINTINGS.filter((c) => !owned(m, c.id)), near = Math.min(...free.map((c) => Math.abs(c.cost - goal))), pool = free.filter((c) => Math.abs(c.cost - goal) === near), next = pool[Math.floor(rnd() * pool.length)];
  if (!next) return false;
  p.id = next.id; p.power = Math.max(0, p.power + next.power - old.power); p.use = firstUse(m, next.id); p.done = true;
  if (!m.had.includes(next.id)) m.had.push(next.id);
  return true;
}
/** Choose what a painting does on the wall. Where it can do two things, the one chosen longest ago makes way. */
export function useTrait(m: Museum, p: Painting, tag: Archetype): void {
  if (CARDS[p.id].tags.includes(tag) && !p.use.includes(tag)) p.use = [tag, ...p.use].slice(0, cityOf(m).abilities);
}

/** What the next restoration of a painting costs, or nothing if this city can't do any more. */
export const mendCost = (m: Museum, p: Painting) => (p.fixed >= cityOf(m).mends ? 0 : Math.ceil(MEND_COST[p.fixed] * (1 - Math.min(MOST_OFF, sumOf(m, 'Blight')) / 100)));
/** Restore a painting: its crowd doubles, and its card gets a new look. Returns which one, and the florins Commission paintings pay. */
export function mend(m: Museum, p: Painting): { look: (typeof MENDS)[number]; florins: number } | null {
  const cost = mendCost(m, p);
  if (!cost || cost > m.soldi) return null;
  m.soldi -= cost; m.fixes++;
  return { look: MENDS[p.fixed++], florins: working(m).filter((x) => x.tag === 'Commissions' && m.fixes % x.n === 0).length };
}
export const placeCost = (m: Museum) => (m.up.length < cityOf(m).places ? PLACE_COST[m.up.length] : 0);
export function addPlace(m: Museum): boolean {
  const cost = placeCost(m);
  if (!cost || cost > m.soldi) return false;
  m.soldi -= cost; m.up.push(null);
  return true;
}

// ---- after a match, and on to the next city -----------------------------------------------------------------

export interface Cheer { minutes: number; gathered: number; beaten: string }
/** You've won: people talk about it, and Gather and Stakes paintings do what they do. `foe` is the rival you played, if it was one. */
export function cheer(m: Museum, raised: boolean, foe = '', now = Date.now()): Cheer {
  const minutes = Math.max(CHEER, raised ? 60 * sumOf(m, 'Gamblers') : 0), gathered = sumOf(m, 'Wild Hunt'), first = !!foe && !m.beaten.includes(foe);
  m.double = Math.max(m.double, now + minutes * MINUTE);
  if (gathered) for (const p of m.up) if (p?.use.includes('Wild Hunt')) p.fame = (p.fame ?? 0) + gathered;
  if (first) m.beaten.push(foe);
  m.door = m.door.filter((x) => x !== foe);
  return { minutes: m.up.some(Boolean) ? minutes : 0, gathered, beaten: first ? foe : '' };
}
export const nextCity = (m: Museum): City | undefined => CITIES[m.city + 1];
/** Enough people have seen this museum, and you've beaten enough rivals. */
export const cityDone = (m: Museum) => m.visitors >= cityOf(m).visitors && m.beaten.length >= cityOf(m).rivals;
/**
 * Move to the next city. What hangs stays there for good, except for one painting. The storeroom comes along, but only the painting you take keeps its restorations,
 * or everything worth having would travel in the storeroom. Looks, the guest book and florins are yours. Soldi stay behind.
 */
export function travel(m: Museum, take: Painting, now = Date.now()): boolean {
  if (!nextCity(m) || !cityDone(m)) return false;
  m.past.push({ city: m.city, ids: m.up.filter((p): p is Painting => !!p && p !== take).map((p) => p.id) });
  m.depot = m.depot.filter((p) => p !== take);
  m.city++;
  if (!m.prizes.includes(`hall-${m.city}`)) m.prizes.push(`hall-${m.city}`);
  m.table.hall = '';
  for (const p of m.depot) p.fixed = 0;
  for (const p of [take, ...m.depot]) { delete p.fame; delete p.until; p.use = [...new Set([...p.use, ...CARDS[p.id].tags])].slice(0, cityOf(m).abilities); }
  m.up = [take]; take.since = now;
  Object.assign(m, { soldi: 0, box: 0, visitors: 0, emptied: now, at: now, boosts: [], double: 0 });
  return true;
}

// ---- numbers in words -----------------------------------------------------------------------------------------

/** 12,345 in full, and 1.23 million for anything a wall wouldn't have room for. */
export const big = (n: number) => new Intl.NumberFormat(lang === 'es' ? 'es' : 'en', n >= 1e6 ? { notation: 'compact', maximumFractionDigits: 2 } : { maximumFractionDigits: 0 }).format(Math.floor(n));
export const soldi = (n: number) => trn(n, '{m} soldo', '{m} soldi', { m: big(n) });
