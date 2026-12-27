import { tr, trn } from '../lang';
import { CARDS, COLLECTION } from '../engine/cards';
import { ARCHETYPES } from '../engine/decks';
import { ROOMS } from '../engine/rooms';
import { type Archetype, isPlayedOut, type Result, type Side, type State } from '../engine/types';
import credits from '../art-credits.json';
import { CHOICES, isOpen, type Look, practise, type Promotion, type Wins } from './looks';
import type { Place } from './prizes';
import { tagName } from './tags';

/**
 * What florins are for. You win them at the table and spend them on paintings, which hang in your museum for three matches and then leave.
 * While one hangs, a win with that card gives twice the mastery and a loss still gives some, and visitors pay to see it. None of it changes the rules: every card can always be played.
 */
export interface Request { kind: string; tag?: Archetype; have: number }
/** A painting on show, and how many more matches it stays. Until a match has been played it also says how it was bought, so it can go back. */
export interface Hung { id: string; left: number; bought?: { paid: number; at: number; sale: boolean } }
export interface Museum {
  name: string;
  show: Hung[];
  lots: string[];
  /** The lot at half price: the one whose card has the least mastery. Empty once it's sold. */
  sale: string;
  requests: Request[];
  /** Places you've had added to your walls. They stay. */
  extra: number;
  /** The auction has been changed since your last match. It only happens once a night. */
  changed: boolean;
  /** Prizes won in drafts, and which ones are in use. An empty name is what everybody starts with. */
  prizes: string[];
  table: Record<Place, string>;
}
export const newMuseum = (): Museum => ({ name: 'My museum', show: [], lots: [], sale: '', requests: [], extra: 0, changed: false, prizes: [], table: { candle: '', watch: '', cloth: '', hall: '', back: '', pointer: '' } });

/** Places on the walls to begin with, matches a painting stays for, and paintings in an auction. */
export const WALL = 6, STAY = 3, LOTS = 8;
/** What each extra place on the walls costs, one after the other, and what it costs to see eight other paintings. */
export const PLACE_COST = [50, 100, 150, 200], CHANGE_COST = 5;
export const wallOf = (m: Museum) => WALL + m.extra;
/** The chance that visitors love a painting you didn't play with. Its card gets a point of mastery, and nothing else. */
export const LOVED = 0.33;
/** What a painting costs. Even a bargain in a good set earns back no more than its price, so a museum is where florins go, not where they come from. */
export const price = (id: string) => 6 + CARDS[id].cost;
export const asking = (m: Museum, id: string) => (id === m.sale ? Math.ceil(price(id) / 2) : price(id));
export const onShow = (m: Museum, id: string) => m.show.some((x) => x.id === id);

/** Paintings that belong together: two or more by one painter, or two or more of one archetype. Each set pays extra after every match. */
export interface ShowSet { name: string; ids: string[]; pay: number }
const painter = (id: string) => (credits as Record<string, { artist: string }>)[id]?.artist ?? '';
export function setsOf(ids: string[]): ShowSet[] {
  const gather = (of: (id: string) => string[]) => { const by = new Map<string, string[]>(); for (const id of ids) for (const k of of(id)) by.set(k, [...(by.get(k) ?? []), id]); return [...by]; };
  return [
    ...gather((id) => [painter(id)].filter((a) => a && !a.startsWith('Unknown'))).filter(([, x]) => x.length > 1).map(([a, x]) => ({ name: tr('{n} by {painter}', { n: x.length, painter: tr(a) }), ids: x, pay: 2 * (x.length - 1) })),
    ...(gather((id) => CARDS[id].tags) as [Archetype, string[]][]).filter(([, x]) => x.length > 1).map(([t, x]) => ({ name: `${tagName(t)} (${x.length})`, ids: x, pay: x.length - 1 })),
  ].sort((a, b) => b.pay - a.pay);
}
export const setPay = (ids: string[]) => setsOf(ids).reduce((n, x) => n + x.pay, 0);
/** What visitors pay after the next match: a florin for each painting, and extra for sets. */
export const takings = (m: Museum) => m.show.length + setPay(m.show.map((x) => x.id));

