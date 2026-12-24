import { TOKENS } from '../engine/cards';
import { ARCHETYPES } from '../engine/decks';
import { ROOM_LIST } from '../engine/rooms';
import { artUrl, describe, face, showCard, showRoom, tipFor } from './card';
import { h, rules } from './dom';
import { filters } from './filters';
import { topbar } from './menu';

const HOW: [string, string][] = [
  ['Winning', 'A match lasts six hours. When it ends, whoever has more Power in at least two of the three rooms wins. If rooms are level, the higher total Power wins.'],
  ['Each hour', 'You get candles equal to the hour, so one in hour 1 and six in hour 6, and you draw a card. Spend candles to hang cards face down in any open or dark room. Each side has four spaces per room. Unspent candles go out.'],
  ['Revealing', 'Both players end the hour together. Cards you moved by hand arrive first, then cards are turned over. Whoever is ahead reveals all their cards first.'],
  ['End of the hour', 'Once every card is revealed, room effects happen, then cards with Hour’s end, then finished Commissions pay out.'],
  ['**Unveil**', 'Happens once, when the card is turned face up. It also happens when another card’s effect puts the card on the table, unless something in that room stops it. That doesn’t count as playing the card.'],
  ['**Touch**', 'From the hour after you play the card, select it on the table and press Touch. It works once per match, costs nothing, and happens in the order you chose it.'],
  ['**Commission**', 'A goal that counts up while the card is on the table. The number on the card shows how far it’s got. Once it’s finished, you get the reward at the end of that hour, as long as the card is still there.'],
  ['**On Display**', 'Works for as long as the card is on the table.'],
  ['**Hour’s start**', 'Happens at the start of every hour while the card is on the table, just after you draw.'],
  ['**Hour’s end**', 'Happens at the end of every hour while the card is on the table.'],
  ['**Sketches**', 'Loose sheets instead of framed paintings. You play one in a room like any other card, but it has no Power and takes no space there. It does what it says once, when it’s revealed, and is then banished. Some cards bring Sketches of their own, which you’ll find in their info. A Sketch isn’t an Unveil, so nothing that stops or repeats Unveil touches it.'],
  ['**Banished**', 'Gone for good. Banished cards go into the portfolio next to your deck, and nothing brings them back.'],
  ['Becoming another card', 'A card that turns into another one, like the egg that hatches into the Roc, keeps every point of Power it had gained or lost. It’s added to the new card’s Power.'],
  ['**Repaint**', 'The card is painted over and becomes a random painting that costs 1 more. On the table, its new Unveil happens right away, even if that repaints it again. It keeps any Power it had gained or lost.'],
  ['Cost on the table', 'Abilities that ask what a card costs, like the Ogre’s or David’s, go by the Cost printed on it, even if you played it for less. A Distorted card counts at its new Cost.'],
  ['**Distort**', 'The card’s Cost and Power trade places, along with anything that had raised or lowered them. A card that costs 5 and has 1 Power costs 1 and has 5. Distort it again and it’s back to how it was. Bonuses from other cards aren’t counted, and Sketches can’t be Distorted.'],
  ['Finishing what it started', 'An ability that has started always finishes, even if its own card is destroyed, discarded or banished halfway through. It carries on from the pile, and still works on the room the card was in. A promise to the next card you play holds too, whatever happens to the card that made it.'],
  ['**Gather**', 'The Wild Hunt joins your hand with that much Power. If you already have it, every copy you own gains that much instead, wherever it is. It can move to another room every hour.'],
  ['**No abilities**', 'Some cards are just good, honest paintings. Still Lifes, and a few rooms, make them stronger.'],
  ['**Stone** and silence', 'Some cards take another card’s abilities away. It keeps its Power, goes grey and has no abilities for as long as it stays on the table. Silence does this to the next card you play, good or bad, and that card says so while you’re holding it.'],
  ['Dreams', 'After Night and Sleep, the cards in your hand act like other cards. A dreaming card keeps its own name, Cost and Power, and only its abilities change. Its text shows what it can do now, wherever you look at it.'],
  ['Tarot', 'The Card Reader turns over a new tarot card every hour while you’re holding her. Her Unveil keeps the one you see when you play her, and it comes true for the next card you play, even if that’s in a later hour and she’s gone by then. Right-click her to see all eight.'],
  ['When a room says no', 'Pick up a card and every room tells you what it would stop: the ability is crossed out, and if an enemy card is behind it, that card lights up. You can still play there. A room that won’t take the card at all puts up a rope and says why.'],
  ['Moving', 'Some cards can be moved by hand while you plan. Drag them, or select them and pick a room. It costs nothing.'],
  ['Your deck', 'Click the deck next to your hand to see all twelve cards, with the ones you can still draw lit up. The other tabs show cards that were discarded, destroyed or banished. Your opponent’s are next to their name.'],
  ['Card info', 'Right-click any card you can see, or hold your finger on it, to read it up close. During a match it also shows where each point of Power comes from. The hour waits while you read, and it works after the match too, when you look at the rooms.'],
  ['Match log', 'The open book at the top of a match lists what happened, hour by hour. Every bonus names the card or room it came from.'],
  ['Decks', 'Decks stand in the bookcase under their archetypes, usually two to a shelf. Give your own deck one or two archetypes in the editor and it stands with the others of its kind. Your books have a blue ribbon, and are always on the top shelf too.'],
  ['Draft', 'Pick a card from three, twelve times over, and play the deck you end up with against bots that drafted theirs. You have three candles, and each loss puts one out. When the last goes out, the draft closes and every win pays 3 florins.'],
  ['Stakes', 'A match starts at 1 florin and doubles at dawn. Press the coins to raise, once each per match. That doubles the stake again from the next hour, up to 8. If it’s going badly, retreat and lose only the current stake.'],
  ['Florins', 'You earn them by winning stakes, playing matches to dawn, and doing what your patrons ask. Spend them on paintings at the auction. Each one hangs in your museum and gives that card its own frame. Every card can be played from the start, so buying never makes you stronger.'],
];

