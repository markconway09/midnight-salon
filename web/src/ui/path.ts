import { tr } from '../lang';
import { type DeckList, STARTER_DECKS } from '../engine/decks';
import type { Archetype } from '../engine/types';

/**
 * How a new player gets to know the game. It starts with one ready-made deck. A win with it opens every other deck of its archetype and one of the next,
 * until all of them are open. Only then can you build your own.
 */
export interface Onboarding {
  /** The tutorial match hasn't been played or skipped yet. */
  tutorial: boolean;
  /** How many archetypes you've won with, which is also the place of the next one in PATH. */
  step: number;
  /** The next one by its name, because the path can grow in the middle after this was saved. */
  next?: Archetype;
  /** The archetypes that have been explained to you. */
  met: Archetype[];
}
export const newOnboarding = (): Onboarding => ({ tutorial: true, step: 0, next: PATH[0][0], met: [] });

/** Every archetype with the deck that introduces it, from those that only need cards to be played to those that need sums. */
export const PATH: [Archetype, deck: string][] = [
  ['Crowd', 'crowd'], ['Fixtures', 'fixtures'], ['Nocturne', 'nocturne'], ['Echo', 'echo'], ['Solitude', 'solitude'], ['Grand Works', 'grand'], ['Candlelight', 'midnight-oil'],
  ['Patrons', 'patrons'], ['Embers', 'embers'], ['Vanitas', 'vanitas'], ['Revenants', 'unquiet-graves'], ['Sanguine', 'red-chalk'], ['Wayfarers', 'wayfarers'], ['Encore', 'encore'], ['Duels', 'duels'], ['Wardens', 'wardens'], ['Blight', 'blight'],
  ['Forgers', 'forgers'], ['Wild Hunt', 'wild-hunt'], ['Meddlers', 'meddlers'], ['Commissions', 'commissions'], ['Sketchbook', 'sketchbook'], ['Still Lifes', 'still-lifes'],
  ['Procession', 'procession'], ['Pentimento', 'pentimento'], ['Gamblers', 'gamblers'], ['Golden Ratio', 'perfect-ten'], ['Caprichos', 'caprichos'],
];
const deckOf = (id: string): DeckList => STARTER_DECKS.find((d) => d.id === id)!;

/** The deck to win with next. */
export const leadOf = (o: Onboarding): DeckList => deckOf(PATH[o.step][1]);
/** Whether a ready-made deck can be played yet. One with two archetypes opens with the first of them. */
export function isOpen(o: Onboarding | null, d: DeckList): boolean {
  return !o || PATH.slice(0, o.step + 1).some(([, id]) => id === d.id) || PATH.slice(0, o.step).some(([tag]) => d.tags.includes(tag));
}
/** The deck whose win opens this one. */
export function keyTo(d: DeckList): { deck: DeckList; tag: Archetype } {
  const lead = PATH.findIndex(([, id]) => id === d.id), tag = PATH.findIndex(([t]) => d.tags.includes(t));
  // A lead deck comes with the win before it, unless one of its archetypes is open sooner.
  const at = lead > 0 ? Math.min(lead - 1, tag) : tag;
  return { deck: deckOf(PATH[at][1]), tag: PATH[at][0] };
}

/** What a win has opened. `next` is empty after the last one. */
export interface Opened { tag: Archetype; decks: DeckList[]; next: { deck: DeckList; tag: Archetype } | null }
/** You've won a match with this deck. Moves on along the path, if it was the one to win with. */
export function winWith(o: Onboarding, id: string): Opened | null {
  if (leadOf(o).id !== id) return null;
  const tag = PATH[o.step][0], shut = STARTER_DECKS.filter((d) => !isOpen(o, d));
  o.next = PATH[++o.step]?.[0];
  const next = o.step < PATH.length ? { deck: leadOf(o), tag: PATH[o.step][0] } : null;
  return { tag, decks: shut.filter((d) => (!next || isOpen(o, d)) && d !== next?.deck), next };
}
/** The archetypes of a deck that still have to be explained. From now on they have been. */
export function meet(o: Onboarding, d: DeckList): Archetype[] {
  const fresh = d.tags.filter((t) => !o.met.includes(t));
  o.met.push(...fresh);
  return fresh;
}

