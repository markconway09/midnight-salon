import { tr, trn } from '../lang';
import { CARDS } from '../engine/cards';
import { ARCHETYPES, STARTER_DECKS } from '../engine/decks';
import { ROOMS } from '../engine/rooms';
import { type Archetype, isPlayedOut, type Result, type Side, type State } from '../engine/types';
import { appraise, type Cheer, cheer, CITIES, cityOf, KNOCK, type Lot, MEND_COST, type Painting } from './idle';
import { type Look, openLooks, type Opened, practise, type Promotion, type Wins } from './looks';
import type { Place } from './prizes';
import { tagName } from './tags';

/**
 * What a match pays, and what your museum is made of. You win florins at the table and spend them on paintings: after every match, the auction sells what your opponent played.
 * What those paintings do once they hang is in idle.ts. None of it changes the rules: every card can always be played.
 */
export interface Request { kind: string; tag?: Archetype; have: number }
export interface Museum {
  name: string;
  /** Which city it's in, from 0. */
  city: number;
  /** The places on the wall, from left to right, and the paintings in the storeroom. */
  up: (Painting | null)[];
  depot: Painting[];
  /** Every painting that has ever been yours. */
  had: string[];
  /** The cards whose unique painting you've bought, and with it the name plate. Selling the painting or moving city doesn't change that. */
  plates: string[];
  /** The auction: what your last opponent played, who that was, and the painting you've bought from it. */
  lots: Lot[];
  from: string;
  sold: string;
  /** Nobody has looked at this auction yet. */
  fresh: boolean;
  /** Your small coins, and the ones waiting in the collection box since you last emptied it. */
  soldi: number;
  box: number;
  emptied: number;
  /** The last time visitors were counted, and how many have come to this city. */
  at: number;
  visitors: number;
  /** Move paintings that have been moved today, until when your crowd is doubled after a win, and until when it's three times as big after a move. */
  boosts: { by: number; until: number }[];
  double: number;
  triple: number;
  /** Restorations done so far, and the paintings that came back today. */
  fixes: number;
  raised: { day: string; n: number };
  /** Rivals at the door, how many hours nearer the next one is, and the ones you've beaten: all by the name of their deck. */
  door: string[];
  knock: number;
  beaten: string[];
  /** What you left behind in the cities before this one. */
  past: { city: number; ids: string[] }[];
  requests: Request[];
  /** Prizes won in drafts, and which ones are in use. An empty name is what everybody starts with. */
  prizes: string[];
  table: Record<Place, string>;
}
export const newMuseum = (): Museum => ({
  name: 'My museum', city: 0, up: [null], depot: [], had: [], plates: [], lots: [], from: '', sold: '', fresh: false, soldi: 0, box: 0, emptied: 0, at: 0, visitors: 0, boosts: [], double: 0, triple: 0, fixes: 0, raised: { day: '', n: 0 },
  door: [], knock: KNOCK, beaten: [], past: [], requests: [], prizes: [], table: { candle: '', watch: '', cloth: '', wall: '', hall: '', back: '', pointer: '' },
});

// ---- museums from before ----------------------------------------------------------------------------