/** Hang a painting from the auction. Returns what it cost, or nothing if there's no place, no such lot or not enough money. */
export function hang(m: Museum, id: string, purse: number): number {
  if (!m.lots.includes(id) || m.show.length >= wallOf(m) || asking(m, id) > purse) return 0;
  const paid = asking(m, id), at = m.lots.indexOf(id), sale = m.sale === id;
  m.lots.splice(at, 1);
  if (sale) m.sale = '';
  m.show.push({ id, left: STAY, bought: { paid, at, sale } });
  return paid;
}
/** Change your mind: a painting bought since your last match goes back to the auction, to the price it had. Returns what you get back, or nothing if it's too late. */
export function giveBack(m: Museum, id: string): number {
  const bought = m.show.find((x) => x.id === id)?.bought;
  if (!bought) return 0;
  takeDown(m, id);
  // The auction it came from may have made way for another one.
  if (bought.at >= 0) { m.lots.splice(bought.at, 0, id); if (bought.sale) m.sale = id; }
  return bought.paid;
}
/** Take a painting off the wall before its time. Nobody pays you anything for it. */
export function takeDown(m: Museum, id: string): void { m.show = m.show.filter((x) => x.id !== id); }
/** Have another place added to your walls, for good. Returns what it cost, or nothing if there are no more to add or not enough money. */
export function addPlace(m: Museum, purse: number): number {
  const cost = PLACE_COST[m.extra] ?? 0;
  if (!cost || cost > purse) return 0;
  m.extra++;
  return cost;
}
/** Send the auction away and have eight other paintings brought in, with a new bargain. Once after every match. Returns what it cost, or nothing. */
export function changeLots(m: Museum, purse: number, wins: Wins = {}, rnd = Math.random): number {
  if (m.changed || purse < CHANGE_COST) return 0;
  const seen = m.lots;
  // What you've bought tonight can still go back for its price, but not into an auction that's gone.
  for (const x of m.show) if (x.bought) x.bought = { ...x.bought, at: -1, sale: false };
  restock(m, true, wins, rnd, seen);
  m.changed = true;
  return CHANGE_COST;
}

