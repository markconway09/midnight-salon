import type { CardDef } from '../engine/cards';

/** Ways to lay out a list of cards, in the deck builder and the compendium. */
export type Order = 'cheap' | 'dear' | 'weak' | 'strong' | 'name';
export const ORDERS: [Order, string][] = [['cheap', 'Lowest Cost first'], ['dear', 'Highest Cost first'], ['weak', 'Lowest Power first'], ['strong', 'Highest Power first'], ['name', 'By name']];

type Compare = (a: CardDef, b: CardDef) => number;
/** A Sketch has no Power, which counts as 0 here. */
const power = (c: CardDef) => (c.sketch ? 0 : c.power);
const name: Compare = (a, b) => a.name.localeCompare(b.name);
/** The usual order, which also decides between cards that are level in another one. */
const cheap: Compare = (a, b) => a.cost - b.cost || power(a) - power(b) || name(a, b);
const BY: Record<Order, Compare> = {
  cheap, dear: (a, b) => b.cost - a.cost || power(b) - power(a) || name(a, b),
  weak: (a, b) => power(a) - power(b) || cheap(a, b), strong: (a, b) => power(b) - power(a) || cheap(a, b), name,
};
export const inOrder = (cards: CardDef[], order: Order = 'cheap'): CardDef[] => cards.slice().sort(BY[order]);