/** What museums were at first: a collection you kept, with varnish for sale. */
type Collection = { owned?: Record<string, { varnish?: boolean; frame?: string }> };
/** Paintings used to be bought for good. Whoever has some gets back what they paid, varnish too, and a card whose frames the painting had opened keeps them. Returns what's owed. */
export function closeCollection(m: Museum & Collection, looks: Record<string, Look>, wins: Wins, opened: Opened = {}): number {
  let owed = 0;
  for (const [id, own] of Object.entries(m.owned ?? {})) {
    if (!CARDS[id]) continue;
    const paid = 2 + CARDS[id].cost;
    owed += own.varnish ? 3 * paid : paid;
    if (own.frame) looks[id] ??= { border: own.frame };
    wins[id] = Math.max(1, wins[id] ?? 0);
    if (own.varnish) opened[id] = [...new Set([...(opened[id] ?? []), 'varnish'])];
  }
  if (m.owned) { delete m.owned; m.lots = []; }
  return owed;
}
/** After that, paintings hung for three matches on up to ten places. Those that were up are yours now, and extra places are paid back, because everybody begins again with one. Returns what's owed. */
const PLACES_WERE = [50, 100, 150, 200];
export function openWalls(m: Museum & { show?: { id: string }[]; sale?: string; extra?: number; changed?: boolean }): number {
  if (!m.show) return 0;
  const mine = [...new Set(m.show.map((x) => x.id))].filter((id) => CARDS[id] && !CARDS[id].token && !CARDS[id].sketch).map((id): Painting => ({ id, power: Math.max(0, CARDS[id].power), use: CARDS[id].tags.slice(0, 1), fixed: 0, since: 0 }));
  const owed = PLACES_WERE.slice(0, m.extra ?? 0).reduce((a, b) => a + b, 0);
  m.up = [mine[0] ? { ...mine[0], hung: true } : null]; m.depot = mine.slice(1); m.had = mine.map((p) => p.id); m.lots = [];
  delete m.show; delete m.sale; delete m.extra; delete m.changed;
  return owed;
}
/** Leave out whatever this version of the game doesn't know, and keep what a painting's restorations have opened. */
export function tidyMuseum(m: Museum, opened: Opened = {}): void {
  m.city = Math.min(CITIES.length - 1, Math.max(0, Math.floor(m.city) || 0));
  const c = cityOf(m), seen = new Set<string>();
  const good = (p: Painting | null): Painting | null => {
    if (!p || !CARDS[p.id] || CARDS[p.id].token || seen.has(p.id)) return null;
    seen.add(p.id);
    const tags = CARDS[p.id].tags, use = p.use.filter((x) => tags.includes(x));
    p.use = (use.length ? use : tags).slice(0, c.abilities); p.fixed = Math.min(MEND_COST.length, Math.max(0, p.fixed || 0)); p.power = Math.max(0, p.power || 0);
    if (p.fixed) openLooks(opened, p.id, p.fixed);
    return p;
  };
  m.up = (m.up.length ? m.up : [null]).slice(0, c.places).map(good); m.depot = m.depot.map(good).filter((p) => !!p);
  m.lots = m.lots.filter((x) => CARDS[x.id]); m.plates = [...new Set(m.plates)].filter((id) => CARDS[id]);
  m.door = m.door.filter((id) => STARTER_DECKS.some((d) => d.id === id)); m.beaten = [...new Set(m.beaten)].filter((id) => STARTER_DECKS.some((d) => d.id === id));
}

// ---- patrons' requests ----------------------------------------------------------------------------

interface Outcome { won: boolean; raised: boolean; dawn: boolean; bestRoom: number; stats: State['players'][0]['stats']; deck: string[] }
interface Kind { goal: number; pay: number; text(goal: number, tag?: Archetype): string; count(o: Outcome, tag?: Archetype): number }
export const KINDS: Record<string, Kind> = {
  win: { goal: 2, pay: 4, text: (n) => tr('Win {n} matches', { n }), count: (o) => Number(o.won) },
  raise: { goal: 1, pay: 5, text: () => tr('Win a match after raising the stakes'), count: (o) => Number(o.won && o.raised) },
  dawn: { goal: 3, pay: 4, text: (n) => tr('Play {n} matches to dawn', { n }), count: (o) => Number(o.dawn) },
  margin: { goal: 1, pay: 4, text: () => tr('Win a room by 15 Power or more'), count: (o) => Number(o.bestRoom >= 15) },
  touch: { goal: 5, pay: 5, text: (n) => tr('Touch {n} cards', { n }), count: (o) => o.stats.touches },
  commission: { goal: 3, pay: 5, text: (n) => tr('Finish {n} Commissions', { n }), count: (o) => o.stats.commissions },
  unveil: { goal: 14, pay: 4, text: (n) => tr('Trigger {n} Unveil abilities', { n }), count: (o) => o.stats.unveils },
  destroy: { goal: 7, pay: 5, text: (n) => tr('Have {n} of your cards destroyed', { n }), count: (o) => o.stats.destroyed },
  discard: { goal: 7, pay: 5, text: (n) => tr('Discard {n} cards', { n }), count: (o) => o.stats.discarded },
  sketch: { goal: 4, pay: 4, text: (n) => tr('Use {n} Sketches', { n }), count: (o) => o.stats.sketches },
  repaint: { goal: 5, pay: 5, text: (n) => tr('Repaint your cards {n} times', { n }), count: (o) => o.stats.repaints },
  distort: { goal: 6, pay: 5, text: (n) => tr('Distort your cards {n} times', { n }), count: (o) => o.stats.distorts },
  move: { goal: 10, pay: 5, text: (n) => tr('Move your cards {n} times', { n }), count: (o) => o.stats.moved },
  style: { goal: 1, pay: 6, text: (_, tag) => tr('Win with a deck that has 5 {kind} cards', { kind: tagName(tag!) }), count: (o, tag) => Number(o.won && o.deck.filter((id) => CARDS[id]?.tags.includes(tag!)).length >= 5) },
};
export const requestText = (r: Request) => KINDS[r.kind].text(KINDS[r.kind].goal, r.tag);

