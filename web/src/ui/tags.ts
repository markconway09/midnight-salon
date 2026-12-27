import { tr } from '../lang';
import { ARCHETYPES } from '../engine/decks';
import type { CardDef } from '../engine/cards';
import type { Archetype } from '../engine/types';

/** What an archetype does, in a word or two, for whoever would rather not guess what Wayfarers are. */
const PLAIN = (): Record<Archetype, string> => ({
  Embers: tr('Destroy'), Vanitas: tr('Discard'), Wayfarers: tr('Move'), Fixtures: tr('On Display'), Crowd: tr('Swarm'), Encore: tr('Return'), Patrons: tr('Boost hand'),
  Forgers: tr('Copy and steal'), Blight: tr('Weaken'), 'Grand Works': tr('Big cards'), Solitude: tr('Few cards'), Nocturne: tr('Hour’s end'), Echo: tr('Unveil'), Gamblers: tr('Stakes'),
  Wardens: tr('Control'), Meddlers: tr('Touch'), Commissions: tr('Commissions'), 'Still Lifes': tr('No abilities'), 'Wild Hunt': tr('Gather'), Candlelight: tr('Extra candles'), Sketchbook: tr('Sketches'),
  Pentimento: tr('Repaint'), Procession: tr('Spend all candles'), 'Golden Ratio': tr('Exact numbers'), Caprichos: tr('Distort'), Duels: tr('Duels'), Revenants: tr('Exhume'), Sanguine: tr('Drink'),
});
const FANCY = (): Record<Archetype, string> => ({
  Embers: tr('Embers'), Vanitas: tr('Vanitas'), Wayfarers: tr('Wayfarers'), Fixtures: tr('Fixtures'), Crowd: tr('Crowd'), Encore: tr('Encore'), Patrons: tr('Patrons'),
  Forgers: tr('Forgers'), Blight: tr('Blight'), 'Grand Works': tr('Grand Works'), Solitude: tr('Solitude'), Nocturne: tr('Nocturne'), Echo: tr('Echo'), Gamblers: tr('Gamblers'),
  Wardens: tr('Wardens'), Meddlers: tr('Meddlers'), Commissions: tr('Commissions'), 'Still Lifes': tr('Still Lifes'), 'Wild Hunt': tr('Wild Hunt'), Candlelight: tr('Candlelight'), Sketchbook: tr('Sketchbook'),
  Pentimento: tr('Pentimento'), Procession: tr('Procession'), 'Golden Ratio': tr('Golden Ratio'), Caprichos: tr('Caprichos'), Duels: tr('Duels'), Revenants: tr('Revenants'), Sanguine: tr('Sanguine'),
});
let fancied = false;
/** Which of the two the player wants to read. The options know. */
export const setFancy = (on: boolean): void => { fancied = on; };
/** An archetype by the name you've chosen to see. The rules and saved decks only know the English one. */
export const tagName = (tag: Archetype, fancy = fancied): string => (fancy ? FANCY : PLAIN)()[tag];
export const tagNames = (tags: Archetype[]): string => tags.map((x) => tagName(x)).join(', ');
/** What kind of card it is, in words: its archetypes, and whether there's an animal in the painting. */
export const labels = (def: CardDef): string => [tagNames(def.tags), def.animal ? tr('Animal') : ''].filter(Boolean).join(', ');
/** Everything somebody might type to find an archetype: both of its names. */
export const tagWords = (tags: Archetype[]): string => tags.map((x) => `${tagName(x, true)} ${tagName(x, false)}`).join(' ');
export const TAGS = Object.keys(ARCHETYPES) as Archetype[];
