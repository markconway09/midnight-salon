import { CARDS, COLLECTION } from '../engine/cards';
import { ARCHETYPES } from '../engine/decks';
import type { Archetype, Result, Side, State } from '../engine/types';

/**
 * What florins are for. You win them at the table, spend them on paintings at the auction, and your museum grows.
 * None of it changes the rules: every card can always be played, and buying its painting only changes how yours looks.
 */
export type Frame = 'gilt' | 'silver' | 'ebony' | 'rose' | 'verdigris' | 'lapis';
export const FRAMES: [Frame, string][] = [['silver', 'Silver'], ['ebony', 'Ebony'], ['rose', 'Rose gold'], ['verdigris', 'Verdigris'], ['lapis', 'Lapis'], ['gilt', 'Gilt']];

export interface Request { kind: string; tag?: Archetype; have: number }
export interface Museum {
  name: string;
  owned: Record<string, { frame: Frame; varnish: boolean }>;
  lots: string[];
  requests: Request[];
  /** Index into RANKS: chosen wall colour and card back. */
  wall: number;
  back: number;
}
export const newMuseum = (): Museum => ({ name: 'My museum', owned: {}, lots: [], requests: [], wall: 0, back: 0 });

/** Rank depends only on how many paintings hang on your walls. Each one unlocks a wall colour and a card back. */
export const RANKS: { at: number; name: string; wall: string; back: string }[] = [
  { at: 0, name: 'Spare Room', wall: 'Burgundy', back: 'Kennet cotton' },
  { at: 4, name: 'Cabinet of Curiosities', wall: 'Bottle green', back: 'Green silk' },
  { at: 10, name: 'Small Gallery', wall: 'Prussian blue', back: 'Crimson silk' },
  { at: 20, name: 'Town Museum', wall: 'Ochre', back: 'Snakeshead cotton' },
  { at: 40, name: 'Grand Museum', wall: 'Violet', back: 'Strawberry Thief' },
  { at: 80, name: 'National Treasure', wall: 'Charcoal', back: 'Lacquered binding' },
];
export const hung = (m: Museum) => Object.keys(m.owned).length;
export const rankOf = (m: Museum) => RANKS.reduce((best, r, i) => (hung(m) >= r.at ? i : best), 0);

export const price = (id: string) => 2 + CARDS[id].cost;
export const varnishPrice = (id: string) => 2 * price(id);

// ---- patrons' requests ----------------------------------------------------------------------------

interface Outcome { won: boolean; raised: boolean; dawn: boolean; bestRoom: number; stats: State['players'][0]['stats']; deck: string[] }
interface Kind { goal: number; pay: number; text(goal: number, tag?: Archetype): string; count(o: Outcome, tag?: Archetype): number }
const plural = (n: number, one: string, many = one + 's') => (n === 1 ? one : many);
export const KINDS: Record<string, Kind> = {
  win: { goal: 2, pay: 4, text: (n) => `Win ${n} matches`, count: (o) => Number(o.won) },
  raise: { goal: 1, pay: 5, text: () => 'Win a match after raising the stakes', count: (o) => Number(o.won && o.raised) },
  dawn: { goal: 3, pay: 4, text: (n) => `Play ${n} matches to dawn`, count: (o) => Number(o.dawn) },
  margin: { goal: 1, pay: 4, text: () => 'Win a room by 15 Power or more', count: (o) => Number(o.bestRoom >= 15) },
  touch: { goal: 5, pay: 5, text: (n) => `Touch ${n} cards`, count: (o) => o.stats.touches },
  commission: { goal: 3, pay: 5, text: (n) => `Finish ${n} Commissions`, count: (o) => o.stats.commissions },
  unveil: { goal: 14, pay: 4, text: (n) => `Trigger ${n} Unveil abilities`, count: (o) => o.stats.unveils },
  destroy: { goal: 7, pay: 5, text: (n) => `Have ${n} of your cards destroyed`, count: (o) => o.stats.destroyed },
  discard: { goal: 7, pay: 5, text: (n) => `Discard ${n} cards`, count: (o) => o.stats.discarded },
  sketch: { goal: 4, pay: 4, text: (n) => `Use ${n} Sketches`, count: (o) => o.stats.sketches },
  repaint: { goal: 5, pay: 5, text: (n) => `Repaint your cards ${n} times`, count: (o) => o.stats.repaints },
  distort: { goal: 6, pay: 5, text: (n) => `Distort your cards ${n} times`, count: (o) => o.stats.distorts },
  move: { goal: 10, pay: 5, text: (n) => `Move your cards ${n} times`, count: (o) => o.stats.moved },
  style: { goal: 1, pay: 6, text: (_, tag) => `Win with a deck that has 5 ${tag} cards`, count: (o, tag) => Number(o.won && o.deck.filter((id) => CARDS[id]?.tags.includes(tag!)).length >= 5) },
};
export const requestText = (r: Request) => KINDS[r.kind].text(KINDS[r.kind].goal, r.tag);

const pick = <T>(xs: readonly T[], rnd: () => number): T => xs[Math.floor(rnd() * xs.length)];

/** Keep three different requests and four lots on offer. */
export function restock(m: Museum, newLots: boolean, rnd = Math.random): void {
  m.requests = m.requests.filter((r) => KINDS[r.kind] && r.have < KINDS[r.kind].goal);
  while (m.requests.length < 3) {
    const kind = pick(Object.keys(KINDS).filter((k) => !m.requests.some((r) => r.kind === k)), rnd);
    m.requests.push({ kind, have: 0, ...(kind === 'style' ? { tag: pick(Object.keys(ARCHETYPES) as Archetype[], rnd) } : {}) });
  }
  m.lots = newLots ? [] : m.lots.filter((id) => CARDS[id] && !m.owned[id]);
  const free = COLLECTION.map((c) => c.id).filter((id) => !m.owned[id] && !m.lots.includes(id));
  while (m.lots.length < 4 && free.length) m.lots.push(free.splice(Math.floor(rnd() * free.length), 1)[0]);
}

// ---- payday ---------------------------------------------------------------------------------------

export const DOOR = 2;
export interface Payday {
  lines: [string, number][];
  requests: { text: string; from: number; to: number; goal: number; pay: number }[];
  before: number;
  after: number;
}

/** Work out what a finished match pays, update the museum, and say how. The purse never drops below zero. */
export function settle(m: Museum, purse: number, view: State, result: Result, me: Side, deck: string[], totals: [number, number][], rnd = Math.random): Payday {
  const won = result.winner === me, dawn = result.reason !== 'retreat';
  const o: Outcome = {
    won, dawn, deck, raised: view.players[me].raised, stats: view.players[me].stats,
    bestRoom: dawn ? Math.max(...totals.map((t) => t[me] - t[1 - me])) : 0,
  };
  const lines: [string, number][] = [];
  if (won) lines.push(['Stake won', result.florins]);
  else if (result.winner !== null) lines.push(['Stake lost', -Math.min(purse, result.florins)]);
  if (dawn) lines.push(['Ticket sales', DOOR]);
  const requests = m.requests.map((r) => {
    const k = KINDS[r.kind], from = r.have;
    r.have = Math.min(k.goal, from + k.count(o, r.tag));
    if (r.have >= k.goal) lines.push([requestText(r), k.pay]);
    return { text: requestText(r), from, to: r.have, goal: k.goal, pay: k.pay };
  });
  restock(m, true, rnd);
  const after = Math.max(0, lines.reduce((n, [, v]) => n + v, purse));
  return { lines, requests, before: purse, after };
}
export const florins = (n: number) => `${n} ${plural(n, 'florin')}`;
