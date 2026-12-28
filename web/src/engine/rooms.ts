import type { Game } from './game';
import { type CardDef, SKETCHES, STRAYS, printedOn } from './cards';
import { type Card, type Side, other } from './types';

export interface RoomDef {
  id: string;
  name: string;
  text: string;
  /** Power change applied to each card here. */
  power?(g: Game, room: number, c: Card): number;
  /** Power added to a side's total. */
  side?(g: Game, room: number, side: Side): number;
  onOpen?(g: Game, room: number): void;
  /** At the start of every hour, once a new room has opened and both players have drawn, and before any card's Hour's start. */
  onStart?(g: Game, room: number): void;
  onPlayed?(g: Game, room: number, c: Card): void;
  /** A card has moved here from another room. */
  onMovedIn?(g: Game, room: number, c: Card): void;
  /** At the end of every hour, or only of hour `due`. A room with a `due` warns both players when that hour starts. */
  onHour?(g: Game, room: number): void;
  due?: number;
  /** The match ends after this hour. */
  ends?: number;
  onLost?(g: Game, room: number, c: Card): void;
  /** It only did something once, and has done it. */
  spent?(g: Game, room: number): boolean;
  /** Whoever wins the match is paid this many times over. */
  pays?: number;
  /** Cards can't be moved or returned. */
  sealed?: boolean;
  mobile?: boolean;
  noUnveil?: boolean;
  noDisplay?: boolean;
  echo?: boolean;
  /** Cards here can't lose Power, and what they had lost before they got here comes back. */
  calm?: boolean;
  /** Cards each side may play here in one hour. */
  limit?: number;
  /** Cards played here lose their abilities, or turn into another card. */
  forget?: boolean;
  swaps?: boolean;
  /** Cards played here go back to hand. */
  rejects?: boolean;
  /** The next card this side plays here is destroyed, or goes to the other side. */
  dooms?(g: Game, room: number, side: Side): boolean;
  crosses?(g: Game, room: number, side: Side): boolean;
  cost?: number;
  spaces?: number;
}

const list: RoomDef[] = [];
const room = (id: string, name: string, text: string, rules: Partial<RoomDef> = {}) => { list.push({ id, name, text, ...rules }); };
const sides: Side[] = [0, 1];
/** A random card of some kind arrives on each side. */
const callIn = (g: Game, room: number, fits: (d: CardDef) => unknown) => { for (const s of sides) g.arrive(s, g.pick(STRAYS.filter(fits))!.id, room); };