export function compendiumScreen(): HTMLElement {
  const body = h('div.tab-body');
  const cards = () => {
    const grid = h('div.grid');
    const tile = (def: (typeof TOKENS)[number]) => {
      const b = h('button.card', { 'aria-label': describe(def), onclick: () => showCard(def) }, face(def, undefined, true));
      tipFor(b, () => ({ def }));
      return b;
    };
    return [filters((list) => grid.replaceChildren(...list.map(tile))), grid, h('h2', null, 'Made during a match'), h('div.grid', null, ...TOKENS.map(tile))];
  };
  const rooms = () => [h('div.rooms', null, ...ROOM_LIST.map((r) => h('button.room-tile', { onclick: () => showRoom(r) },
    h('img', { src: artUrl('room.' + r.id), alt: '', loading: 'lazy' }), h('b', null, r.name), h('span', null, r.text.replaceAll('**', '')))))];
  const how = () => [h('div.leaflet', null, h('dl.how', null, ...HOW.flatMap(([t, d]) => [h('dt', null, rules(t)), h('dd', null, d)])),
    h('h2', null, 'Strategies'), h('dl.how', null, ...Object.entries(ARCHETYPES).flatMap(([t, d]) => [h('dt', null, t), h('dd', null, d)])))];
  const tabs: [string, () => HTMLElement[]][] = [['Cards', cards], ['Rooms', rooms], ['How to play', how]];
  const buttons = tabs.map(([name, make]) => h('button.brass', { role: 'tab', 'aria-selected': 'false', onclick: (e: Event) => open(e.currentTarget as HTMLElement, make) }, name));
  const open = (b: HTMLElement, make: () => HTMLElement[]) => {
    buttons.forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    body.replaceChildren(...make());
  };
  open(buttons[0], cards);
  return h('main.compendium', null, topbar('Compendium', h('div.plates', { role: 'tablist' }, ...buttons)), body);
}
