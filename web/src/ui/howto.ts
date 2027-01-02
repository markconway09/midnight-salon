import { tr } from '../lang';
import { CARDS } from '../engine/cards';
import { ROOMS } from '../engine/rooms';
import type { Archetype } from '../engine/types';
import { artUrl, back, describe, face, showCard, showRoom, tipFor } from './card';
import { h, joined } from './dom';
import { bare } from './filters';
import { icon } from './icons';
import { big, CITIES, perSecond, RARE } from './idle';
import { rules } from './keywords';
import { TRIO } from './looks';
import { LESSONS, SHOWN } from './path';
import { lookAt } from './shelves';
import { sound } from './sound';
import { tagName, TAGS } from './tags';
import { replay } from './tutorial';

// How to play: a book you can leaf through, with a page for every rule. Each page says the main thing first, and shows it with real cards and rooms wherever it can.

interface Topic { title: string; says: string; cards?: string[]; rooms?: string[]; draw?: () => HTMLElement; decks?: Archetype }
interface Chapter { name: string; topics: Topic[] }

// ---- pictures made of the things on the table
function shown(id: string): HTMLElement {
  const def = CARDS[id], b = h('button.card', { 'aria-label': describe(def), onclick: () => showCard(def) }, face(def));
  tipFor(b, () => ({ def }));
  return b;
}
const roomPicture = (id: string, ...on: (HTMLElement | null)[]) => h('button.room-tile', { onclick: () => showRoom(ROOMS[id]) }, h('span.sight', null, h('img', { src: artUrl('room.' + id), alt: '', draggable: 'false' }), ...on), h('b', null, ROOMS[id].name));
/** Three rooms at the end of a match, with the scores where they always are: theirs above and yours below. */
const threeRooms = () => h('div.fig.fig-rooms', null, ...([['starry-village', 9, 4], ['night-cafe', 6, 11], ['lily-pond', 8, 7]] as const).map(([id, mine, theirs]) =>
  roomPicture(id, h('span.score.theirs', null, String(theirs)), h('span.score.mine', null, String(mine))))
  .map((el, i) => { el.querySelector(i === 1 ? '.theirs' : '.mine')!.classList.add('ahead'); return el; }));
const candles = () => h('div.fig.fig-candles', null, ...[1, 2, 3, 4, 5, 6].map((n) => h('div', null, h('div.candles', null, ...Array.from({ length: n }, () => h('i.candle', null, h('i.flame')))), h('small', null, tr('Hour {n}', { n })))));
const oneCard = () => h('div.fig.fig-card', null, h('div', null, h('p.at-cost', null, h('b', null, tr('Cost#noun')), tr('The candles it takes')), h('p.at-marks', null, h('b', null, tr('Abilities')), tr('A symbol for each kind'))), shown('the-librarian'),
  h('div', null, h('p.at-power', null, h('b', null, tr('Power')), tr('What it adds to its room')), h('p.at-name', null, h('b', null, tr('Name')), tr('Its text is a right-click away'))));
const turning = () => h('div.fig.fig-turning', null, ...[0, 1, 2].map(() => h('span.card', null, back())), icon('arrow'), ...['goose-girl', 'laughing-cavalier', 'hooded-friar'].map(shown));
const stakes = () => h('div.fig.fig-stakes', null, ...[1, 2, 4, 8].flatMap((n, i) => [i ? icon('arrow') : null, h('span', null, h('span.pile-of', null, ...Array.from({ length: n }, () => icon('coin'))), h('b', null, String(n)))]));

