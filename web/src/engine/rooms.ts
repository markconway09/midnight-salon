import type { Game } from './game';
import { SKETCHES } from './cards';
import { type Card, type Side, HOURS, other } from './types';

export interface RoomDef {
  id: string;
  name: string;
  text: string;
  /** Power change applied to each card here. */
  power?(g: Game, room: number, c: Card): number;
  /** Power added to a side's total. */
  side?(g: Game, room: number, side: Side): number;
  candles?(g: Game, room: number, side: Side): number;
  onOpen?(g: Game, room: number): void;
  onPlayed?(g: Game, room: number, c: Card): void;
  onHour?(g: Game, room: number): void;
  onLost?(g: Game, room: number, c: Card): void;
  /** Cards can't be moved, returned or destroyed. */
  sealed?: boolean;
  mobile?: boolean;
  noUnveil?: boolean;
  noDisplay?: boolean;
  echo?: boolean;
  /** Touch abilities here happen twice. */
  echoTouch?: boolean;
  /** Hour's end abilities here happen twice. */
  echoHour?: boolean;
  /** Hour's end and Touch abilities don't work here. */
  noHour?: boolean;
  noTouch?: boolean;
  /** Cards here can't lose Power. */
  calm?: boolean;
  /** Cards each side may play here in one hour. */
  limit?: number;
  /** Cards played here lose their abilities, or turn into another card. */
  forget?: boolean;
  swaps?: boolean;
  /** The next card this side plays here is destroyed, or goes to the other side. */
  dooms?(g: Game, room: number, side: Side): boolean;
  crosses?(g: Game, room: number, side: Side): boolean;
  cost?: number;
  spaces?: number;
}

const list: RoomDef[] = [];
const room = (id: string, name: string, text: string, rules: Partial<RoomDef> = {}) => { list.push({ id, name, text, ...rules }); };
const sides: Side[] = [0, 1];

