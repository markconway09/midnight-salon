import { CARDS } from '../engine/cards';
import type { Card } from '../engine/types';

/**
 * Mastery and looks. A card gains a point of mastery whenever you win a match with it in your deck, and each level opens borders and effects that float over the picture.
 * Filters and finishes come from your museum instead: every restoration of a painting opens one of them for its card, for good. A unique painting from the auction
 * opens a name plate that moves in every colour, and three of them that share an archetype with a Sketch open the same for its whole page. None of it changes the rules.
 */
export type Part = 'border' | 'effect' | 'filter' | 'finish' | 'plate';
export type Look = Partial<Record<Part, string>>;
export const LEVELS = [{ at: 0, name: 'Newcomer' }, { at: 1, name: 'Apprentice' }, { at: 3, name: 'Journeyman' }, { at: 6, name: 'Painter' }, { at: 10, name: 'Master' }, { at: 15, name: 'Old Master' }] as const;

/** Something a card can wear once it has reached a level, after its painting's restoration number `mend`, or once you've bought its `unique` painting. With a `price`, that only puts it up for sale, and each card pays for its own. */
export interface Choice { id: string; name: string; level: number; mend?: number; unique?: boolean; price?: number }
const of = (level: number, ...xs: [string, string][]): Choice[] => xs.map(([id, name]) => ({ id, name, level }));
const mended = (mend: number, id: string, name: string): Choice => ({ id, name, level: 0, mend });
/** How many unique paintings open the unique look of a Sketch, whose whole page moves. */
export const TRIO = 3;
/** The archetypes that count for a Sketch: its own, without the one every Sketch has, or a few unique paintings would open them all. That one only counts if it's all there is. */
export const kinds = (id: string) => { const all = CARDS[id].tags, own = all.filter((t) => t !== 'Sketchbook'); return own.length ? own : all; };
/** The unique paintings you've bought that share one of those archetypes. Any mix will do. */
export const kin = (id: string, plates: string[]) => plates.filter((x) => CARDS[x]?.tags.some((t) => kinds(id).includes(t)));
/** Whether a card can wear its unique look: a painting once you've bought the unique one, and a Sketch, which is never sold, once enough others count for it. */
export const isUnique = (id: string, plates: string[]) => (CARDS[id]?.sketch ? kin(id, plates).length >= TRIO : plates.includes(id));
/** Every Sketch that can be in a deck. */
export const SKETCHES = Object.values(CARDS).filter((c) => c.sketch && !c.token).map((c) => c.id);
/** What a border for an Old Master costs in florins: one that moves, and one that doesn't. Effects are always free. */
export const MOVING_COST = 20, STILL_COST = 10;
const priced = (price: number, ...xs: [string, string][]): Choice[] => of(5, ...xs).map((c) => ({ ...c, price }));
/** Everything a card can wear. The pictures are in public/ui/rim, public/ui/motes and public/ui/live, cut by tools/looks.mjs. The borders that move are drawn by live.ts, the ones that reach behind the card by deep.ts, and the effects by float.ts. */
export const CHOICES: Record<Part, Choice[]> = {
  border: [
    ...of(1, ['silver', 'Silver'], ['ebony', 'Ebony'], ['rose', 'Rose gold'], ['verdigris', 'Verdigris'], ['lapis', 'Lapis'], ['gilt', 'Gilt']),
    ...of(2, ['kennet', 'Kennet cotton'], ['green-silk', 'Green silk'], ['crimson-silk', 'Crimson silk'], ['snakeshead', 'Snakeshead cotton'], ['velvet', 'Velvet'], ['slim-gilt', 'Slim gold'], ['slim-silver', 'Slim silver'], ['slim-ebony', 'Slim ebony']),
    ...of(3, ['oak', 'Oak'], ['brass', 'Brass'], ['leather', 'Tooled leather'], ['lacquer', 'Lacquer']),
    ...of(4, ['carved-silver', 'Carved silver'], ['carved-ebony', 'Carved ebony'], ['carved-gilt', 'Carved gilt']),
    ...of(5, ['shining', 'Shining gold']),
    ...priced(STILL_COST, ['bones', 'Bones'], ['fuji', 'Mount Fuji']),
    ...priced(MOVING_COST, ['ripple', 'Rippling silk'], ['serpent', 'Serpent'], ['dragon', 'Gold dragon'], ['aurora', 'Cosmic rainbow'], ['fire', 'Fire']),
    ...priced(MOVING_COST, ['starry', 'Starry sky'], ['rain-cloud', 'Rain cloud'], ['wings', 'Halo and wings'], ['garland', 'Leaves'], ['great-wave', 'Great wave'], ['foxfires', 'Foxfires']),
  ],
  effect: [
    ...of(2, ['rain', 'Rain'], ['petals', 'Rose petals'], ['leaves', 'Leaves in the wind']),
    ...of(3, ['snowflakes', 'Snowflakes'], ['bubbles', 'Soap bubbles'], ['crows', 'Crows'], ['embers', 'Embers']),
    ...of(4, ['moths', 'Moths'], ['stars', 'Starry night'], ['rocket', 'Falling rocket'], ['florins', 'Shower of gold']),
    ...of(5, ['feathers', 'Falling feathers']),
  ],
  filter: [mended(1, 'sepia', 'Sepia'), mended(2, 'bw', 'Black and white'), mended(4, 'moonlit', 'Moonlit'), mended(5, 'ultraviolet', 'Ultraviolet'), mended(6, 'xray', 'X-ray')],
  finish: [mended(3, 'cracks', 'Fine cracks'), mended(7, 'varnish', 'Varnish'), mended(8, 'gold', 'Gold leaf')],
  plate: [{ id: 'unique', name: 'Unique', level: 0, unique: true }],
};
/** What each restoration of a painting opens for its card, from the first to the last. */
export const MENDS: { part: Part; choice: Choice }[] = (['filter', 'finish'] as Part[]).flatMap((part) => CHOICES[part].map((choice) => ({ part, choice }))).sort((a, b) => a.choice.mend! - b.choice.mend!);
/** What a card can wear. Sketches are never sold at the auction, so there's nothing to restore: mastery opens their filters and finishes, two at each level from the second. */
export const wardrobe = (part: Part, id: string): Choice[] => (CARDS[id]?.sketch ? CHOICES[part].map((c) => (c.mend ? { ...c, mend: undefined, level: 1 + Math.ceil(c.mend / 2) } : c)) : CHOICES[part]);
/** The filters and finishes each card's painting has been restored to. */
export type Opened = Record<string, string[]>;
/** The first `times` restorations are done, and whatever they open is open for this card. */
export function openLooks(opened: Opened, id: string, times: number): void { opened[id] = [...new Set([...(opened[id] ?? []), ...MENDS.slice(0, times).map((x) => x.choice.id)])]; }
/** Mastery used to open these, at the levels in this list. Whatever a card had then, it keeps. */
export function keepOpened(wins: Wins): Opened {
  const out: Opened = {};
  for (const [id, n] of Object.entries(wins)) { const had = ['sepia', 'bw', 'moonlit', 'varnish'].slice(0, Math.max(0, levelOf(n) - 1)); if (had.length) out[id] = had; }
  return out;
}
export const PARTS: [Part, string, string][] = [['border', 'Border', 'Plain edge'], ['effect', 'Effect', 'Nothing'], ['filter', 'Filter', 'Full colour'], ['finish', 'Finish#surface', 'Bare paint'], ['plate', 'Name plate', 'Brass']];
/** Points of mastery for each card. */
export type Wins = Record<string, number>;
export const levelOf = (wins = 0) => LEVELS.reduce((best, l, i) => (wins >= l.at ? i : best), 0);
export const isOpen = (c: Choice, wins = 0, opened: string[] = []) => (c.mend || c.unique ? opened.includes(c.id) : levelOf(wins) >= c.level);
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