const CHAPTERS = (): Chapter[] => [
  { name: tr('The basics'), topics: [
    { title: tr('Winning'), draw: threeRooms, says: tr('Win two of the three rooms. A match lasts six hours, and when it ends, whoever has more Power in a room wins that room. If you’re level on rooms, the higher total Power wins.') },
    { title: tr('Rooms'), rooms: ['night-cafe', 'opera-stage', 'moonlit-river'], says: tr('Every room has a rule of its own, and it counts for both sides. One room opens in each of the first three hours. You can already play cards in one that’s still dark, without knowing what it does. Each side has space for four cards in a room.') },
    { title: tr('Reading a card'), draw: oneCard, says: tr('A card tells you what it costs and what it’s worth. The gold coin is its Cost, and the number in the dark square is its Power. Rest the pointer on a card to see it bigger, with its text.') },
    { title: tr('Candles'), draw: candles, says: tr('Candles pay for your cards. You get as many as the number of the hour: one in hour 1, and six in hour 6. Whatever you don’t spend goes out when the hour ends.') },
    { title: tr('Each hour'), draw: turning, says: tr('You and your opponent play at the same time. You draw a card, then drag as many cards into the rooms as your candles allow. They lie face down, and you can click one to take it back. Press the watch to end the hour. Once you’ve both done that, all the cards are turned over.') },
    { title: tr('Stakes'), draw: stakes, says: tr('A match starts at 1 florin. Press the coins to raise, once each per match, and the stake doubles as soon as the hour ends, before any card is revealed. In the last hour it doubles once more by itself, so it can get to 8. If you both raise in the same hour, the first raise counts at once. If it’s going badly, retreat and lose only the current stake. You can’t in an hour you raised in, unless your opponent raises after you.') },
  ] },
  { name: tr('Ability words'), topics: [
    { title: tr('**Unveil**'), cards: ['laughing-cavalier', 'hungry-lion', 'david'], says: tr('Happens once, when the card is turned face up. It also happens when another card’s effect puts the card on the table, unless something in that room stops it. That doesn’t count as playing the card. When a card copies itself, the copy doesn’t use its Unveil. When it copies another card of the same name, the copies do, up to three in a chain.') },
    { title: tr('**On Display**'), cards: ['hooded-friar', 'the-librarian', 'two-ambassadors'], says: tr('Works for as long as the card is on the table.') },
    { title: tr('**Hour’s start**'), cards: ['night-watch', 'firebird', 'cup-enchantress'], says: tr('Happens at the start of every hour while the card is on the table, just after you draw.') },
    { title: tr('**Hour’s end**'), cards: ['court-fool', 'mother-bear', 'father-time'], says: tr('Happens at the end of every hour while the card is on the table.') },
    { title: tr('**Touch**'), cards: ['lantern-girls', 'spanish-singer', 'music-master'], says: tr('From the hour after you play the card, select it on the table and press Touch. It works once per match, costs nothing, and happens in the order you chose it.') },
    { title: tr('**Commission**'), cards: ['sailing-party', 'barge-haulers', 'sleeping-king'], says: tr('A goal that counts up while the card is on the table. The number on the card shows how far it’s got. Once it’s finished, you get the reward at the end of that hour, as long as the card is still there.') },
    { title: tr('**Sketches**'), cards: ['lone-shell', 'watching-eye', 'second-thoughts'], says: tr('Loose sheets instead of framed paintings. You play one in a room like any other card, but it has no Power and takes no space there. It does what it says once, when it’s revealed, and is then banished. Some cards bring Sketches of their own, which you’ll find in their info. A Sketch isn’t an Unveil, so nothing that stops or repeats Unveil touches it.') },
    { title: tr('**Banished**'), cards: ['royal-conjurer'], says: tr('Gone for good. Banished cards go into the portfolio next to your deck, and nothing brings them back.') },
    { title: tr('**Bury**'), cards: ['nada', 'ictu-oculi', 'garden-of-death'], says: tr('The top card of your deck goes face up onto your lost pile. That counts as discarding it, so it’s among your discarded cards, and everything that waits for a discard hears of it.') },
    { title: tr('**Exhume**'), cards: ['gravedigger', 'pope-formosus', 'last-judgment'], says: tr('A card from your lost pile comes back to the table and uses its Unveil again. It keeps any Power it had gained or lost. It needs a free space, and a Sketch can’t come back like this. It doesn’t count as playing the card. If the card is lost again, it can be exhumed again.') },
    { title: tr('**Drink**'), cards: ['lamia', 'vampire', 'voivode'], says: tr('The card takes that much Power from the strongest enemy card in its room and keeps it. Without an enemy card there, nothing happens. Some cards say who they drink from instead, which can even be your own cards. If the other card can’t lose Power, there’s nothing to gain either.') },
    { title: tr('**Repaint**'), cards: ['caterpillar', 'proteus', 'white-bull'], says: tr('The card is painted over and becomes a random painting that costs 1 more. On the table, its new Unveil happens right away, even if that repaints it again. It keeps any Power it had gained or lost.') },
    { title: tr('**Distort**'), cards: ['figs-and-bread', 'picasso', 'las-meninas'], says: tr('The card’s Cost and Power trade places, along with anything that had raised or lowered them. A card that costs 5 and has 1 Power costs 1 and has 5. Distort it again and it’s back to how it was. Bonuses from other cards aren’t counted, and Sketches can’t be Distorted.') },
    { title: tr('**Duels**'), cards: ['second', 'both-members', 'judith'], says: tr('Two cards compare Power, and the higher one wins. A tie has no winner, unless a card says you win ties. A card duels the enemy card in the same place in the row. If nobody is there, the nearest enemy card in the room steps in. Cards that are still face down don’t fight. While you hold a card that duels, every room shows who it would face.') },
    { title: tr('**Gather**'), cards: ['hunt-hounds', 'night-rider', 'erlking'], says: tr('The Wild Hunt joins your hand with that much Power. If you already have it, every copy you own gains that much instead, wherever it is, and you can move it to another room in the next hour. An hour after you didn’t Gather, it stays where it is.') },
    { title: tr('**Stone** and silence'), cards: ['medusa', 'cetus', 'silence'], says: tr('Some cards take another card’s abilities away. It keeps its Power, goes grey and has no abilities for as long as it stays on the table. Silence does this to the next card you play, good or bad, and that card says so while you’re holding it.') },
    { title: tr('Staying **face down**'), cards: ['velata', 'conspirators'], says: tr('A few cards keep others face down until the last hour is done. Until then only its owner knows what a hidden card is. It has no Power and does nothing, and nobody can destroy, move or change it, but it takes up its space and counts as a card in its room. After everything else in the last hour has been turned over, the hidden cards follow in the order they were played, and what they do still counts.') },
    { title: tr('**Traps**'), cards: ['bird-trap', 'nokken', 'delilah'], says: tr('A Trap stays face down when you play it. From the next hour it waits for your opponent to do what it names. Then it turns over and does its work, once, after the card that set it off has used its Unveil. Nothing can destroy or change it while it’s face down, and it looks like any other hidden card, so you can lay it next to The Veiled Lady and nobody knows which is which. A Trap that never goes off turns over after the last hour and only counts its Power. If another effect puts a Trap on the table face up, everybody can see it, but it still works from the next hour.') },
    { title: tr('**No abilities**'), cards: ['old-shoes', 'fruit-boy', 'liberty'], says: tr('Some cards are just good, honest paintings. Some cards, and a few rooms, make them stronger.') },
  ] },
  { name: tr('At the table'), topics: [
    { title: tr('Card info'), says: tr('Right-click any card you can see, or hold your finger on it, to read it up close. During a match it also shows where each point of Power comes from. The hour waits while you read, and it works after the match too, when you look at the rooms.') },
    { title: tr('Moving'), cards: ['reverend-on-ice', 'centaur-forge', 'general-at-the-pass'], says: tr('Cards you can move by hand this hour float a little off the wall while you plan. Drag them, or select them and pick a room. It costs nothing.') },
    { title: tr('When a room says no'), rooms: ['swaying-bridge', 'drawbridge', 'abbey-in-the-oaks'], says: tr('Pick up a card and every room tells you what it would stop: the ability is crossed out, and if an enemy card is behind it, that card lights up. You can still play there. A room that won’t take the card at all puts up a rope and says why.') },
    { title: tr('Your deck'), says: tr('Click the deck next to your hand to see all twelve cards, with the ones you can still draw lit up. The other tabs show cards that were discarded, destroyed or banished. Your opponent’s are next to their name.') },
    { title: tr('Match log'), says: tr('The open book at the top of a match lists what happened, hour by hour. Every bonus names the card or room it came from. The log lies over the table until you close it, and fades while you carry a card.') },
    { title: tr('Words you can point at'), says: tr('Rest the pointer on a word like Unveil or Distort, or tap it, and a small label explains it.') },
  ] },
  { name: tr('Finer points'), topics: [
    { title: tr('Who goes first'), says: tr('Both players end the hour together. Cards you moved by hand arrive first, and everything that was played is laid face down in its room. Only then are the cards turned over. Whoever is winning reveals all their cards first: that’s more rooms, or more Power in total if the rooms are level. If that’s level too, it’s up to chance. The lantern shows whose turn it is to go first. Abilities that count the cards in a room count the ones that are still face down as well.') },
    { title: tr('End of the hour'), says: tr('Once every card is revealed, room effects happen, then cards with Hour’s end, then finished Commissions pay out.') },
    { title: tr('Rooms that wait for an hour'), rooms: ['erupting-mountain', 'last-day', 'ninth-wave'], says: tr('Some rooms only do something at the end of one hour of the night, which their text names. When that hour starts, the room glows and makes itself heard, so you still have your turn to prepare. Afterwards it’s used up, and its sign says so.') },
    { title: tr('Winning a room outright'), cards: ['desire'], says: tr('My Only Desire can win her room whatever the Power there. A unicorn on the score shows it. If both sides do that in one room, it goes by Power after all.') },
    { title: tr('Lasting Power and Power on loan'), cards: ['laughing-cavalier', 'the-librarian'], says: tr('Power from an Unveil, a Touch, a Sketch or an Hour’s end is painted on with a brush stroke, and the card keeps it. Power from an On Display ability or a room’s rule is on loan. It arrives as light from whatever lends it, warm if it gives and cold if it takes, and goes when that goes, or stops counting. The screen adds up everything on loan and shows it once, after each card has finished what it does.') },
    { title: tr('Weakest, strongest and so on'), cards: ['ferryman', 'alchemist', 'three-riders'], says: tr('Sometimes several cards tie for weakest, strongest, cheapest or most expensive. An ability that says “card” then picks one of them at random. One that says “card(s)” picks them all, and if they’re meant to go somewhere, as many go as there’s space for.') },
    { title: tr('Cost on the table'), cards: ['ogre', 'david'], says: tr('Abilities that ask what a card costs, like the Ogre’s or David’s, go by the Cost printed on it, even if you played it for less. A Distorted card counts at its new Cost.') },
    { title: tr('Finishing what it started'), says: tr('An ability that has started always finishes, even if its own card is destroyed, discarded or banished halfway through. It carries on from the pile, and still works on the room the card was in. A promise to the next card you play holds too, whatever happens to the card that made it. If it’s Power, the next card has it before its Unveil.') },
    { title: tr('Working from the lost pile'), cards: ['koheiji', 'drowned-ghost'], says: tr('A few cards do something while they’re lost, at the end of every hour or at the end of the match. It doesn’t matter whether they were discarded, buried or destroyed. If there are several, they go in the order in which they were lost.') },
    { title: tr('Becoming another card'), cards: ['rocs-egg', 'roc'], says: tr('A card that turns into another one, like the egg that hatches into the Roc, keeps every point of Power it had gained or lost. It’s added to the new card’s Power.') },
    { title: tr('Spending every candle'), cards: ['mercury', 'blind-leading', 'postman'], says: tr('Some cards count the hours in which you have no candles left once you end the hour. It doesn’t matter what you spent them on, and an hour that gave you none counts too.') },
    { title: tr('Dreams'), cards: ['night-and-sleep', 'changeling'], says: tr('After Night and Sleep, the cards in your hand act like other cards. A dreaming card keeps its own name, Cost and Power, and only its abilities change. Its text shows what it can do now, wherever you look at it. The Changeling dreams on the table: whatever it becomes, it has the Changeling’s ability instead of its own.') },
    { title: tr('Tarot'), cards: ['card-reader'], says: tr('The Card Reader turns over a new tarot card every hour while you’re holding her. Her Unveil keeps the one you see when you play her, and it comes true for the next card you play, even if that’s in a later hour and she’s gone by then. Power comes before that card’s Unveil, everything else after it. Right-click her to see all eight.') },
    { title: tr('Wishes'), cards: ['genie'], says: tr('When you play the Genie, he asks what you wish for. Your opponent finds out when he’s revealed. If he turns up by himself, or the hour runs out before you’ve chosen, it’s up to chance. A card that repeats his Unveil grants the last wish again. Right-click him to read all three.') },
    { title: tr('Animals'), cards: ['hungry-lion', 'mother-bear', 'goose'], rooms: ['first-garden'], says: tr('Some of the paintings of animals have the Animal tag, such as the Hungry Lion and the Goose. The First Garden brings a random one to each side when it opens. The tag is next to the card’s archetypes in its info, and you can search for it.') },
    { title: tr('Dragons'), cards: ['hydra', 'red-dragon', 'dragon-gods'], rooms: ['dragons-den'], says: tr('Paintings of dragons have the Dragon tag, like the Hydra and the Red Dragon. The Dragon Gods and the Princess look for it, and the Dragon’s Den brings a random one to each side at the end of hour 5. The tag is next to the card’s archetypes in its info, and you can search for it.') },
  ] },
  { name: tr('Strategies'), topics: TAGS.map((t) => ({ title: tagName(t), says: LESSONS()[t], cards: SHOWN[t], decks: t })) },
  { name: tr('Between matches'), topics: [
    { title: tr('Decks'), says: tr('Under Decks you’ll find every archetype, and pressing one shows its decks. The deck you take there is the one you play everywhere. Build a deck makes a new one: from nothing, from a copy or from a code. Give it one or two archetypes in the editor and it stands with the others of its kind. Your own books have a blue ribbon. New players start with one open deck: every win opens more, and building your own comes last.') },
    { title: tr('Testing room'), says: tr('Try any card on a table of your own. You play both sides, every card is there, and nothing counts. You’ll find it under Play.') },
    { title: tr('Online'), says: tr('One of you gets a code and the other types it in. After a match you’re both back in the lobby, where each of you can take another deck or change one. The next match starts when you’ve both said you’re ready. You can look around the other menus meanwhile: the way back hangs at the bottom of the screen.') },
    { title: tr('Draft'), says: tr('You build your deck one card at a time, from three that are offered. Entering costs 10 florins. First you choose a house rule, which both players follow in every match of the draft. Then you pick twelve cards and play them against bots that drafted theirs.') },
    { title: tr('Between two draft matches'), says: tr('After every match you can make one of your cards better. An enhancement gives it more Power or a lower Cost until the draft closes. After the second and the fourth match it’s an augment instead, an extra ability on top of its own.') },
    { title: tr('Draft prizes'), says: tr('Win five matches in a draft and you win a prize. You have three candles, and each loss puts one out. When the last one goes out, the draft closes, and every win pays 3 florins. A prize is something for your table, a wall to play in front of, a card back or a mouse pointer. Which one is chance, but never one you already have. The paintbrush is the rarest: hold the left mouse button and it paints.') },
    { title: tr('Florins'), says: tr('You earn them by winning stakes, playing matches to dawn and doing what your patrons ask. Spend them on paintings at the auction, on a draft, or on borders that move. You never have to buy a card to play it, so spending doesn’t make you stronger.') },
    { title: tr('Your museum'), says: tr('After every match, the paintings your opponent played are sold at the auction, and so is the strongest one you played, all with the Power they ended with. You can buy one. Whatever hangs on your wall draws visitors every hour, also while the game is closed: 10 for any painting, 2 more for each point of Power, and 5 more if it won its room. A painting also has an ability for each of its archetypes, and you choose which one it uses. Its Power doesn’t change what the ability does. Best arrangement hangs everything you have so that the most visitors come.') },
    { title: tr('Soldi'), says: tr('Every visitor leaves a soldo in the collection box, which you empty yourself. It holds 8 hours of visitors, and nobody else comes in once it’s full. Soldi pay for more places on your wall and for restorations. A restoration doubles a painting’s crowd and opens a new look for that card for good. There are eight, always in the same order. For 30 minutes after you win a match, twice as many people come.') },
    { title: tr('Rivals'), says: tr('There are 79, one for each ready-made deck. The paintings on your wall decide who comes to your door, also while the game is closed. They come for the archetypes they play and for their own paintings. Everybody you beat when they come to your door is ticked off in your guest book, and the first time makes your whole wall draw 2% more for good.') },
    { title: tr('Cities'), says: tr('Once enough people have visited and you’ve beaten enough rivals, you can move your museum to the next of six cities. Crowds double each time, and every city has more places, more restorations and a rule of its own. You start there with one place and one painting of your choice. Your other paintings, on the wall and in the storeroom, are sold for florins, and your soldi stay behind for good. In return, three times as many people visit the new museum for a while. One second of that costs more soldi in cities where you earn more: {prices}.', { prices: joined(CITIES.slice(0, -1).map((c) => tr('{n} in {city}', { n: big(perSecond(c)), city: tr(c.name) }))) }) },
    { title: tr('Mastery'), says: tr('Each match you win gives every card in your deck 1 mastery point. The more points a card has, the more borders and floating effects are open for it. Filters and finishes open when you restore its painting in your museum. Sketches are never sold, so mastery opens theirs. Choose them in the Studio, or press Customise in a card’s info. You can try on the ones that aren’t open yet. Borders that move also cost 20 florins for each card, once they’re open.') },
    { title: tr('Unique paintings'), says: tr('One in every {n} paintings at the auction is unique, and its name plate moves in every colour. It stays there until you buy it, and then that card keeps the name plate for good, in matches too. You can switch it off and on in the Studio. It changes nothing else. You can buy a unique one even if you already have that painting with more Power. Sketches are never sold, but {trio} unique paintings that share an archetype with a Sketch, in any mix, open its unique look (the {sketches} archetype doesn’t count): the colours move over its whole page.', { n: RARE, trio: TRIO, sketches: tagName('Sketchbook') }) },
  ] },
];