/** What museums were before: a collection you kept, with varnish for sale. */
type Collection = { owned?: Record<string, { varnish?: boolean; frame?: string }> };
/** Paintings used to be bought for good. Whoever has some gets back what they paid, varnish too, and a card whose frames the painting had opened keeps them. Returns what's owed. */
export function closeCollection(m: Museum & Collection, looks: Record<string, Look>, wins: Wins): number {
  let owed = 0;
  for (const [id, own] of Object.entries(m.owned ?? {})) {
    if (!CARDS[id]) continue;
    const paid = 2 + CARDS[id].cost;
    owed += own.varnish ? 3 * paid : paid;
    if (own.frame) looks[id] ??= { border: own.frame };
    wins[id] = Math.max(1, wins[id] ?? 0);
    if (own.varnish && isOpen(CHOICES.finish[0], wins[id])) (looks[id] ??= {}).finish = CHOICES.finish[0].id;
  }
  if (m.owned) { delete m.owned; m.lots = []; }
  return owed;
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

/** Keep three different requests, and hold a new auction after every match. The painting whose card has the least mastery is at half price. None of the `seen` ones come back. */
export function restock(m: Museum, newLots: boolean, wins: Wins = {}, rnd = Math.random, seen: string[] = []): void {
  m.requests = m.requests.filter((r) => KINDS[r.kind] && r.have < KINDS[r.kind].goal);
  while (m.requests.length < 3) {
    const kind = pick(Object.keys(KINDS).filter((k) => !m.requests.some((r) => r.kind === k)), rnd);
    m.requests.push({ kind, have: 0, ...(kind === 'style' ? { tag: pick(Object.keys(ARCHETYPES) as Archetype[], rnd) } : {}) });
  }
  m.show = m.show.filter((x) => CARDS[x.id] && x.left > 0).slice(0, wallOf(m));
  m.lots = m.lots.filter((id) => CARDS[id] && !onShow(m, id));
  // An auction you've bought empty stays empty until the next match.
  if (!newLots && (m.lots.length || m.show.some((x) => x.bought))) return;
  const free = COLLECTION.map((c) => c.id).filter((id) => !onShow(m, id) && !seen.includes(id));
  m.lots = [];
  while (m.lots.length < LOTS && free.length) m.lots.push(free.splice(Math.floor(rnd() * free.length), 1)[0]);
  m.sale = m.lots.reduce((a, b) => ((wins[b] ?? 0) < (wins[a] ?? 0) ? b : a));
}

// ---- payday ---------------------------------------------------------------------------------------

export const DOOR = 2;
export interface Payday {
  lines: [string, number][];
  requests: { text: string; from: number; to: number; goal: number; pay: number }[];
  /** Paintings that have been on show for their last match. */
  gone: string[];
  /** Cards you played with while they were on show, which learn more from a win and something from a loss. */
  shown: string[];
  /** Paintings you didn't play with that visitors loved: a point of mastery for each. */
  loved: string[];
  promoted: Promotion[];
  before: number;
  after: number;
  /** The room that multiplied it all, and by how much. */
  market: { name: string; times: number } | null;
}

/** Work out what a finished match pays in florins and mastery, update the museum, and say how. The purse never drops below zero. */
export function settle(m: Museum, purse: number, view: State, result: Result, me: Side, deck: string[], totals: [number, number][], wins: Wins = {}, rnd = Math.random): Payday {
  const won = result.winner === me, dawn = isPlayedOut(result);
  const o: Outcome = {
    won, dawn, deck, raised: view.players[me].raised, stats: view.players[me].stats,
    bestRoom: dawn ? Math.max(...totals.map((t) => t[me] - t[1 - me])) : 0,
  };
  const lines: [string, number][] = [];
  if (won) lines.push([tr('Stake won'), result.florins]);
  else if (result.winner !== null) lines.push([tr('Stake lost'), -Math.min(purse, result.florins)]);
  if (dawn) lines.push([tr('Ticket sales'), DOOR]);
  // Visitors come during every match, also the last one a painting is here for.
  if (m.show.length) lines.push([tr('Museum visitors'), m.show.length]);
  const hung = m.show.map((x) => x.id), sets = setsOf(hung), shown = hung.filter((id) => deck.includes(id)), loved = hung.filter((id) => !deck.includes(id) && rnd() < LOVED);
  if (sets.length) lines.push([trn(sets.length, 'Set: {name}', 'Sets: {name}', { name: sets.map((x) => x.name).join(', ') }), setPay(hung)]);
  // Some rooms pay the winner more. Whoever loses never loses more for it.
  const stall = won ? view.rooms.find((r) => r.open && ROOMS[r.def]?.pays) : undefined, market = stall ? { name: ROOMS[stall.def].name, times: ROOMS[stall.def].pays! } : null;
  const promoted = practise(wins, won, deck, shown, loved, market?.times);
  for (const x of m.show) { x.left--; delete x.bought; }
  const gone = m.show.filter((x) => x.left <= 0).map((x) => x.id);
  const requests = m.requests.map((r) => {
    const k = KINDS[r.kind], from = r.have;
    r.have = Math.min(k.goal, from + k.count(o, r.tag));
    if (r.have >= k.goal) lines.push([requestText(r), k.pay]);
    return { text: requestText(r), from, to: r.have, goal: k.goal, pay: k.pay };
  });
  if (market) lines.push([market.name, (market.times - 1) * lines.reduce((n, [, v]) => n + v, 0)]);
  restock(m, true, wins, rnd);
  m.changed = false;
  const after = Math.max(0, lines.reduce((n, [, v]) => n + v, purse));
  return { lines, requests, gone, shown, loved, promoted, before: purse, after, market };
}
export const florins = (n: number) => trn(n, '{n} florin', '{n} florins');