/** The borders with round corners that don't move. */
export const isSlim = (id?: string) => !!id?.startsWith('slim-');

/** What a level opens, in words. */
export const opens = (level: number) => PARTS.flatMap(([p]) => CHOICES[p].filter((c) => !c.mend && c.level === level).map((c) => c.name));

export interface Promotion { id: string; level: number }
/** A match is over. A win gives every card in your deck a point, or `times` as many. Returns the cards that reached a new level. */
export function practise(wins: Wins, won: boolean, deck: string[], times = 1): Promotion[] {
  const out: Promotion[] = [];
  if (won) for (const id of new Set(deck)) {
    if (!CARDS[id] || CARDS[id].token) continue;
    const was = levelOf(wins[id]), now = levelOf(wins[id] = (wins[id] ?? 0) + times);
    if (now > was) out.push({ id, level: now });
  }
  return out;
}

/** What made a card, and whose look it wears because of that. */
export type Origin = Pick<Card, 'maker' | 'wears' | 'fused'>;
/** A card you made in a match wears the look of the card that made it, if you've given that one a look. Any other card wears its own. */
export const worn = (looks: Record<string, Look>, id: string, from?: Origin): Look => looks[from?.wears.split(' ').find((x) => looks[x]) ?? id] ?? {};

/** Saved looks and wins, without cards or choices that no longer exist, and without anything that hasn't been paid for or a unique look that isn't open. */
export function tidy(looks: Record<string, Look>, wins: Wins, bought: Bought = {}, opened: Opened = {}, plates: string[] = []): void {
  for (const id of Object.keys(opened)) { opened[id] = [...new Set(opened[id])].filter((x) => MENDS.some((m) => m.choice.id === x)); if (!CARDS[id] || !opened[id].length) delete opened[id]; }
  for (const id of Object.keys(bought)) { bought[id] = bought[id].filter((x) => CHOICES.border.some((c) => c.price && c.id === x)); if (!CARDS[id] || !bought[id].length) delete bought[id]; }
  for (const id of Object.keys(wins)) if (!CARDS[id] || !(wins[id] > 0)) delete wins[id];
  for (const [id, look] of Object.entries(looks)) {
    // Snow and snowflakes were too much alike, so it rains now.
    if (look.effect === 'snow') look.effect = 'rain';
    for (const p of Object.keys(look) as Part[]) { const c = CHOICES[p]?.find((x) => x.id === look[p]); if (!c || !isPaid(c, id, bought) || (c.unique && !isUnique(id, plates))) delete look[p]; }
    if (!CARDS[id] || !Object.keys(look).length) delete looks[id];
  }
}
