import { tr } from '../lang';
import { TOKENS } from '../engine/cards';
import { ARCHETYPES } from '../engine/decks';
import { ROOM_LIST } from '../engine/rooms';
import { artUrl, describe, face, showCard, showRoom, tipFor } from './card';
import { fill, h } from './dom';
import { filters } from './filters';
import { mentions, rules } from './keywords';
import { RARE } from './idle';
import { TRIO } from './looks';
import { signs } from './menu';
import { tagName, TAGS } from './tags';

const HOW = (): [string, string][] => [
  [tr('Winning'), tr('A match lasts six hours. When it ends, whoever has more Power in at least two of the three rooms wins. If rooms are level, the higher total Power wins. My Only Desire can win her room whatever the Power there, and a unicorn on the score shows it. If both sides do that in one room, it goes by Power after all.')],
  [tr('Each hour'), tr('You get candles equal to the hour, so one in hour 1 and six in hour 6, which is usually the last, and you draw a card. Spend candles to hang cards face down in any open or dark room. Each side has four spaces per room. Unspent candles go out.')],
  [tr('Revealing#title'), tr('Both players end the hour together. Cards you moved by hand arrive first, and everything that was played is laid face down in its room. Only then are the cards turned over. Whoever is winning reveals all their cards first: that’s more rooms, or more Power in total if the rooms are level. If that’s level too, it’s up to chance. The lantern shows whose turn it is to go first. Abilities that count the cards in a room count the ones that are still face down as well.')],
  [tr('End of the hour'), tr('Once every card is revealed, room effects happen, then cards with Hour’s end, then finished Commissions pay out.')],
  [tr('Rooms that wait for an hour'), tr('Some rooms only do something at the end of one hour of the night, which their text names. When that hour starts, the room glows and makes itself heard, so you still have your turn to prepare. Afterwards it’s used up, and its sign says so.')],
  [tr('**Unveil**'), tr('Happens once, when the card is turned face up. It also happens when another card’s effect puts the card on the table, unless something in that room stops it. That doesn’t count as playing the card. When a card copies itself, the copy doesn’t use its Unveil. When it copies another card of the same name, the copies do, up to three in a chain.')],
  [tr('**Touch**'), tr('From the hour after you play the card, select it on the table and press Touch. It works once per match, costs nothing, and happens in the order you chose it.')],
  [tr('**Commission**'), tr('A goal that counts up while the card is on the table. The number on the card shows how far it’s got. Once it’s finished, you get the reward at the end of that hour, as long as the card is still there.')],
  [tr('**On Display**'), tr('Works for as long as the card is on the table.')],
  [tr('**Hour’s start**'), tr('Happens at the start of every hour while the card is on the table, just after you draw.')],
  [tr('**Hour’s end**'), tr('Happens at the end of every hour while the card is on the table.')],
  [tr('**Sketches**'), tr('Loose sheets instead of framed paintings. You play one in a room like any other card, but it has no Power and takes no space there. It does what it says once, when it’s revealed, and is then banished. Some cards bring Sketches of their own, which you’ll find in their info. A Sketch isn’t an Unveil, so nothing that stops or repeats Unveil touches it.')],
  [tr('**Banished**'), tr('Gone for good. Banished cards go into the portfolio next to your deck, and nothing brings them back.')],
  [tr('**Bury**'), tr('The top card of your deck goes face up onto your lost pile. That counts as discarding it, so it’s among your discarded cards, and everything that waits for a discard hears of it.')],
  [tr('**Exhume**'), tr('A card from your lost pile comes back to the table and uses its Unveil again. It keeps any Power it had gained or lost. It needs a free space, and a Sketch can’t come back like this. It doesn’t count as playing the card. If the card is lost again, it can be exhumed again.')],
  [tr('**Drink**'), tr('The card takes that much Power from the strongest enemy card in its room and keeps it. Without an enemy card there, nothing happens. Some cards say who they drink from instead, which can even be your own cards. If the other card can’t lose Power, there’s nothing to gain either.')],
  [tr('Working from the lost pile'), tr('A few cards do something while they’re lost, at the end of every hour or at the end of the match. It doesn’t matter whether they were discarded, buried or destroyed. If there are several, they go in the order in which they were lost.')],
  [tr('Lasting Power and Power on loan'), tr('Power from an Unveil, a Touch, a Sketch or an Hour’s end is painted on with a brush stroke, and the card keeps it. Power from an On Display ability or a room’s rule is on loan. It arrives as light from whatever lends it, warm if it gives and cold if it takes, and goes when that goes, or stops counting. The screen adds up everything on loan and shows it once, after each card has finished what it does.')],
  [tr('Becoming another card'), tr('A card that turns into another one, like the egg that hatches into the Roc, keeps every point of Power it had gained or lost. It’s added to the new card’s Power.')],
  [tr('**Repaint**'), tr('The card is painted over and becomes a random painting that costs 1 more. On the table, its new Unveil happens right away, even if that repaints it again. It keeps any Power it had gained or lost.')],
  [tr('Cost on the table'), tr('Abilities that ask what a card costs, like the Ogre’s or David’s, go by the Cost printed on it, even if you played it for less. A Distorted card counts at its new Cost.')],
  [tr('**Distort**'), tr('The card’s Cost and Power trade places, along with anything that had raised or lowered them. A card that costs 5 and has 1 Power costs 1 and has 5. Distort it again and it’s back to how it was. Bonuses from other cards aren’t counted, and Sketches can’t be Distorted.')],
  [tr('Finishing what it started'), tr('An ability that has started always finishes, even if its own card is destroyed, discarded or banished halfway through. It carries on from the pile, and still works on the room the card was in. A promise to the next card you play holds too, whatever happens to the card that made it. If it’s Power, the next card has it before its Unveil.')],
  [tr('**Gather**'), tr('The Wild Hunt joins your hand with that much Power. If you already have it, every copy you own gains that much instead, wherever it is, and you can move it to another room in the next hour. An hour after you didn’t Gather, it stays where it is.')],
  [tr('Animals'), tr('Some of the paintings of animals have the Animal tag, such as the Hungry Lion and the Goose. The First Garden brings a random one to each side when it opens. The tag is next to the card’s archetypes in its info, and you can search for it.')],
  [tr('Dragons'), tr('Paintings of dragons have the Dragon tag, like the Hydra and the Red Dragon. The Dragon Gods and the Princess look for it, and the Dragon’s Den brings a random one to each side at the end of hour 5. The tag is next to the card’s archetypes in its info, and you can search for it.')],
  [tr('**No abilities**'), tr('Some cards are just good, honest paintings. Some cards, and a few rooms, make them stronger.')],
  [tr('**Stone** and silence'), tr('Some cards take another card’s abilities away. It keeps its Power, goes grey and has no abilities for as long as it stays on the table. Silence does this to the next card you play, good or bad, and that card says so while you’re holding it.')],
  [tr('**Duels**'), tr('Two cards compare Power, and the higher one wins. A tie has no winner, unless a card says you win ties. A card duels the enemy card in the same place in the row. If nobody is there, the nearest enemy card in the room steps in. Cards that are still face down don’t fight. While you hold a card that duels, every room shows who it would face.')],
  [tr('Spending every candle'), tr('Some cards count the hours in which you have no candles left once you end the hour. It doesn’t matter what you spent them on, and an hour that gave you none counts too.')],
  [tr('Staying **face down**'), tr('A few cards keep others face down until the last hour is done. Until then, the hidden card has no Power, does nothing and can’t be hit, but it takes up its space and counts as a card in its room. You can still see your own. After everything else in the last hour has been turned over, the hidden cards follow in the order they were played, and what they do still counts.')],
  [tr('Dreams'), tr('After Night and Sleep, the cards in your hand act like other cards. A dreaming card keeps its own name, Cost and Power, and only its abilities change. Its text shows what it can do now, wherever you look at it. The Changeling dreams on the table: whatever it becomes, it has the Changeling’s ability instead of its own.')],
  [tr('Tarot'), tr('The Card Reader turns over a new tarot card every hour while you’re holding her. Her Unveil keeps the one you see when you play her, and it comes true for the next card you play, even if that’s in a later hour and she’s gone by then. Power comes before that card’s Unveil, everything else after it. Right-click her to see all eight.')],
  [tr('Wishes'), tr('When you play the Genie, he asks what you wish for. Your opponent finds out when he’s revealed. If he turns up by himself, or the hour runs out before you’ve chosen, it’s up to chance. A card that repeats his Unveil grants the last wish again. Right-click him to read all three.')],
  [tr('When a room says no'), tr('Pick up a card and every room tells you what it would stop: the ability is crossed out, and if an enemy card is behind it, that card lights up. You can still play there. A room that won’t take the card at all puts up a rope and says why.')],
  [tr('Moving'), tr('Cards you can move by hand this hour float a little off the wall while you plan. Drag them, or select them and pick a room. It costs nothing.')],
  [tr('Weakest, strongest and so on'), tr('Sometimes several cards tie for weakest, strongest, cheapest or most expensive. An ability that says “card” then picks one of them at random. One that says “card(s)” picks them all, and if they’re meant to go somewhere, as many go as there’s space for.')],
  [tr('Your deck'), tr('Click the deck next to your hand to see all twelve cards, with the ones you can still draw lit up. The other tabs show cards that were discarded, destroyed or banished. Your opponent’s are next to their name.')],
  [tr('Ability words'), tr('Rest the pointer on a word like Unveil or Distort, or tap it, and a small label explains it.')],
  [tr('Card info'), tr('Right-click any card you can see, or hold your finger on it, to read it up close. During a match it also shows where each point of Power comes from. The hour waits while you read, and it works after the match too, when you look at the rooms.')],
  [tr('Match log'), tr('The open book at the top of a match lists what happened, hour by hour. Every bonus names the card or room it came from. The log lies over the table until you close it, and fades while you carry a card.')],
  [tr('Decks'), tr('Every archetype has its own place in the bookcase. Open it to see its decks. Give your own deck one or two archetypes in the editor and it stands with the others of its kind. Your books have a blue ribbon, and are always together in the first place too. New players start with one open deck: every win opens more, and building your own comes last.')],
  [tr('Online'), tr('One of you gets a code and the other types it in. After a match you’re both back in the lobby, where each of you can take another deck or change one. The next match starts when you’ve both said you’re ready. You can look around the other menus meanwhile: the way back hangs at the bottom of the screen.')],
  [tr('Draft'), tr('Entering costs 10 florins. First you choose a house rule, which both players follow in every match of the draft. Then you pick a card from three, twelve times over, and play the deck you end up with against bots that drafted theirs. After every match you can enhance one of your cards: it gets more Power or a lower Cost until the draft closes. After the second and the fourth match it’s an augment instead, an extra ability on top of its own. You have three candles, and each loss puts one out. Win five matches before the last one goes out and you win a prize: something for your table, a wall to play in front of, a card back or a mouse pointer. Which one is chance, but never one you already have. The paintbrush is the rarest: hold the left mouse button and it paints. Every win pays 3 florins when the draft closes.')],
  [tr('Stakes'), tr('A match starts at 1 florin and doubles at dawn. Press the coins to raise, once each per match. That doubles the stake again from the next hour, up to 8. If it’s going badly, retreat and lose only the current stake.')],
  [tr('Florins'), tr('You earn them by winning stakes, playing matches to dawn and doing what your patrons ask. Spend them on paintings at the auction, on a draft, or on borders that move. You never have to buy a card to play it, so spending doesn’t make you stronger.')],
  [tr('Your museum'), tr('After every match, the paintings your opponent played are sold at the auction, with the Power they ended with. You can buy one. Whatever hangs on your wall draws visitors every hour, also while the game is closed: 10 for any painting, 2 more for each point of Power, and 5 more if it won its room. A painting also has an ability for each of its archetypes, and you choose which one it uses. Its Power doesn’t change what the ability does.')],
  [tr('Unique paintings'), tr('One in every {n} paintings at the auction is unique, and its name plate moves in every colour. It stays there until you buy it, and then that card keeps the name plate for good, in matches too. You can switch it off and on in the Studio. It changes nothing else. You can buy a unique one even if you already have that painting with more Power. Sketches are never sold, but {trio} unique paintings that share an archetype with a Sketch, in any mix, open its unique look (the {sketches} archetype doesn’t count): the colours move over its whole page.', { n: RARE, trio: TRIO, sketches: tagName('Sketchbook') })],
  [tr('Soldi'), tr('Every visitor leaves a soldo in the collection box, which you empty yourself. It holds 8 hours of visitors, and nobody else comes in once it’s full. Soldi pay for more places on your wall and for restorations. A restoration doubles a painting’s crowd and opens a new look for that card for good. There are eight, always in the same order. For 30 minutes after you win a match, twice as many people come.')],
  [tr('Rivals'), tr('There are 79, one for each ready-made deck. The paintings on your wall decide who comes to your door, also while the game is closed. They come for the archetypes they play and for their own paintings. Everybody you beat when they come to your door is ticked off in your guest book, and the first time makes your whole wall draw 2% more for good.')],
  [tr('Cities'), tr('Once enough people have visited and you’ve beaten enough rivals, you can move your museum to the next of six cities. Crowds double each time, and every city has more places, more restorations and a rule of its own. You start there with one place and one painting of your choice. The rest of your wall stays behind for good, and so do your soldi.')],
  [tr('Mastery'), tr('Each match you win gives every card in your deck 1 mastery point. At 1, 3, 6, 10 and 15 points, a card opens new borders and floating effects, up to a shining gold border and falling gold. Filters and finishes open when you restore its painting in your museum. Sketches are never sold, so mastery opens theirs. Choose them in the Studio, or press Customise in a card’s info. You can try on the ones that aren’t open yet. Borders that move also cost 20 florins for each card, once they’re open.')],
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
    const made = h('div.grid');
    fill(made, TOKENS, tile, 0);
    return [...filters((list) => fill(grid, list, tile)), grid, h('h2', null, tr('Made during a match')), made];
  };
  const rooms = () => [h('div.rooms', null, ...ROOM_LIST.map((r) => h('button.room-tile', { onclick: () => showRoom(r) },
    h('img', { src: artUrl('room.' + r.id), alt: '', loading: 'lazy', decoding: 'async' }), h('b', null, r.name), h('span', null, mentions(r.text)))))];
  const how = () => [h('div.leaflet', null, h('dl.how', null, ...HOW().flatMap(([t, d]) => [h('dt', null, rules(t)), h('dd', null, d)])),
    h('h2', null, tr('Strategies')), h('dl.how', null, ...TAGS.flatMap((x) => [h('dt', null, tagName(x)), h('dd', null, ARCHETYPES[x])])))];
  const tabs: [string, () => HTMLElement[]][] = [[tr('Cards'), cards], [tr('Rooms'), rooms], [tr('How to play'), how]];
  const buttons = tabs.map(([name, make]) => h('button.brass', { role: 'tab', 'aria-selected': 'false', onclick: (e: Event) => open(e.currentTarget as HTMLElement, make) }, name));
  const open = (b: HTMLElement, make: () => HTMLElement[]) => {
    buttons.forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    body.replaceChildren(...make());
  };
  open(buttons[0], cards);
  return h('main.compendium', null, signs(tr('Compendium'), '#menu', h('div.plates', { role: 'tablist' }, ...buttons)), body);
}
