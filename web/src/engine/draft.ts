import { AUGMENTS } from './augments';
import { type CardDef, COLLECTION, CARDS, augmented } from './cards';
import { MAX_TAGS } from './decks';
import type { Boosts } from './game';
import { HOUSE } from './house';
import { type Archetype, DECK_SIZE } from './types';

/** Picks in a draft, one for every card in a deck. */
export const ROUNDS = DECK_SIZE;
export const CHOICES = 3;
/** The Costs a deck can miss. The last one takes in everything that costs more. */
export const COSTS = [1, 2, 3, 4, 5, 6];
/** Which of those a card counts as. */
export const costOf = (c: CardDef): number => Math.min(Math.max(c.cost, COSTS[0]), COSTS.at(-1)!);
/** The Costs this pile of cards has nothing for yet. */
export const missing = (picks: string[]): number[] => COSTS.filter((n) => !picks.some((id) => costOf(CARDS[id]) === n));
type Rnd = () => number;

/** How many of these cards belong to each strategy, strongest first. Every Sketch is a Sketchbook card, so that tag alone says little. */
export function leanings(picks: string[]): [Archetype, number][] {
  const n = new Map<Archetype, number>();
  for (const id of picks) for (const t of CARDS[id].tags) if (!(CARDS[id].sketch && t === 'Sketchbook')) n.set(t, (n.get(t) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
/** The one or two archetypes a pile of cards leans to, if any. */
export const suits = (cards: string[]): Archetype[] => leanings(cards).filter(([, n]) => n >= 3).slice(0, MAX_TAGS).map(([t]) => t);
/** How well a card goes with what's already been picked. */
export const fit = (def: CardDef, picks: string[]): number => fits(picks)(def);
/** The same for many cards at once: what's been picked is only counted once. */
function fits(picks: string[]): (def: CardDef) => number {
  const n = Object.fromEntries(leanings(picks));
  return (def) => def.tags.reduce((sum, t) => sum + (n[t] ?? 0), 0) / Math.sqrt(def.tags.length);
}

function weighted(pool: CardDef[], weight: (c: CardDef) => number, rnd: Rnd): CardDef | undefined {
  const w = pool.map(weight);
  let at = rnd() * w.reduce((a, b) => a + b, 0);
  return pool.find((_, i) => (at -= w[i]) < 0) ?? pool.at(-1);
}

/** Three cards to choose from, whatever they cost: one that suits the deck so far, one that could be anything, and one at a Cost the deck has nothing for yet. */
export function offer(picks: string[], rnd: Rnd = Math.random): string[] {
  const gaps = picks.length ? missing(picks) : [], gap = gaps[Math.floor(rnd() * gaps.length)], out: CardDef[] = [];
  const suits = fits(picks), take = (weight: (c: CardDef) => number, only: (c: CardDef) => boolean = () => true) => {
    const c = weighted(COLLECTION.filter((x) => only(x) && !picks.includes(x.id) && !out.includes(x) && !(x.sketch && out.some((o) => o.sketch))), weight, rnd);
    if (c) out.push(c);
  };
  take((c) => 0.6 + suits(c), gap ? (c) => costOf(c) === gap : undefined);
  take((c) => 0.05 + suits(c) ** 2);
  take(() => 1);
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out.map((c) => c.id);
}

/** How many cards of each Cost a bot would like, from 1 up. */
const CURVE = [2, 3, 3, 2, 1, 1];
/** A deck drafted by a bot, from the same kind of offers you get. */
export function botDraft(rnd: Rnd = Math.random): string[] {
  const picks: string[] = [];
  // Offers can cost anything, so it has to keep an eye on having something to play every hour.
  const wants = (id: string) => { const n = costOf(CARDS[id]); return Math.max(-2, CURVE[n - 1] - picks.filter((x) => costOf(CARDS[x]) === n).length); };
  while (picks.length < ROUNDS) {
    const rated = offer(picks, rnd).map((id) => [id, fit(CARDS[id], picks) + wants(id) + rnd() * 1.4 - (CARDS[id].sketch ? 0.4 : 0)] as const);
    picks.push(rated.reduce((a, b) => (b[1] > a[1] ? b : a))[0]);
  }
  return picks;
}

/**
 * One draft: a house rule, twelve picks, then the matches played with them. It ends with the last candle, or with enough wins for a prize.
 * A draft saved before there were house rules has none, and carries on without.
 */
export interface Draft {
  picks: string[]; offer: string[]; wins: number; losses: number; over: boolean;
  /** The house rules on offer before the first pick, and the one that was chosen. */
  rules?: string[];
  house?: string;
  /** It won a prize that hasn't been chosen yet. */
  due?: boolean;
  /** Matches so far, drawn ones too. */
  played?: number;
  /** The enhancements or augments on offer since the last match, and the ones each card has had. They last as long as the draft. */
  gifts?: string[];
  boosts?: Record<string, string[]>;
}
export const LIVES = 3;
/** What it costs to enter, in florins. */
export const DRAFT_FEE = 10;
/** Florins for each win, paid when the draft closes. */
export const DRAFT_PAY = 3;
/** Wins that end a draft with a prize. */
export const GOAL = 5;
export const newDraft = (rnd: Rnd = Math.random): Draft => ({ picks: [], offer: offer([], rnd), wins: 0, losses: 0, over: false, rules: someRules(rnd), house: '' });
export const drafted = (d: Draft) => d.picks.length === ROUNDS;
/** Is the house rule still to be chosen? */
export const ruling = (d: Draft) => !!d.rules?.length && !d.house;

function someRules(rnd: Rnd): string[] {
  const left = Object.keys(HOUSE), out: string[] = [];
  while (out.length < CHOICES) out.push(left.splice(Math.floor(rnd() * left.length), 1)[0]);
  return out;
}
export function chooseRule(d: Draft, id: string): boolean {
  if (!ruling(d) || !d.rules!.includes(id)) return false;
  d.house = id;
  return true;
}
export function choose(d: Draft, id: string, rnd: Rnd = Math.random): boolean {
  if (ruling(d) || drafted(d) || !d.offer.includes(id)) return false;
  d.picks.push(id);
  d.offer = drafted(d) ? [] : offer(d.picks, rnd);
  return true;
}
/** Has it won enough, or lost too often, to go on? */
export const spent = (d: Draft) => d.wins >= GOAL || d.losses >= LIVES;
/** After these matches, a card gets an augment instead of an enhancement. */
export const AUGMENT_AFTER = [2, 4];
/** Write down how a match went. Returns true when that was the draft's last match. If it wasn't, there's a card to enhance or augment. */
export function record(d: Draft, won: boolean | null, rnd: Rnd = Math.random): boolean {
  if (d.over || !drafted(d)) return false;
  const n = d.played = (d.played ?? d.wins + d.losses) + 1;
  if (won) d.wins++; else if (won === false) d.losses++;
  d.gifts = spent(d) ? [] : AUGMENT_AFTER.includes(n) ? someAugments(d, rnd) : someGifts(d, rnd);
  return spent(d);
}

/** One way to enhance a card between two matches of a draft. */
export interface Enhancement {
  id: string; name: string; text: string;
  /** The painting it's shown with. */
  art: string;
  cost: number; power: number;
  /** Paints over the numbers instead: this is its Cost and Power from now on, whatever they were. */
  sets?: [cost: number, power: number];
  /** Only for cards that cost at least or at most this much right now. */
  least?: number; most?: number;
}
export const ENHANCEMENTS: Record<string, Enhancement> = Object.fromEntries(([
  { id: 'varnish', name: 'Fresh Varnish', text: '+2 Power for any painting.', art: 'allegory-of-painting', cost: 0, power: 2 },
  { id: 'miniature', name: 'Miniature Frame', text: '+3 Power for a painting that costs 1 or 2.', art: 'lacemaker', cost: 0, power: 3, most: 2 },
  { id: 'small-study', name: 'Small Study', text: 'A painting’s Cost becomes 2 and its Power becomes 2.', art: 'second-thoughts', cost: 0, power: 0, sets: [2, 2] },
  { id: 'altarpiece', name: 'Altarpiece', text: 'A painting’s Cost becomes 6 and its Power becomes 12.', art: 'last-judgment', cost: 0, power: 0, sets: [6, 12] },
  { id: 'heavy-frame', name: 'Heavy Gilt Frame', text: '+6 Power for a painting that costs 5 or less, but it costs 1 more.', art: 'connoisseur', cost: 1, power: 6, most: 5 },
  { id: 'light-frame', name: 'Lighter Frame', text: 'A card that costs 2 or more costs 1 less.', art: 'flying-carpet', cost: -1, power: 0, least: 2 },
  { id: 'travel-case', name: 'Travelling Case', text: 'A painting that costs 4 or more costs 2 less, but has −2 Power.', art: 'ferryman', cost: -2, power: -2, least: 4 },
] satisfies Enhancement[]).map((e) => [e.id, e]));
/** How many enhancements one card can take. An augment comes on top of those, and a card can only have one. */
export const PER_CARD = 2;

/** What each card has been given so far, enhancements and augments alike. */
type Given = Record<string, string[]>;
/** The augment a card has, if any. */
export const augmentOf = (given: Given | undefined, id: string): string | undefined => given?.[id]?.find((x) => AUGMENTS[x]);
/** The card as it is in this draft, with its augment. */
export const inDraft = (given: Given | undefined, id: string): CardDef => augmented(CARDS[id], augmentOf(given, id));
const plain = (x: string[] | undefined) => (x ?? []).filter((id) => ENHANCEMENTS[id]);
/** What a card's enhancements add up to: what's added to its Cost and its Power, and the numbers those are added to, if they were painted over. */
export const boostOf = (given: Given | undefined, id: string): { cost: number; power: number; sets?: [cost: number, power: number] } =>
  plain(given?.[id]).reduce<ReturnType<typeof boostOf>>((b, x) => { const e = ENHANCEMENTS[x]; return e.sets ? { cost: 0, power: 0, sets: e.sets } : { ...b, cost: b.cost + e.cost, power: b.power + e.power }; }, { cost: 0, power: 0 });
/** The Cost and Power a card has in this draft. */
export const numbersIn = (given: Given | undefined, id: string): [cost: number, power: number] => { const { cost, power, sets: [c, p] = [CARDS[id].cost, CARDS[id].power] } = boostOf(given, id); return [c + cost, p + power]; };
/** The Power that came of each enhancement, in order. One that leaves the Power as it is isn't in it. */
export const partsIn = (given: Given | undefined, id: string): { by: string; n: number }[] => {
  const all = plain(given?.[id]), after = (n: number) => numbersIn({ [id]: all.slice(0, n) }, id)[1];
  return all.map((by, i) => ({ by, n: after(i + 1) - after(i) })).filter((x) => x.n);
};
/** The same for a whole deck, for the match. */
export const boostsOf = (given: Given | undefined): Boosts => Object.fromEntries(Object.keys(given ?? {}).map((id) => { const extra = augmentOf(given, id); return [id, { ...boostOf(given, id), ...(extra ? { extra } : {}), parts: partsIn(given, id) }]; }));
/** Can this card take this enhancement, or this augment? A Sketch has no Power to change. */
export function takes(given: Given | undefined, id: string, what: string): boolean {
  if (AUGMENTS[what]) return !augmentOf(given, id) && AUGMENTS[what].fits(CARDS[id]);
  const e = ENHANCEMENTS[what], [cost, power] = numbersIn(given, id);
  return plain(given?.[id]).length < PER_CARD && !((e.power || e.sets) && CARDS[id].sketch) && !(e.sets && CARDS[id].handStart) && cost >= (e.least ?? 0) && cost <= (e.most ?? Infinity) && !(e.sets?.[0] === cost && e.sets[1] === power);
}
/** Three to choose from: at least one makes a card cheaper and one makes it stronger, as long as the deck has a card for them. */
function someGifts(d: Pick<Draft, 'picks' | 'boosts'>, rnd: Rnd): string[] {
  const left = Object.values(ENHANCEMENTS).filter((e) => d.picks.some((id) => takes(d.boosts, id, e.id))), out: string[] = [];
  const take = (fits: (e: Enhancement) => boolean) => { const from = left.filter(fits), e = from[Math.floor(rnd() * from.length)]; if (e) out.push(left.splice(left.indexOf(e), 1)[0].id); };
  take((e) => e.cost < 0 || e.id === 'small-study'); take((e) => e.power > 0 || e.id === 'altarpiece');
  while (out.length < CHOICES && left.length) take(() => true);
  return out;
}
/** Three different augments, all of them good for at least one card in the deck. */
function someAugments(d: Pick<Draft, 'picks' | 'boosts'>, rnd: Rnd): string[] {
  const left = Object.keys(AUGMENTS).filter((x) => d.picks.some((id) => takes(d.boosts, id, x))), out: string[] = [];
  while (out.length < CHOICES && left.length) out.push(left.splice(Math.floor(rnd() * left.length), 1)[0]);
  return out;
}
/** Is there a card to enhance or augment before the next match? */
export const enhancing = (d: Draft) => !d.over && drafted(d) && !!d.gifts?.length;
/** And is it an augment this time? */
export const augmenting = (d: Draft) => enhancing(d) && !!AUGMENTS[d.gifts![0]];
export function enhance(d: Draft, what: string, id: string): boolean {
  if (!enhancing(d) || !d.gifts!.includes(what) || !d.picks.includes(id) || !takes(d.boosts, id, what)) return false;
  ((d.boosts ??= {})[id] ??= []).push(what);
  d.gifts = [];
  return true;
}
/** How many enhancements and how many augments a deck has had. */
export const enhanced = (given: Given | undefined): [number, number] => {
  const all = Object.values(given ?? {}).flat(), n = plain(all).length;
  return [n, all.length - n];
};
/** Whether a bot would want this for that card. New numbers can make a card worse, and only you can tell when that's still worth it. */
function suited(given: Given, id: string, what: string): boolean {
  const sets = ENHANCEMENTS[what]?.sets, [cost, power] = numbersIn(given, id);
  return !sets || (sets[0] < cost ? cost >= 4 && !CARDS[id].plain && power <= 8 : cost >= 4 && power <= 9);
}
/** A bot's deck has been through as many matches as yours, so it has had as many of each. */
export function botGifts(picks: string[], [n, augments]: [number, number], rnd: Rnd = Math.random): Given {
  const boosts: Given = {};
  for (let i = 0; i < n + augments; i++) {
    const all = (i < n ? someGifts : someAugments)({ picks, boosts }, rnd).map((what) => ({ what, fits: picks.filter((id) => takes(boosts, id, what) && suited(boosts, id, what)) })).filter((x) => x.fits.length);
    if (!all.length) continue;
    const { what, fits } = all[Math.floor(rnd() * all.length)];
    (boosts[fits[Math.floor(rnd() * fits.length)]] ??= []).push(what);
  }
  return boosts;
}
/** A saved draft that still makes sense, or nothing: cards may have been renamed or dropped since. */
export function restore(d: Draft | null | undefined, rnd: Rnd = Math.random): Draft | null {
  const real = (id: string) => CARDS[id] && !CARDS[id].token;
  if (!d || !Array.isArray(d.picks) || !Array.isArray(d.offer) || !d.picks.every(real) || d.picks.length > ROUNDS) return null;
  // Drafts used to begin the moment you looked in. One without a single pick was never entered.
  if (!d.picks.length && !d.rules) return null;
  if (!drafted(d) && (d.offer.length !== CHOICES || !d.offer.every(real))) d.offer = offer(d.picks, rnd);
  if (d.house && !HOUSE[d.house]) d.house = '';
  if (d.rules && !d.rules.every((id) => HOUSE[id])) d.rules = d.picks.length ? [] : someRules(rnd);
  // Gold Leaf was swapped for other enhancements. A card that had it keeps some of the shine.
  for (const x of Object.values(d.boosts ?? {})) if (Array.isArray(x)) x.forEach((id, i) => { if (id === 'gold-leaf') x[i] = 'varnish'; });
  const known = (x: unknown): x is string[] => Array.isArray(x) && x.every((id) => ENHANCEMENTS[id] || AUGMENTS[id]);
  if (d.boosts && !Object.entries(d.boosts).every(([id, x]) => d.picks.includes(id) && known(x))) d.boosts = {};
  if (d.gifts && !known(d.gifts)) d.gifts = someGifts(d, rnd);
  // A rule can't change halfway through.
  if (d.picks.length && ruling(d)) d.rules = [];
  return d;
}