/** Read a saved one. Whatever isn't right starts over, apart from the tutorial. */
export function readOnboarding(x: unknown): Onboarding | null {
  if (!x || typeof x !== 'object') return null;
  const { tutorial, step, next, met } = x as Partial<Onboarding>, tags = PATH.map(([t]) => t);
  if (step === undefined || !Number.isInteger(step) || step < 0) return { ...newOnboarding(), tutorial: !!tutorial };
  // Before the names were saved, the path didn't have these two yet. Whoever is past their place gets them open.
  const known = tags.filter((t) => t !== 'Revenants' && t !== 'Sanguine'), name = next ?? known[step];
  if (!name) return null;
  const at = tags.indexOf(name);
  return at < 0 ? { ...newOnboarding(), tutorial: !!tutorial } : { tutorial: !!tutorial, step: at, next: name, met: Array.isArray(met) ? tags.filter((t) => met.includes(t)) : [] };
}

/** How each archetype works, for somebody who has never played it. */
export const LESSONS = (): Record<Archetype, string> => ({
  Crowd: tr('Cheap cards are weak alone, so play a lot of them and lift them all at once. Each side has space for four cards in a room, and some of these bring company for free. Fill the spaces early, then add a card that gives the others more Power.'),
  Fixtures: tr('**On Display** abilities work for as long as the card hangs in its room. Each one you add helps the rest, so play them early. Watch out for rooms and cards that switch On Display off.'),
  Nocturne: tr('**Hour’s end** abilities happen at the end of every hour. A card you play in hour 2 does its work five times, and one from hour 6 only once, so play them as early as you can.'),
  Echo: tr('**Unveil** abilities happen once, when a card is revealed. This deck makes them happen again. Your cards are revealed in the order you played them, so think about which one has to come first.'),
  Solitude: tr('These cards want a room to themselves. One of them can win a room alone, so spread out and leave the other spaces empty. A second card often costs you more Power than it brings.'),
  'Grand Works': tr('The biggest cards cost 5 or more, and you don’t have that many candles until hour 5. The cheap cards here find the big ones, make them cost less or hang them for free. Get ready first, then play one giant after another.'),
  Candlelight: tr('You get as many candles as the number of the hour. These cards bring more, so you can play big cards before the other side can. A few of them want candles you haven’t spent, and save them or turn them into Power.'),
  Patrons: tr('Power that a card gets in your hand stays with it when you play it. Use the first hours to make your hand bigger. The other side can’t see what’s coming until you play it.'),
  Embers: tr('Destroy your own cards. Some come back, some rise somewhere else, and others grow whenever a card is lost. Put those in a room, then play the card that destroys them, and keep whatever should live out of that room.'),
  Vanitas: tr('Some of these cards discard others from your hand, and some are worth more discarded than played. Read what gets discarded first: the cheapest card, the most expensive one or any at random. Finish with a card that counts everything you’ve lost.'),
  Revenants: tr('To **Bury** is to put the top card of your deck into your lost pile. To **Exhume** is to bring a lost card back to the table, where its Unveil happens again. Lose cards on purpose, in any way you like, and leave spaces open for them. The same card can be exhumed as often as you lose it.'),
  Sanguine: tr('To **Drink** is to take Power from the strongest enemy card in the room and keep it. Without an enemy card there’s nothing to drink, so play these where the other side already is. Some of them drink every hour, and others grow with all the Power you’ve taken.'),
  Wayfarers: tr('These cards can change rooms after you’ve played them. Drag one to another room while you plan, and it goes there when the hour is played out. Many of them grow with every move. Try to have a move left in the last hour.'),
  Encore: tr('Some cards take others back to your hand, often for a lower Cost. When you play a card again its Unveil happens again, and a few grow each time they come home. Keep candles for playing them twice.'),
  Duels: tr('In a **Duel** two cards compare Power, and the higher one wins. A card faces the one in the same place on the other side, or the nearest one. Check who’s opposite before you play, and make your fighters strong first.'),
  Wardens: tr('This deck stops the other side from doing what they want. It closes rooms, silences abilities and turns cards to stone. Get ahead in two rooms, then use it to keep them.'),
  Blight: tr('You don’t make your own cards bigger, you make theirs smaller. Some of these take Power away, even below 0. Others fill the other side’s rooms, hand and deck with junk, and junk takes up space too.'),
  Forgers: tr('Win with cards that aren’t yours. This deck copies cards, swaps them and takes them from the table. Copies and stolen cards didn’t start in your deck, and a few of your own cards make exactly those stronger.'),
  'Wild Hunt': tr('**Gather** makes one card grow, the Wild Hunt, wherever it is. If you don’t have it yet, it joins your hand. After you Gather it can also change rooms in the next hour. Gather as often as you can, and put it where you need it.'),
  Meddlers: tr('A **Touch** ability waits for you. From the hour after you’ve played the card, select it and press Touch. It works once per match, so pick the hour in which it does the most.'),
  Commissions: tr('A **Commission** is a goal with a reward. It only counts what happens while the card is on the table, so play it early and then do what it asks. The card shows how far you are.'),
  Sketchbook: tr('**Sketches** are cards you use once. They cost little, have no Power and take no space in a room. Other cards here make new ones, or grow with every Sketch you use.'),
  'Still Lifes': tr('Cards with no abilities have more Power for their Cost, and there’s nothing about them to switch off. A few other cards make all of them stronger. Protect those few, because the rest depends on them.'),
  Procession: tr('These cards reward every hour in which you spend all your candles. Plan for cards whose Costs add up to exactly what you have. Cheap cards fill the gaps, so don’t use them all up early.'),
  Pentimento: tr('**Repaint** turns a card into a random one that costs 1 more, and its new Unveil happens at once. Power it gained stays. Start with cheap cards and paint them over until they’re expensive ones.'),
  Gamblers: tr('Press the coins to raise the stakes: as soon as the hour ends, the match is worth double. Some of these cards get stronger once that has happened, and others are a gamble by themselves. If it goes badly, leave through the door, and you only lose the stake as it stands.'),
  'Golden Ratio': tr('These cards ask for an exact number, such as 10 Power in a room or three cards in it. Hold a card over a room before you play it, and it tells you how close you are.'),
  Caprichos: tr('**Distort** swaps a card’s Cost and Power. A card that costs 7 and has 1 Power becomes one that costs 1 and has 7. Look for cards where the two are far apart, and Distort them before you play them.'),
});
/** Four cards of each that show what it's about. */
export const SHOWN: Record<Archetype, string[]> = {
  Crowd: ['goose-girl', 'lacemaker', 'carnival-crowd', 'golden-helmet'], Fixtures: ['hooded-friar', 'the-librarian', 'two-ambassadors', 'rokurokubi'], Nocturne: ['court-fool', 'mother-bear', 'night-witch', 'father-time'],
  Echo: ['laughing-cavalier', 'priestess-of-fumes', 'crystal-gazer', 'cantina-dancer'], Solitude: ['narcissus', 'drowning-dog', 'madame-in-black', 'sun-king'], 'Grand Works': ['gilder', 'orrery-master', 'neptune', 'typhoeus'],
  Candlelight: ['lamp-keeper', 'night-vigil', 'mammon', 'sun-chariot'], Patrons: ['pearl', 'moneylender', 'allegory-of-painting', 'narcissus'], Embers: ['koschei', 'smoking-skull', 'phoenix', 'hungry-lion'],
  Vanitas: ['emperor-moth', 'blind-caller', 'pomegranate-queen', 'memento-mori'], Revenants: ['nada', 'dead-man', 'pope-formosus', 'last-judgment'], Sanguine: ['lamia', 'vampire', 'lady-lilith', 'voivode'], Wayfarers: ['reverend-on-ice', 'centaur-forge', 'cloud-dragon', 'general-at-the-pass'], Encore: ['understudy', 'lute-player', 'ballet-master', 'prima-ballerina'],
  Duels: ['second', 'both-members', 'judith', 'horatii'], Wardens: ['watching-eye', 'magic-circle', 'kaguya', 'gate-angel'], Blight: ['smiling-spider', 'owl-crone', 'pestilence', 'thunder-god'], Forgers: ['ape-forger', 'conjurer', 'connoisseur', 'the-beguiler'],
  'Wild Hunt': ['hunt-hounds', 'night-rider', 'wolf-rider', 'erlking'], Meddlers: ['lantern-girls', 'spanish-singer', 'sleeper', 'music-master'], Commissions: ['sailing-party', 'barge-haulers', 'rocs-egg', 'sleeping-king'],
  Sketchbook: ['lone-shell', 'rune-wanderer', 'draughtsman', 'print-collector'], 'Still Lifes': ['old-shoes', 'fruit-boy', 'liberty', 'great-bouquet'], Procession: ['mercury', 'blind-leading', 'derby', 'postman'],
  Pentimento: ['caterpillar', 'proteus', 'ovid', 'white-bull'], Gamblers: ['cardsharp', 'card-players', 'insolent-letter', 'nemesis'], 'Golden Ratio': ['balance', 'three-graces', 'newton', 'pacioli'], Caprichos: ['figs-and-bread', 'blind-guitarist', 'picasso', 'las-meninas'],
};