const pick = <T>(xs: readonly T[], rnd: () => number): T => xs[Math.floor(rnd() * xs.length)];

/** Keep three different requests. */
export function restock(m: Museum, rnd = Math.random): void {
  m.requests = m.requests.filter((r) => KINDS[r.kind] && r.have < KINDS[r.kind].goal);
  while (m.requests.length < 3) {
    const kind = pick(Object.keys(KINDS).filter((k) => !m.requests.some((r) => r.kind === k)), rnd);
    m.requests.push({ kind, have: 0, ...(kind === 'style' ? { tag: pick(Object.keys(ARCHETYPES) as Archetype[], rnd) } : {}) });
  }
}

// ---- payday ---------------------------------------------------------------------------------------

export const DOOR = 2, FLORENTINE = 3;
export interface Payday {
  lines: [string, number][];
  requests: { text: string; from: number; to: number; goal: number; pay: number }[];
  promoted: Promotion[];
  before: number;
  after: number;
  /** The room that multiplied it all, and by how much. */
  market: { name: string; times: number } | null;
  /** What a win did for your museum. */
  cheer: Cheer | null;
}
/** Who you played: their name, what's for sale after it, and the name of their deck if they're one of the rivals in the guest book. */
export interface Foe { name: string; lots: Lot[]; rival?: string }

/** Work out what a finished match pays in florins and mastery, hold a new auction, and say how. The purse never drops below zero. */
export function settle(m: Museum, purse: number, view: State, result: Result, me: Side, deck: string[], totals: [number, number][], foe: Foe, wins: Wins = {}, now = Date.now(), rnd = Math.random): Payday {
  const won = result.winner === me, dawn = isPlayedOut(result), { raised } = view.players[me];
  const o: Outcome = {
    won, dawn, deck, raised, stats: view.players[me].stats,
    bestRoom: dawn ? Math.max(...totals.map((t) => t[me] - t[1 - me])) : 0,
  };
  const lines: [string, number][] = [];
  // The Genie can have been wished for florins.
  const { fortune } = view.players[me];
  if (won) lines.push([tr('Stake won'), result.florins]);
  else if (result.winner !== null && fortune) lines.push([tr('Stake, kept safe by the Genie'), 0]);
  else if (result.winner !== null) lines.push([tr('Stake lost'), -Math.min(purse, result.florins)]);
  if (dawn) lines.push([tr('Ticket sales'), DOOR]);
  if (won && cityOf(m).id === 'florence') lines.push([tr('A win in Florence'), FLORENTINE]);
  // Some rooms pay the winner more. Whoever loses never loses more for it.
  const stall = won ? view.rooms.find((r) => r.open && ROOMS[r.def]?.pays) : undefined, market = stall ? { name: ROOMS[stall.def].name, times: ROOMS[stall.def].pays! } : null;
  const promoted = practise(wins, won, deck, market?.times);
  const requests = m.requests.map((r) => {
    const k = KINDS[r.kind], from = r.have;
    r.have = Math.min(k.goal, from + k.count(o, r.tag));
    if (r.have >= k.goal) lines.push([requestText(r), k.pay]);
    return { text: requestText(r), from, to: r.have, goal: k.goal, pay: k.pay };
  });
  const doubled = (times: number) => (times - 1) * lines.reduce((n, [, v]) => n + v, 0);
  if (market) lines.push([market.name, doubled(market.times)]);
  if (won && fortune) lines.push([tr('Your wish to the Genie'), doubled(2)]);
  restock(m, rnd);
  Object.assign(m, { lots: appraise(m, foe.lots, rnd), from: foe.name, sold: '', fresh: foe.lots.length > 0 });
  const after = Math.max(0, lines.reduce((n, [, v]) => n + v, purse));
  return { lines, requests, promoted, before: purse, after, market, cheer: won ? cheer(m, raised, foe.rival, now) : null };
}
export const florins = (n: number) => trn(n, '{n} florin', '{n} florins');
