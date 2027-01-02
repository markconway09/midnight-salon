import { tr } from '../lang';
import { type DeckList, STARTER_DECKS } from '../engine/decks';
import { suits } from '../engine/draft';

/** Somebody to play against: what they're called during a match, their whole name, and the painting that is their portrait. */
export interface Rival { deck: DeckList; short: string; name: string; face: string }

/** Every ready-made deck belongs to a painter who has something in it, and that picture hangs in their place at the table. */
const WHO: Record<string, [short: string, name: string, face: string]> = {
  embers: ['Doré', 'Gustave Doré', 'pale-horse'],
  vanitas: ['Claesz', 'Pieter Claesz', 'memento-mori'],
  wayfarers: ['Raeburn', 'Henry Raeburn', 'reverend-on-ice'],
  fixtures: ['Landseer', 'Edwin Landseer', 'monarch-of-the-glen'],
  crowd: ['Bruegel', 'Pieter Bruegel the Elder', 'carnival-crowd'],
  encore: ['Degas', 'Edgar Degas', 'prima-ballerina'],
  patrons: ['Matsys', 'Quentin Matsys', 'moneylender'],
  forgers: ['Decamps', 'Alexandre-Gabriel Decamps', 'ape-forger'],
  blight: ['Redon', 'Odilon Redon', 'smiling-spider'],
  grand: ['Wright', 'Joseph Wright of Derby', 'orrery-master'],
  solitude: ['Zurbarán', 'Francisco de Zurbarán', 'hooded-friar'],
  nocturne: ['Steinlen', 'Théophile Steinlen', 'black-cat'],
  echo: ['Munch', 'Edvard Munch', 'the-scream'],
  gamblers: ['La Tour', 'Georges de La Tour', 'cardsharp'],
  meddlers: ['Gérôme', 'Jean-Léon Gérôme', 'thumbs-down'],
  commissions: ['Vermeer', 'Johannes Vermeer', 'painter-at-work'],
  wardens: ['Asselijn', 'Jan Asselijn', 'threatened-swan'],
  'still-lifes': ['Caravaggio', 'Michelangelo Merisi da Caravaggio', 'young-bacchus'],
  'wild-hunt': ['Arbo', 'Peter Nicolai Arbo', 'night-rider'],
  candlelight: ['Van Schendel', 'Petrus van Schendel', 'night-market'],
  sketchbook: ['Daumier', 'Honoré Daumier', 'print-collector'],
  pentimento: ['Merian', 'Maria Sibylla Merian', 'caterpillar'],
  bonfire: ['Arcimboldo', 'Giuseppe Arcimboldo', 'bonfire-king'],
  dust: ['Rossetti', 'Dante Gabriel Rossetti', 'pomegranate-queen'],
  icarus: ['Courbet', 'Gustave Courbet', 'desperate-man'],
  tide: ['Hokusai', 'Katsushika Hokusai', 'great-wave'],
  sleepwalkers: ['Fragonard', 'Jean-Honoré Fragonard', 'girl-on-the-swing'],
  'standing-room': ['Murillo', 'Bartolomé Esteban Murillo', 'street-urchin'],
  'second-sitting': ['Toulouse-Lautrec', 'Henri de Toulouse-Lautrec', 'curtain-call'],
  'four-walls': ['Lippi', 'Lorenzo Lippi', 'masked-lady'],
  'say-it-again': ['De Morgan', 'Evelyn De Morgan', 'philtre-maker'],
  heirlooms: ['Alma-Tadema', 'Lawrence Alma-Tadema', 'golden-procession'],
  'odd-jobs': ['Vasnetsov', 'Viktor Vasnetsov', 'knight-errant'],
  workshop: ['Leyster', 'Judith Leyster', 'copyist'],
  'under-varnish': ['Yoshitoshi', 'Tsukioka Yoshitoshi', 'fox-wife'],
  'hard-frost': ['Bilibin', 'Ivan Bilibin', 'night-witch'],
  'night-security': ['Rembrandt', 'Rembrandt van Rijn', 'night-watch'],
  'big-canvas': ['Ruysch', 'Rachel Ruysch', 'great-bouquet'],
  'midnight-oil': ['Kersting', 'Georg Friedrich Kersting', 'night-vigil'],
  'own-room': ['Stuck', 'Franz von Stuck', 'morning-star'],
  'not-a-word': ['Lévy-Dhurmer', 'Lucien Lévy-Dhurmer', 'silence'],
  'vivid-dreams': ['Vrubel', 'Mikhail Vrubel', 'seated-demon'],
  'double-or-nothing': ['Cézanne', 'Paul Cézanne', 'card-players'],
  fingerprints: ['Rousseau', 'Henri Rousseau', 'sleeper'],
  'midnight-ride': ['Quidor', 'John Quidor', 'headless-horseman'],
  'loose-leaves': ['Van der Weyden', 'Rogier van der Weyden', 'saint-luke'],
  rubble: ['Brett', 'John Brett', 'stonebreaker'],
  ozymandias: ['Roberts', 'David Roberts', 'king-of-kings'],
  deathless: ['Posada', 'José Guadalupe Posada', 'calavera'],
  'all-in-threes': ['Collier', 'John Collier', 'priestess-of-fumes'],
  'grand-tour': ['Panini', 'Giovanni Paolo Panini', 'grand-gallery'],
  lightning: ['West', 'Benjamin West', 'lightning-catcher'],
  'gate-crashers': ['Greenaway', 'Kate Greenaway', 'pied-piper'],
  customs: ['Holbein', 'Hans Holbein the Younger', 'merchant'],
  'scene-change': ['Sandys', 'Frederick Sandys', 'morgan-le-fay'],
  'once-and-future': ['Burne-Jones', 'Edward Burne-Jones', 'sleeping-king'],
  caprichos: ['Goya', 'Francisco de Goya', 'boy-in-red'],
  'at-court': ['Velázquez', 'Diego Velázquez', 'las-meninas'],
  'black-paintings': ['Blake', 'William Blake', 'flea-wraith'],
  chariots: ['Millais', 'John Everett Millais', 'river-bride'],
  nest: ['Monet', 'Claude Monet', 'magpie'],
  duels: ['Gentileschi', 'Artemisia Gentileschi', 'judith'],
  'rough-justice': ['Bellows', 'George Bellows', 'prizefighter'],
  procession: ['Hiroshige', 'Utagawa Hiroshige', 'foxfires'],
  'marching-band': ['Van Gogh', 'Vincent van Gogh', 'postman'],
  'perfect-ten': ['De’ Barbari', 'Jacopo de’ Barbari', 'pacioli'],
  'by-numbers': ['Leonardo', 'Leonardo da Vinci', 'mona-lisa'],
  veiled: ['Raphael', 'Raphael', 'velata'],
  slings: ['Mantegna', 'Andrea Mantegna', 'sebastian'],
  'unquiet-graves': ['Schwabe', 'Carlos Schwabe', 'gravedigger'],
  'bury-them-deep': ['Valdés Leal', 'Juan de Valdés Leal', 'ictu-oculi'],
  'back-from-the-ashes': ['Vernet', 'Horace Vernet', 'emperor-returns'],
  'red-chalk': ['Waterhouse', 'John William Waterhouse', 'lamia'],
  // The tapestries were woven after his designs, as far as anyone can tell.
  'lady-and-unicorn': ['Jean d’Ypres', 'Jean d’Ypres', 'desire'],
  dragons: ['Martorell', 'Bernat Martorell', 'georges-dragon'],
  hoard: ['Rackham', 'Arthur Rackham', 'fafner'],
  'nowhere-to-run': ['Veronese', 'Paolo Veronese', 'arachne'],
  'longest-night': ['Maratta', 'Carlo Maratta', 'joshua'],
  'buried-at-dawn': ['Bouguereau', 'William-Adolphe Bouguereau', 'dante-and-virgil'],
};

/** Whoever plays a ready-made deck, or nothing for a deck of your own. */
export function rivalOf(deck: DeckList): Rival | null {
  const who = STARTER_DECKS.includes(deck) ? WHO[deck.id] : undefined;
  return who ? { deck, short: tr(who[0]), name: tr(who[1]), face: who[2] } : null;
}

let last = '';
function anyOf(decks: DeckList[]): Rival {
  const free = decks.filter((d) => d.id !== last), from = free.length ? free : STARTER_DECKS.filter((d) => d.id !== last), d = from[Math.floor(Math.random() * from.length)];
  last = d.id;
  return rivalOf(d)!;
}
/** Tonight's opponent: anybody but whoever plays the deck you've brought, and never the same one twice in a row. */
export const meetRival = (mine: string): Rival => anyOf(STARTER_DECKS.filter((d) => d.id !== mine));
/** Who would draft a deck like this: somebody whose own is of the same kind. */
export const meetDrafter = (cards: string[]): Rival => { const [kind] = suits(cards); return anyOf(STARTER_DECKS.filter((d) => !kind || d.tags.includes(kind))); };
