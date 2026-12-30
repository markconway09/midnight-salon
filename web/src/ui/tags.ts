import { tr } from '../lang';
import { ARCHETYPES } from '../engine/decks';
import type { CardDef } from '../engine/cards';
import type { Archetype } from '../engine/types';

/** What each archetype does, in a word or two. The rules and saved decks know them by the names on the left, which nobody gets to see. */
const NAMES = (): Record<Archetype, string> => ({
  Embers: tr('Destroy'), Vanitas: tr('Discard'), Wayfarers: tr('Move'), Fixtures: tr('On Display'), Crowd: tr('Swarm'), Encore: tr('Return'), Patrons: tr('Boost hand'),
  Forgers: tr('Copy and steal'), Blight: tr('Weaken'), 'Grand Works': tr('Big cards'), Solitude: tr('Few cards'), Nocturne: tr('Hour’s end'), Echo: tr('Unveil'), Gamblers: tr('Stakes'),
  Wardens: tr('Control'), Meddlers: tr('Touch'), Commissions: tr('Commissions'), 'Still Lifes': tr('No abilities'), 'Wild Hunt': tr('Gather'), Candlelight: tr('Extra candles'), Sketchbook: tr('Sketches'),
  Pentimento: tr('Repaint'), Procession: tr('Spend all candles'), 'Golden Ratio': tr('Exact numbers'), Caprichos: tr('Distort'), Duels: tr('Duels'), Revenants: tr('Exhume'), Sanguine: tr('Drink'),
});
export const tagName = (tag: Archetype): string => NAMES()[tag];
export const tagNames = (tags: Archetype[]): string => tags.map((x) => tagName(x)).join(', ');
/** What kind of card it is, in words: its archetypes, and whether there's an animal or a dragon in the painting. */
export const labels = (def: CardDef): string => [tagNames(def.tags), def.animal ? tr('Animal') : '', def.dragon ? tr('Dragon') : ''].filter(Boolean).join(', ');
export const TAGS = Object.keys(ARCHETYPES) as Archetype[];