room('ruined-gallery', 'The Ruined Gallery', 'On Display abilities don’t work here.', { noDisplay: true });
room('abbey-in-the-oaks', 'Abbey in the Oaks', 'Unveil abilities don’t happen here.', { noUnveil: true });
room('opera-stage', 'The Opera Stage', 'Unveil abilities here happen twice.', { echo: true });
room('prison-of-stairs', 'Prison of Stairs', 'Cards here can’t be moved or returned to hand.', { sealed: true });
room('rainy-street', 'The Rainy Street', 'You can move cards away from here, once each per hour.', { mobile: true });
room('night-cafe', 'The Night Café', 'Cards cost 1 less to play here (minimum 1).', { cost: -1 });
room('hall-of-embers', 'Hall of Embers', 'Cards cost 1 more to play here and have +3 Power.', { cost: 1, power: () => 3 });
room('chalk-cliffs', 'The Chalk Cliffs', 'Each side only has space for three cards.', { spaces: 3 });
room('snowy-pass', 'The Snowy Pass', 'Cards here have −1 Power.', { power: () => -1 });
room('smoking-summit', 'The Smoking Summit', 'Cards here that cost 1 have +2 Power.', { power: (g, _, c) => (g.price(c) === 1 ? 2 : 0) });
room('titans-goblet', 'The Titan’s Goblet', 'Cards here that cost 5 or more have +3 Power.', { power: (g, _, c) => (g.price(c) >= 5 ? 3 : 0) });
room('northern-lights', 'Northern Lights', 'The strongest card(s) here have +4 Power, not counting other bonuses.', {
  power: (g, r, c) => ([...g.at(r, 0), ...g.at(r, 1)].every((x) => g.raw(x) <= g.raw(c)) ? 4 : 0),
});
room('moonlit-river', 'The Moonlit River', 'A card that’s alone on its side here has +5 Power.', { power: (g, r, c) => (g.count(r, c.owner) === 1 ? 5 : 0) });
room('field-of-crows', 'Field of Crows', 'You have +1 Power here for each card you’ve discarded or lost this game.', {
  side: (g, _, s) => g.player(s).stats.discarded + g.player(s).stats.destroyed,
});
room('unfinished-tower', 'The Unfinished Tower', 'The first player to fill their side here gives a random card of theirs here +6 Power.', {
  spent: (g, r) => g.s.rooms[r].mark.some(Boolean),
  onHour: (g, r) => {
    const m = g.s.rooms[r].mark;
    if (m[0] || m[1]) return;
    for (const s of sides) if (g.count(r, s) >= g.spaces(r)) { m[s] = 1; g.buff(g.pick(g.at(r, s)), 6); }
  },
});
room('starry-village', 'The Starry Village', 'At the start of each hour, whoever is winning here has +1 candle.', {
  onStart: (g, r) => { const w = g.winning(r); if (w !== null) g.light(w, 1); },
});
room('isle-of-the-dead', 'Isle of the Dead', 'When your card is discarded or destroyed, a Shade with its Power arrives on your side here. A lost Shade brings no other.', {
  onLost: (g, r, c) => { if (c.def === 'shade') return; const x = g.make(c.owner, 'shade'); x.mod = g.raw(c); g.arrive(c.owner, x, r); },
});
room('erupting-mountain', 'The Erupting Mountain', 'At the end of hour 3, every card here is destroyed.', {
  due: 3, onHour: (g, r) => {
    g.emit('room', { room: r });
    for (const s of sides) for (const c of g.at(r, s)) g.destroy(c);
  },
});
room('river-bend', 'The River Bend', 'The next card each player plays here goes to the other side.', {
  crosses: (g, r, s) => !g.s.rooms[r].mark[s],
  onPlayed: (g, r, c) => { const m = g.s.rooms[r].mark; if (!m[c.owner] && !g.isSketch(c)) { m[c.owner] = 1; g.cross(c); } },
});
room('falling-city', 'The Falling City', 'The first card each player plays here is destroyed.', {
  dooms: (g, r, s) => !g.s.rooms[r].mark[s],
  onPlayed: (g, r, c) => { const m = g.s.rooms[r].mark; if (!m[c.owner] && !g.isSketch(c)) { m[c.owner] = 1; g.destroy(c); } },
});
room('lily-pond', 'The Lily Pond', 'The first card each player plays here each hour gains +2 Power.', {
  onPlayed: (g, r, c) => { const m = g.s.rooms[r].mark; if (m[c.owner] !== g.s.hour && !g.isSketch(c)) { m[c.owner] = g.s.hour; g.buff(c, 2); } },
});
room('last-voyage', 'The Last Voyage', 'The next card each player plays here makes them discard a random card.', {
  onPlayed: (g, r, c) => { const m = g.s.rooms[r].mark; if (!m[c.owner]) { m[c.owner] = 1; g.discard(g.pick(g.player(c.owner).hand)); } },
});
room('painters-studio', 'The Painter’s Studio', 'When you play a card here, a random card in your hand gains +2 Power.', {
  onPlayed: (g, _, c) => g.buff(g.pick(g.player(c.owner).hand.filter((x) => !g.isSketch(x))), 2),
});
room('masked-ball', 'The Masked Ball', 'After a card is played here, it becomes a random card of the same Cost and uses its Unveil.', {
  swaps: true, onPlayed: (g, _, c) => { const id = g.isSketch(c) ? undefined : g.pick(g.sameCost(c)); if (id) g.pose(c, id); },
});
room('falling-rocket', 'The Falling Rocket', 'Each hour, a random card here gains +3 Power.', {
  onHour: (g, r) => g.buff(g.pick([...g.at(r, 0), ...g.at(r, 1)]), 3),
});
room('steam-railway', 'The Steam Railway', 'At the end of hour 3, a random card arrives on each side. Both cost the same.', {
  due: 3, onHour: (g, r) => {
    const first = g.pick(STRAYS)!, second = g.pick(STRAYS.filter((d) => d.cost === first.cost))!;
    g.emit('room', { room: r });
    g.arrive(0, first.id, r); g.arrive(1, second.id, r);
  },
});
room('sunday-island', 'The Sunday Island', 'When this room opens, two 1-Power Strollers arrive on each side.', {
  onOpen: (g, r) => { for (const s of sides) for (let i = 0; i < 2; i++) g.arrive(s, 'stroller', r); },
});
room('mirror-bar', 'The Mirror Bar', 'At the end of hour 5, copies of the strongest card(s) on each side arrive here.', {
  due: 5, onHour: (g, r) => { for (const s of sides) for (const c of g.strongest(g.at(r, s))) g.arrive(s, g.copyOf(c, s), r); },
});
room('playground', 'The Playground', 'When this room opens, both players get two random 1-Cost cards.', {
  onOpen: (g) => { for (const s of sides) for (let i = 0; i < 2; i++) g.give(s, g.pick(g.oneCosts())!); },
});
room('sea-of-ice', 'The Sea of Ice', 'Whoever has fewer cards here has +4 Power.', {
  side: (g, r, s) => (g.count(r, s) < g.count(r, other(s)) ? 4 : 0),
});
room('great-hall', 'The Great Hall', 'When this room opens, a random card with a Touch ability arrives on each side.', { onOpen: (g, r) => callIn(g, r, (d) => d.touch) });
room('iron-works', 'The Iron Works', 'When this room opens, a random card with a Commission arrives on each side.', { onOpen: (g, r) => callIn(g, r, (d) => d.commission) });
room('slow-ford', 'The Slow Ford', 'When this room opens, both players’ hands can hold 2 more cards, and both draw one.', {
  onOpen: (g) => { for (const s of sides) { g.widen(s, 2); g.draw(s); } },
});
room('horse-fair', 'The Horse Fair', 'Cards that have moved this game have +2 Power here.', { power: (_, __, c) => (c.moves ? 2 : 0) });
room('last-day', 'The Last Day', 'At the end of hour 4, every card on the side that’s losing here is destroyed.', {
  due: 4, onHour: (g, r) => {
    const ahead = g.winning(r);
    if (ahead === null) return;
    g.emit('room', { room: r });
    for (const c of g.at(r, other(ahead))) g.destroy(c);
  },
});
room('silent-sphinx', 'The Silent Sphinx', 'When this room opens, a Rubble arrives on each side, and another goes into each player’s deck. Rubble has +3 Power here.', {
  power: (_, __, c) => (c.def === 'rubble' ? 3 : 0),
  onOpen: (g, r) => { for (const s of sides) { g.arrive(s, 'rubble', r); g.stow(s, 'rubble'); } },
});
room('waters-of-forgetting', 'Waters of Forgetting', 'After a card is played here, it loses its abilities.', {
  forget: true, onPlayed: (g, _, c) => { g.petrify(c); },
});
room('lonely-shore', 'The Lonely Shore', 'Each side can only play one card here each hour.', { limit: 1 });
room('homeward-beach', 'The Homeward Beach', 'After a card is played here, it returns to its owner’s hand.', {
  rejects: true, onPlayed: (g, _, c) => { if (!g.isSketch(c)) g.returnToHand(c); },
});
room('golden-castle', 'The Golden Castle', 'When this room opens, both players have +1 candle every hour for the rest of the game.', {
  onOpen: (g) => { for (const s of sides) { g.player(s).bonus++; g.player(s).candles++; g.player(s).purse++; g.emit('candles', { side: s, n: 1, when: 'always' }); } },
});
room('quiet-bedroom', 'The Quiet Bedroom', 'Cards here with no abilities have +3 Power.', { power: (g, _, c) => (g.def(c).plain ? 3 : 0) });
room('hunting-wood', 'The Hunting Wood', 'When this room opens, both players **Gather 3**.', { onOpen: (g) => { for (const s of sides) g.gather(s, 3); } });
room('storm-city', 'City Under the Storm', 'At the end of each hour, the strongest card(s) here lose 2 Power.', {
  onHour: (g, r) => g.buffEach(g.strongest([...g.at(r, 0), ...g.at(r, 1)]), -2),
});
room('quiet-town', 'The Quiet Town', 'Nothing ever happens here.');
room('carpet-bazaar', 'The Carpet Bazaar', 'Whoever wins this match gets twice the florins and mastery points.', { pays: 2 });
room('first-garden', 'The First Garden', 'When this room opens, a random Animal card arrives on each side.', { onOpen: (g, r) => callIn(g, r, (d) => d.animal) });
room('copyists-room', 'The Copyists’ Room', 'After you play a card here, a copy of it joins your hand.', { onPlayed: (g, _, c) => { g.give(c.owner, g.copyOf(c, c.owner)); } });
room('plaster-casts', 'The Plaster Casts', 'After you play a card here, a copy of it arrives in another random room. Sketches aren’t copied.', {
  onPlayed: (g, r, c) => { const to = g.isSketch(c) ? undefined : g.pick(g.otherRooms(r).filter((x) => g.hasSpace(x, c.owner))); if (to !== undefined) g.arrive(c.owner, g.copyOf(c, c.owner), to); },
});
room('last-supper', 'The Last Supper', 'The match ends after hour 5.', { ends: 5 });
room('hall-of-the-slain', 'Hall of the Slain', 'When your card is discarded or destroyed, your cards here gain +1 Power.', {
  onLost: (g, r, c) => { for (const a of g.at(r, c.owner)) g.buff(a, 1); },
});
room('cabinet-of-wonders', 'Cabinet of Wonders', 'When this room opens, both players get two random Sketches.', {
  onOpen: (g) => { for (const s of sides) for (let i = 0; i < 2; i++) g.give(s, g.pick(SKETCHES)!.id); },
});
room('ninth-wave', 'The Ninth Wave', 'At the end of hour 5, every card here is swept into another random room.', {
  due: 5, onHour: (g, r) => {
    g.emit('room', { room: r });
    for (const s of sides) for (const c of g.at(r, s)) g.moveRandom(c);
  },
});
room('almond-orchard', 'Orchard in Blossom', 'At the end of each hour, the weakest card(s) on each side here gain +1 Power.', {
  onHour: (g, r) => { for (const s of sides) g.buffEach(g.weakest(g.at(r, s)), 1); },
});
room('white-church', 'The White Church', 'Cards here can’t lose Power, and get back any they had lost before.', { calm: true });
room('old-cemetery', 'The Old Cemetery', 'The first card each player loses is **Exhumed** here.', {
  onLost: (g, r, c) => {
    const m = g.s.rooms[r].mark;
    if (m[c.owner]) return;
    // Taken before the card is back, because its Unveil may destroy another one here.
    m[c.owner] = 1;
    if (!g.exhume(c, r)) m[c.owner] = 0;
  },
});
room('whitby', 'Whitby by Moonlight', 'When you play a card here, it **Drinks 1**.', {
  onPlayed: (g, _, c) => { if (!g.isSketch(c)) g.drink(c, 1); },
});
room('crooked-town', 'The Crooked Town', 'After a card is played here, it’s **Distorted**.', { onPlayed: (g, _, c) => { g.distort(c); } });
room('bathing-hut', 'The Bathing Hut', 'At the end of each hour, every card here gets 1 Power closer to the Power printed on it.', {
  onHour: (g, r) => { for (const s of sides) for (const c of g.at(r, s)) g.buff(c, Math.sign(printedOn(c)[1] - g.raw(c))); },
});
room('sheringham-beach', 'Sheringham Beach', 'Cards that move here lose 3 Power.', { onMovedIn: (g, _, c) => g.buff(c, -3) });
room('sheringham-gap', 'Sheringham Gap', 'The first of your cards to move here each hour gives you +1 candle next hour.', {
  onMovedIn: (g, r, c) => { const m = g.s.rooms[r].mark; if (m[c.owner] !== g.s.hour && g.s.hour < g.dawn) { m[c.owner] = g.s.hour; g.candles(c.owner, 1); } },
});
room('ramsgate-sands', 'Ramsgate Sands', 'Cards here have +1 Power for each other card on their side here.', { power: (g, r, c) => g.count(r, c.owner) - 1 });
room('architects-dream', 'The Architect’s Dream', 'You have +5 Power here if your cards here have at least three different Costs.', {
  side: (g, r, s) => (new Set(g.at(r, s).map((c) => g.price(c))).size >= 3 ? 5 : 0),
});

export const ROOM_LIST: RoomDef[] = list;
export const ROOMS: Record<string, RoomDef> = Object.fromEntries(list.map((r) => [r.id, r]));
/** What a player sees before a room opens. */
export const DARK_ROOM: RoomDef = { id: 'dark', name: 'Dark room', text: '' };