/** The first sentence stands out, and the rest follows two at a time, so a page never looks like a wall. */
function told(text: string): HTMLElement[] {
  const [first, ...more] = text.split(/(?<=[.!?])\s+(?=[\p{Lu}¿¡“*])/u), out = [h('p.main-thing', null, rules(first))];
  for (let i = 0; i < more.length; i += 2) out.push(h('p', null, rules(more.slice(i, i + 2).join(' '))));
  return out;
}

/** The page that's open, kept while you're somewhere else in the menus. */
let chapter = 0, topic = 0;

export function howTo(): HTMLElement {
  const book = CHAPTERS(), all = book.flatMap((c, i) => c.topics.map((t, j) => ({ t, i, j })));
  const chapters = h('nav.chapters', { 'aria-label': tr('Chapters') }), topics = h('nav.topics', { 'aria-label': tr('Pages') }), page = h('article.a-page');
  let find = '';
  const go = (i: number, j: number) => { chapter = i; topic = j; draw(); };
  const link = (t: Topic, i: number, j: number) => h('button.topic', { 'aria-current': i === chapter && j === topic && 'page', onclick: () => go(i, j) }, h('span', null, rules(t.title)));
  function draw(): void {
    const found = find ? all.filter(({ t }) => bare(`${t.title} ${t.says}`.replaceAll('**', '')).includes(find)) : null;
    // Whoever is looking for something sees the first page that has it.
    if (found?.length && !found.some(({ i, j }) => i === chapter && j === topic)) { chapter = found[0].i; topic = found[0].j; }
    const at = all.findIndex(({ i, j }) => i === chapter && j === topic), { t } = all[at], y = topics.scrollTop;
    chapters.replaceChildren(...book.map((c, i) => h('button.brass', { 'aria-current': !found && i === chapter && 'true', onclick: () => { box.value = find = ''; go(i, 0); topics.scrollTop = 0; } }, c.name)));
    topics.replaceChildren(...(found ? found.length ? found.map(({ t: x, i, j }) => link(x, i, j)) : [h('p.hint', null, tr('Nothing about that. Try another word.'))] : book[chapter].topics.map((x, j) => link(x, chapter, j))));
    topics.scrollTop = y; topics.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
    const turn = (by: number) => { const to = all[at + by]; return to ? h(`button.quiet.turn-page${by < 0 ? '.prior' : ''}` as 'button', { onclick: () => { if (find) { box.value = find = ''; } go(to.i, to.j); } }, icon('arrow'), h('span', null, to.t.title.replaceAll('**', ''))) : h('span'); };
    page.replaceChildren(h('div.on-page', null, h('h2', null, rules(t.title)), t.draw?.() ?? null, ...told(t.says),
      t.cards || t.rooms ? h('div.examples', null, ...(t.cards ?? []).map(shown), ...(t.rooms ?? []).map((id) => roomPicture(id))) : null,
      t.decks ? h('button.quiet', { onclick: () => { lookAt(t.decks!); location.hash = '#decks'; } }, tr('See its decks')) : null), h('footer', null, turn(-1), turn(1)));
    page.firstElementChild!.scrollTop = 0;
  }
  const box = h('input', { type: 'search', placeholder: tr('Find a rule'), 'aria-label': tr('Find a rule'), value: '', oninput: () => { find = bare(box.value.trim()); draw(); } });
  draw();
  return h('div.how-to', null, h('div.contents', null, box, chapters, h('button.quiet', { onclick: () => { replay.on = true; sound.leaf(); location.hash = '#tutorial-match'; } }, tr('Play the tutorial'))), topics, page);
}
