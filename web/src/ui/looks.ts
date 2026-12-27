import { CARDS } from '../engine/cards';
import type { Card } from '../engine/types';

/**
 * Mastery and looks. A card gains a point of mastery whenever you win a match with it in your deck, and a museum gives more. Each level opens more ways to show it:
 * borders, effects that float over the picture, filters and varnish. None of it changes the rules.
 */
export type Part = 'border' | 'effect' | 'filter' | 'finish';
export type Look = Partial<Record<Part, string>>;
export const LEVELS = [{ at: 0, name: 'Newcomer' }, { at: 1, name: 'Apprentice' }, { at: 3, name: 'Journeyman' }, { at: 6, name: 'Painter' }, { at: 10, name: 'Master' }, { at: 15, name: 'Old Master' }] as const;

/** Something a card can wear once it has reached a level. With a `price`, that only puts it up for sale, and each card pays for its own. */
export interface Choice { id: string; name: string; level: number; price?: number }
const of = (level: number, ...xs: [string, string][]): Choice[] => xs.map(([id, name]) => ({ id, name, level }));
/** What a border that moves costs, in florins. */
export const MOVING_COST = 20;
/** Everything a card can wear. The pictures are in public/ui/rim, public/ui/motes and public/ui/live, cut by tools/looks.mjs. The borders that move are drawn by live.ts. */
export const CHOICES: Record<Part, Choice[]> = {
  border: [
    ...of(1, ['silver', 'Silver'], ['ebony', 'Ebony'], ['rose', 'Rose gold'], ['verdigris', 'Verdigris'], ['lapis', 'Lapis'], ['gilt', 'Gilt']),
    ...of(2, ['kennet', 'Kennet cotton'], ['green-silk', 'Green silk'], ['crimson-silk', 'Crimson silk'], ['snakeshead', 'Snakeshead cotton'], ['velvet', 'Velvet']),
    ...of(3, ['oak', 'Oak'], ['brass', 'Brass'], ['leather', 'Tooled leather'], ['lacquer', 'Lacquer']),
    ...of(4, ['carved-silver', 'Carved silver'], ['carved-ebony', 'Carved ebony'], ['carved-gilt', 'Carved gilt']),
    ...of(5, ['shining', 'Shining gold']),
    ...of(5, ['ripple', 'Rippling silk'], ['serpent', 'Serpent'], ['dragon', 'Gold dragon'], ['cosmos', 'Cosmos'], ['fire', 'Fire']).map((c) => ({ ...c, price: MOVING_COST })),
  ],
  effect: [
    ...of(2, ['snow', 'Snow'], ['petals', 'Rose petals'], ['leaves', 'Falling leaves']),
    ...of(3, ['snowflakes', 'Snowflakes'], ['bubbles', 'Soap bubbles'], ['crows', 'Crows'], ['embers', 'Embers']),
    ...of(4, ['moths', 'Moths'], ['stars', 'Starry night'], ['rocket', 'Falling rocket'], ['florins', 'Shower of gold']),
  ],
  filter: [...of(2, ['sepia', 'Sepia']), ...of(3, ['bw', 'Black and white']), ...of(4, ['moonlit', 'Moonlit'])],
  finish: of(5, ['varnish', 'Varnish']),
};
export const PARTS: [Part, string, string][] = [['border', 'Border', 'Plain edge'], ['effect', 'Effect', 'Nothing'], ['filter', 'Filter', 'Full colour'], ['finish', 'Finish#surface', 'Bare paint']];
/** Points of mastery for each card. The name is from when only wins gave them. */
export type Wins = Record<string, number>;
export const levelOf = (wins = 0) => LEVELS.reduce((best, l, i) => (wins >= l.at ? i : best), 0);
export const isOpen = (c: Choice, wins = 0) => levelOf(wins) >= c.level;
/** The looks each card has paid for. */
export type Bought = Record<string, string[]>;
/** Whether a card can wear something for good, now that its level is high enough: it's free, or it has been paid for. */
export const isPaid = (c: Choice, id: string, bought: Bought) => !c.price || !!bought[id]?.includes(c.id);
/** Buy a look for one card. Returns what it cost, or nothing if it isn't for sale, isn't open yet, is already yours or costs too much. */
export function buyLook(c: Choice, id: string, wins: Wins, bought: Bought, purse: number): number {
  if (!c.price || !isOpen(c, wins[id]) || isPaid(c, id, bought) || c.price > purse) return 0;
  (bought[id] ??= []).push(c.id);
  return c.price;
}
/** Before moving borders had a price, whoever had 15 points could wear one. The ones in use back then stay with their cards. */
export function keepWorn(looks: Record<string, Look>, wins: Wins): Bought {
  const out: Bought = {};
  for (const [id, look] of Object.entries(looks)) { const c = CHOICES.border.find((x) => x.id === look.border); if (c?.price && isOpen(c, wins[id])) out[id] = [c.id]; }
  return out;
}

/** What a level opens, in words. */
export const opens = (level: number) => PARTS.flatMap(([p]) => CHOICES[p].filter((c) => c.level === level).map((c) => c.name));

export interface Promotion { id: string; level: number }
/** A match is over. A win gives every card in your deck a point, and one more if it's on show in your museum. That second point comes without a win too. Paintings you didn't play with get one when they leave your museum. `times` multiplies it all. Returns the cards that reached a new level. */
export function practise(wins: Wins, won: boolean, deck: string[], shown: string[] = [], farewell: string[] = [], times = 1): Promotion[] {
  const out: Promotion[] = [];
  for (const id of new Set([...deck, ...farewell])) {
    const points = times * (deck.includes(id) ? Number(won) + Number(shown.includes(id)) : 1);
    if (!points || !CARDS[id] || CARDS[id].token) continue;
    const was = levelOf(wins[id]), now = levelOf(wins[id] = (wins[id] ?? 0) + points);
    if (now > was) out.push({ id, level: now });
  }
  return out;
}

/** What made a card, and whose look it wears because of that. */
export type Origin = Pick<Card, 'maker' | 'wears'>;
/** A card you made in a match wears the look of the card that made it, if you've given that one a look. Any other card wears its own. */
export const worn = (looks: Record<string, Look>, id: string, from?: Origin): Look => looks[from?.wears.split(' ').find((x) => looks[x]) ?? id] ?? {};

/** Saved looks and wins, without cards or choices that no longer exist, and without anything that hasn't been paid for. */
export function tidy(looks: Record<string, Look>, wins: Wins, bought: Bought = {}): void {
  for (const id of Object.keys(bought)) { bought[id] = bought[id].filter((x) => CHOICES.border.some((c) => c.id === x)); if (!CARDS[id] || !bought[id].length) delete bought[id]; }
  for (const id of Object.keys(wins)) if (!CARDS[id] || !(wins[id] > 0)) delete wins[id];
  for (const [id, look] of Object.entries(looks)) {
    for (const p of Object.keys(look) as Part[]) { const c = CHOICES[p]?.find((x) => x.id === look[p]); if (!c || !isPaid(c, id, bought)) delete look[p]; }
    if (!CARDS[id] || !Object.keys(look).length) delete looks[id];
  }
}
