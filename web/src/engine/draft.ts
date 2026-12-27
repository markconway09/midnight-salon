import { type CardDef, COLLECTION, CARDS } from './cards';
import { MAX_TAGS } from './decks';
import { HOUSE } from './house';
import type { Archetype } from './types';

/** What each of the twelve picks costs, so every draft ends up with something to play each hour. */
export const ROUNDS = [3, 2, 1, 4, 3, 2, 5, 1, 2, 4, 3, 6];
/** The last pick takes in everything that costs this much or more. */
export const TOP = Math.max(...ROUNDS);
export const CHOICES = 3;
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
export function fit(def: CardDef, picks: string[]): number {
  const n = Object.fromEntries(leanings(picks));
  return def.tags.reduce((sum, t) => sum + (n[t] ?? 0), 0) / Math.sqrt(def.tags.length);
}

function weighted(pool: CardDef[], weight: (c: CardDef) => number, rnd: Rnd): CardDef | undefined {
  const w = pool.map(weight);
  let at = rnd() * w.reduce((a, b) => a + b, 0);
  return pool.find((_, i) => (at -= w[i]) < 0) ?? pool.at(-1);
}

/** Three cards to choose from: one that suits the deck so far, one that might, and one that could be anything. */
export function offer(picks: string[], rnd: Rnd = Math.random): string[] {
  const cost = ROUNDS[picks.length], out: CardDef[] = [];
  const weights: ((c: CardDef) => number)[] = [(c) => 0.05 + fit(c, picks) ** 2, (c) => 0.6 + fit(c, picks), () => 1];
  for (const weight of weights) {
    const pool = COLLECTION.filter((c) => (cost === TOP ? c.cost >= cost : c.cost === cost) && !picks.includes(c.id) && !out.includes(c) && !(c.sketch && out.some((x) => x.sketch)));
    const c = weighted(pool, weight, rnd);
    if (c) out.push(c);
  }
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out.map((c) => c.id);
}

/** A deck drafted by a bot, from the same kind of offers you get. */
export function botDraft(rnd: Rnd = Math.random): string[] {
  const picks: string[] = [];
  while (picks.length < ROUNDS.length) {
    const rated = offer(picks, rnd).map((id) => [id, fit(CARDS[id], picks) + rnd() * 1.4 - (CARDS[id].sketch ? 0.4 : 0)] as const);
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
}
export const LIVES = 3;
/** What it costs to enter, in florins. */
export const DRAFT_FEE = 10;
/** Florins for each win, paid when the draft closes. */
export const DRAFT_PAY = 3;
/** Wins that end a draft with a prize. */
export const GOAL = 5;
export const newDraft = (rnd: Rnd = Math.random): Draft => ({ picks: [], offer: offer([], rnd), wins: 0, losses: 0, over: false, rules: someRules(rnd), house: '' });
export const drafted = (d: Draft) => d.picks.length === ROUNDS.length;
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
/** Write down how a match went. Returns true when that was the draft's last match. */
export function record(d: Draft, won: boolean | null): boolean {
  if (d.over || !drafted(d)) return false;
  if (won) d.wins++; else if (won === false) d.losses++;
  return spent(d);
}
/** A saved draft that still makes sense, or nothing: cards may have been renamed or dropped since. */
export function restore(d: Draft | null | undefined, rnd: Rnd = Math.random): Draft | null {
  const real = (id: string) => CARDS[id] && !CARDS[id].token;
  if (!d || !Array.isArray(d.picks) || !Array.isArray(d.offer) || !d.picks.every(real) || d.picks.length > ROUNDS.length) return null;
  // Drafts used to begin the moment you looked in. One without a single pick was never entered.
  if (!d.picks.length && !d.rules) return null;
  if (!drafted(d) && (d.offer.length !== CHOICES || !d.offer.every(real))) d.offer = offer(d.picks, rnd);
  if (d.house && !HOUSE[d.house]) d.house = '';
  if (d.rules && !d.rules.every((id) => HOUSE[id])) d.rules = d.picks.length ? [] : someRules(rnd);
  // A rule can't change halfway through.
  if (d.picks.length && ruling(d)) d.rules = [];
  return d;
}