room('ruined-gallery', 'The Ruined Gallery', 'On Display abilities don’t work here.', { noDisplay: true });
room('abbey-in-the-oaks', 'Abbey in the Oaks', 'Unveil abilities don’t happen here.', { noUnveil: true });
room('opera-stage', 'The Opera Stage', 'Unveil abilities here happen twice.', { echo: true });
room('prison-of-stairs', 'Prison of Stairs', 'Cards here can’t be moved, returned to hand or destroyed.', { sealed: true });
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
room('moonlit-river', 'The Moonlit River', 'You have +5 Power here if you have exactly one card here.', { side: (g, r, s) => (g.at(r, s).length === 1 ? 5 : 0) });
room('field-of-crows', 'Field of Crows', 'You have +1 Power here for each card you’ve discarded or lost this game.', {
  side: (g, _, s) => g.player(s).stats.discarded + g.player(s).stats.destroyed,
});
room('unfinished-tower', 'The Unfinished Tower', 'The first player to fill their side here gains +6 Power here.', {
  side: (g, r, s) => g.s.rooms[r].mark[s],
  onHour: (g, r) => {
    const m = g.s.rooms[r].mark;
    if (m[0] || m[1]) return;
    for (const s of sides) if (g.at(r, s).length >= g.spaces(r)) m[s] = 6;
    if (m[0] || m[1]) g.emit('room', { room: r });
  },
});
room('starry-village', 'The Starry Village', 'Whoever is winning here has +1 candle each hour.', {
  candles: (g, r, s) => (g.winning(r) === s ? 1 : 0),
});
room('isle-of-the-dead', 'Isle of the Dead', 'When your card is discarded or destroyed, a 2-Power Shade arrives on your side here.', {
  onLost: (g, r, c) => { g.arrive(c.owner, 'shade', r); },
});
room('erupting-mountain', 'The Erupting Mountain', 'At the end of hour 3, every card here is destroyed.', {
  onHour: (g, r) => {
    if (g.s.hour !== 3) return;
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
room('masked-ball', 'The Masked Ball', 'After a card is played here, it becomes a random card of the same Cost, without its Unveil.', {
  swaps: true, onPlayed: (g, _, c) => { const id = g.isSketch(c) ? undefined : g.pick(g.sameCost(c)); if (id) g.transform(c, id); },
});
room('falling-rocket', 'The Falling Rocket', 'Each hour, a random card here gains +3 Power.', {
  onHour: (g, r) => g.buff(g.pick([...g.at(r, 0), ...g.at(r, 1)]), 3),
});
room('steam-railway', 'The Steam Railway', 'Each hour, the weakest card(s) on each side here ride on to other random rooms.', {
  onHour: (g, r) => { if (g.s.hour < HOURS) for (const s of sides) for (const c of g.weakest(g.at(r, s))) g.moveRandom(c); },
});
room('sunday-island', 'The Sunday Island', 'When this room opens, two 1-Power Strollers arrive on each side.', {
  onOpen: (g, r) => { for (const s of sides) for (let i = 0; i < 2; i++) g.arrive(s, 'stroller', r); },
});
room('mirror-bar', 'The Mirror Bar', 'At the end of hour 5, copies of the strongest card(s) on each side arrive here.', {
  onHour: (g, r) => { if (g.s.hour === 5) for (const s of sides) for (const c of g.strongest(g.at(r, s))) g.arrive(s, g.copyOf(c, s), r); },
});
room('playground', 'The Playground', 'When this room opens, both players get two random 1-Cost cards.', {
  onOpen: (g) => { for (const s of sides) for (let i = 0; i < 2; i++) g.give(s, g.pick(g.oneCosts())!); },
});
room('sea-of-ice', 'The Sea of Ice', 'Cards here cost 1 more to play. Whoever has fewer cards here has +4 Power.', {
  cost: 1, side: (g, r, s) => (g.at(r, s).length < g.at(r, other(s)).length ? 4 : 0),
});
room('great-hall', 'The Great Hall', 'Touch abilities here happen twice.', { echoTouch: true });
room('slow-ford', 'The Slow Ford', 'Hour’s end abilities here happen twice.', { echoHour: true });
room('horse-fair', 'The Horse Fair', 'Cards that have moved this game have +2 Power here.', { power: (_, __, c) => (c.moves ? 2 : 0) });
room('last-day', 'The Last Day', 'Hour’s end abilities don’t happen here.', { noHour: true });
room('silent-sphinx', 'The Silent Sphinx', 'Touch abilities don’t work here.', { noTouch: true });
room('waters-of-forgetting', 'Waters of Forgetting', 'After a card is played here, it loses its abilities.', {
  forget: true, onPlayed: (g, _, c) => { g.petrify(c); },
});
room('lonely-shore', 'The Lonely Shore', 'Each side can only play one card here each hour.', { limit: 1 });
room('golden-castle', 'The Golden Castle', 'When this room opens, both players have +1 candle every hour for the rest of the game.', {
  onOpen: (g) => { for (const s of sides) { g.player(s).bonus++; g.player(s).candles++; g.player(s).purse++; g.emit('candles', { side: s, n: 1, when: 'always' }); } },
});
room('quiet-bedroom', 'The Quiet Bedroom', 'Cards here with no abilities have +3 Power.', { power: (g, _, c) => (g.def(c).plain ? 3 : 0) });
room('hunting-wood', 'The Hunting Wood', 'When this room opens, both players **Gather 3**.', { onOpen: (g) => { for (const s of sides) g.gather(s, 3); } });
room('storm-city', 'City Under the Storm', 'At the end of each hour, the strongest card(s) here lose 2 Power.', {
  onHour: (g, r) => g.buffEach(g.strongest([...g.at(r, 0), ...g.at(r, 1)]), -2),
});
room('quiet-town', 'The Quiet Town', 'Nothing ever happens here.');
room('carpet-bazaar', 'The Carpet Bazaar', 'When this room opens, the players swap a random card from their hands.', {
  onOpen: (g) => {
    const [a, b] = sides.map((s) => g.pick(g.player(s).hand));
    if (!a || !b) return;
    for (const c of [a, b]) g.player(c.owner).hand.splice(g.player(c.owner).hand.indexOf(c), 1);
    g.give(0, b); g.give(1, a);
  },
});
room('first-garden', 'The First Garden', 'The first card each player plays here is copied into their hand.', {
  onPlayed: (g, r, c) => { const m = g.s.rooms[r].mark; if (!m[c.owner]) { m[c.owner] = 1; g.give(c.owner, g.copyOf(c, c.owner)); } },
});
room('hall-of-the-slain', 'Hall of the Slain', 'When your card is discarded or destroyed, your cards here gain +1 Power.', {
  onLost: (g, r, c) => { for (const a of g.at(r, c.owner)) g.buff(a, 1); },
});
room('cabinet-of-wonders', 'Cabinet of Wonders', 'When this room opens, both players get two random Sketches.', {
  onOpen: (g) => { for (const s of sides) for (let i = 0; i < 2; i++) g.give(s, g.pick(SKETCHES)!.id); },
});
room('ninth-wave', 'The Ninth Wave', 'At the end of hour 5, every card here is swept into another random room.', {
  onHour: (g, r) => {
    if (g.s.hour !== 5) return;
    g.emit('room', { room: r });
    for (const s of sides) for (const c of g.at(r, s)) g.moveRandom(c);
  },
});
room('almond-orchard', 'Orchard in Blossom', 'At the end of each hour, the weakest card(s) on each side here gain +1 Power.', {
  onHour: (g, r) => { for (const s of sides) g.buffEach(g.weakest(g.at(r, s)), 1); },
});
room('white-church', 'The White Church', 'Cards here can’t lose Power.', { calm: true });
room('old-cemetery', 'The Old Cemetery', 'The first card each player loses is **Exhumed** here.', {
  onLost: (g, r, c) => { const m = g.s.rooms[r].mark; if (!m[c.owner] && g.exhume(c, r)) m[c.owner] = 1; },
});
room('whitby', 'Whitby by Moonlight', 'When you play a card here, it **Drinks 1**.', {
  onPlayed: (g, _, c) => { if (!g.isSketch(c)) g.drink(c, 1); },
});
room('architects-dream', 'The Architect’s Dream', 'You have +5 Power here if your cards here have at least three different Costs.', {
  side: (g, r, s) => (new Set(g.at(r, s).map((c) => g.price(c))).size >= 3 ? 5 : 0),
});

export const ROOM_LIST: RoomDef[] = list;
export const ROOMS: Record<string, RoomDef> = Object.fromEntries(list.map((r) => [r.id, r]));
/** What a player sees before a room opens. */
export const DARK_ROOM: RoomDef = { id: 'dark', name: 'Dark room', text: '' };
