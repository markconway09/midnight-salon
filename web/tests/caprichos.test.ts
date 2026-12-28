import { describe, expect, it } from 'vitest';
import credits from '../src/art-credits.json';
import { CARDS, COLLECTION } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { ROOM_LIST } from '../src/engine/rooms';
import { problems } from '../src/engine/trace';
import type { Card, Intent, Side } from '../src/engine/types';

const blank = STARTER_DECKS[3].cards, QUIET = ['quiet-town', 'field-of-crows', 'lily-pond'];
/** Only the rooms named are open, so each test controls exactly what is on the table. */
function lab(...open: string[]): Game {
  const g = Game.create({ seed: 7, decks: [blank, blank], rooms: [...open, ...QUIET].slice(0, 3) });
  g.s.rooms.forEach((r, i) => { r.open = i < open.length; });
  g.s.hour = 3;
  for (const p of g.s.players) { p.hand = []; p.deck = []; p.candles = 20; p.purse = 3; }
  return g;
}
const put = (g: Game, side: Side, id: string, room = 0): Card => g.summon(side, id, room)!;
const stock = (g: Game, side: Side, ...ids: string[]): Card[] => { const cs = ids.map((id) => g.make(side, id, false)); g.player(side).deck.push(...cs); return cs; };
function play(g: Game, side: Side, what: string | Card, room = 0): Card {
  const c = typeof what === 'string' ? g.give(side, what)! : what, plan: Intent[] = [{ type: 'play', uid: c.uid, room }];
  g.player(side).candles = 40;
  g.resolve(side === 0 ? [plan, []] : [[], plan]);
  expect(problems(g.s)).toEqual([]);
  return c;
}
const P = (id: string) => CARDS[id].power, C = (id: string) => CARDS[id].cost;
/** What a card in hand costs, and its lasting Power. */
const both = (g: Game, c: Card) => [g.costOf(c), g.raw(c)];

describe('Distort', () => {
  it('swaps Cost and Power with everything that changed them, and swaps them back', () => {
    const g = lab(), k = g.give(0, 'sun-king')!;
    const up = P('sun-king') + 1;
    g.buff(k, 1); g.recost(k, -1); expect(both(g, k)).toEqual([4, up]);
    g.distort(k); expect(both(g, k)).toEqual([up, 4]); expect(k.distorts).toBe(1);
    g.distort(k); expect(both(g, k)).toEqual([4, up]);
    expect(g.player(0).stats.distorts).toBe(2);
  });
  it('never makes a free card’s Power negative, nor a weak card’s Cost', () => {
    const g = lab(), a = g.give(0, 'milkmaid')!, hex = g.give(0, 'hex')!;
    g.recost(a, -4); g.distort(a); expect(both(g, a)).toEqual([1, 0]);
    g.distort(hex); expect(both(g, hex)).toEqual([0, 1]);
  });
  it('respects cards that can’t lose Power, and the Night Watch', () => {
    const g = lab(), rhino = put(g, 1, 'rhinoceros'), angel = put(g, 1, 'wounded-angel'), foe = put(g, 0, 'milkmaid');
    g.buff(rhino, 6); expect(g.distort(rhino, foe)).toBe(false); expect(g.raw(rhino)).toBe(P('rhinoceros') + 6);
    g.buff(angel, 5); g.distort(angel, foe); expect(g.raw(angel)).toBe(P('wounded-angel') + 5 + (P('wounded-angel') + 5 - C('wounded-angel')));
    const big = put(g, 1, 'medusa', 1); put(g, 1, 'night-watch', 1);
    expect(g.distort(big, foe)).toBe(false); expect(g.raw(big)).toBe(P('medusa'));
    expect(g.distort(big)).toBe(false); // not even its own side may weaken it
    const k = put(g, 1, 'sun-king'); expect(g.distort(k)).toBe(true); expect(g.raw(k)).toBe(5); // but this one gains by it
  });
  it('is forgotten when the card becomes another one, and copied with a copy', () => {
    const g = lab(), k = g.give(0, 'sun-king')!;
    g.distort(k); const copy = g.copyOf(k, 0); expect([copy.cost, g.raw(copy), copy.distorts]).toEqual([P('sun-king'), 5, 1]);
    g.transform(k, 'pig'); expect([k.cost, g.raw(k), k.distorts]).toEqual([C('pig'), P('pig'), 0]);
  });
  it('to a Cost below 0 counts as 0, for the Ragpicker and for Repaint', () => {
    const g = lab(), m = g.give(0, 'bewitched-man')!; g.distort(m); expect(g.price(m)).toBe(0);
    play(g, 0, 'ragpicker'); expect(g.player(0).discard).toContain(m); expect(g.player(0).hand.map((c) => c.cost)).toEqual([1]);
    const x = g.give(0, 'bewitched-man')!; g.distort(x); expect(g.repaint(x)).toBe(true); expect(x.cost).toBe(1);
  });
  it('leaves Sketches alone', () => { const g = lab(), s = g.give(0, 'melencolia')!; expect(g.distort(s)).toBe(false); expect(g.costOf(s)).toBe(1); });
});

describe('Caprichos', () => {
  it('are all by painters who worked in Spain, or came from there', () => {
    const spain = ['Francisco Goya', 'Diego Velázquez', 'El Greco', 'Bartolomé Esteban Murillo', 'Luis Meléndez', 'Juan Gris'];
    const cards = COLLECTION.filter((c) => c.tags.includes('Caprichos'));
    expect(cards.length).toBeGreaterThanOrEqual(12);
    for (const c of cards) expect(spain, c.id).toContain((credits as Record<string, { artist: string }>)[c.id].artist);
  });
  it('and every picture in the game may be shared anywhere, not just in the US', () => {
    for (const [id, c] of Object.entries(credits as Record<string, { licence: string }>)) expect(c.licence, id).toMatch(/^(Public domain|CC0|No restrictions|CC BY [\d.]+)$/);
  });
  it('and no painting is used for two cards, unless one of them steps out of the other’s picture', () => {
    const by = new Map<string, string[]>();
    for (const [id, c] of Object.entries(credits as Record<string, { source: string }>)) by.set(c.source, [...(by.get(c.source) ?? []), id].sort());
    expect([...by.values()].filter((ids) => ids.length > 1).sort()).toEqual([['cub', 'mother-bear'], ['fairy', 'fairy-court']]);
    // And every card and room has one.
    for (const c of COLLECTION) expect(credits, c.id).toHaveProperty([c.id]);
    for (const r of ROOM_LIST) expect(credits, r.id).toHaveProperty([`room.${r.id}`]);
  });
  it('the Blind Guitarist and the Burial of the Sardine bend the hand', () => {
    const g = lab(), k = g.give(0, 'sun-king')!, m = g.give(0, 'three-riders')!;
    play(g, 0, 'blind-guitarist'); expect(both(g, k)).toEqual([P('sun-king'), 5]); expect(both(g, m)).toEqual([5, 3]);
    // He bends only the weakest. The Sardine turns the Three Riders too, and leaves the Sun King as he is.
    play(g, 0, 'burial-of-the-sardine'); expect(both(g, k)).toEqual([P('sun-king'), 5]); expect(both(g, m)).toEqual([3, 5]);
  });
  it('the Sardine turns only what it helps, and only in your own hand', () => {
    const g = lab(), bread = g.give(0, 'figs-and-bread')!, hare = g.give(0, 'straw-manikin')!, even = g.give(0, 'night-vigil')!, [king, dragon] = stock(g, 0, 'sun-king', 'red-dragon'), e = g.give(1, 'figs-and-bread')!;
    play(g, 0, 'burial-of-the-sardine');
    expect([bread, hare, even, king, dragon, e].map((c) => c.distorts)).toEqual([1, 0, 0, 0, 0, 0]);
    expect(both(g, bread)).toEqual([1, 7]); expect(both(g, king)).toEqual([5, P('sun-king')]);
  });
  it('the Bewitched Man costs you 3 Power and hands you a strong demon', () => {
    const g = lab(), m = play(g, 0, 'bewitched-man'), [d] = g.player(0).hand;
    expect([m.room, g.raw(m), d.def, d.created, ...both(g, d)]).toEqual([0, -3, 'lamp-demon', true, 1, 6]);
    // Turned round, he's free and worth 1. The Sardine sees that, and leaves the demon as he is.
    const h = lab(), x = h.give(0, 'bewitched-man')!, y = h.give(0, 'lamp-demon')!; play(h, 0, 'burial-of-the-sardine');
    expect(both(h, x)).toEqual([0, 1]); expect(both(h, y)).toEqual([1, 6]);
  });
  it('the Fifth Seal bends what you draw, but not what you’re given', () => {
    const g = lab(); play(g, 0, 'fifth-seal');
    const [k] = stock(g, 0, 'sun-king'), given = g.give(0, 'three-riders')!;
    g.resolve([[], []]); expect(k.room).toBe(-1); expect(both(g, k)).toEqual([P('sun-king'), 5]); expect(both(g, given)).toEqual([5, 3]);
  });
  it('the Straw Manikin goes up and down, and Saturn eats him at either end', () => {
    const g = lab(), m = play(g, 0, 'straw-manikin'); expect([m.cost, g.raw(m)]).toEqual([P('straw-manikin'), C('straw-manikin')]);
    const s = play(g, 0, 'saturn'); expect(m.room).toBe(-1); expect(g.raw(s)).toBe(P('saturn') + P('straw-manikin'));
    const u = lab(), [y] = [u.give(0, 'straw-manikin')!], z = u.give(0, 'saturn')!; u.player(0).candles = 40;
    u.resolve([[{ type: 'play', uid: y.uid, room: 0 }, { type: 'play', uid: z.uid, room: 0 }], []]); expect(y.room).toBe(-1); expect(u.raw(z)).toBe(P('saturn') + P('straw-manikin'));
    const t = lab(), n = put(t, 0, 'straw-manikin'); t.resolve([[], []]); t.resolve([[], []]); expect(t.raw(n)).toBe(P('straw-manikin'));
  });
  it('the White Duchess takes a strong enemy to pieces', () => {
    const g = lab(), e = put(g, 1, 'milkmaid'); g.buff(e, 11); play(g, 0, 'white-duchess'); expect(g.raw(e)).toBe(1);
  });
  it('the Three Musicians play in every room, and the copies don’t bring more', () => {
    const g = lab('quiet-town', 'field-of-crows', 'lily-pond'), t = g.give(0, 'three-musicians')!; g.buff(t, 2); play(g, 0, t);
    expect([0, 1, 2].map((r) => g.at(r, 0).map((c) => [c.def, g.raw(c)]))).toEqual([0, 1, 2].map(() => [['three-musicians', P('three-musicians') + 2]])); expect(g.player(0).stats.unveils).toBe(1);
    // A full room gets none.
    const h = lab('quiet-town', 'field-of-crows', 'lily-pond'); while (h.hasSpace(1, 0)) put(h, 0, 'milkmaid', 1); play(h, 0, 'three-musicians'); expect(h.table(0).filter((c) => c.def === 'three-musicians')).toHaveLength(2);
  });
  it('the Two Women turn round every hour you hold them, and stop on the table', () => {
    const g = lab(), w = g.give(0, 'women-at-the-window')!;
    g.resolve([[], []]); expect(both(g, w)).toEqual([1, 5]);
    play(g, 0, w); expect(g.raw(w)).toBe(5); g.resolve([[], []]); expect(g.raw(w)).toBe(5);
  });
  it('the Boy in Red and Picasso reward it, and the World Upside Down does it', () => {
    const g = lab(), boy = put(g, 0, 'boy-in-red', 1), p = put(g, 0, 'picasso', 1), k = put(g, 0, 'sun-king');
    expect(g.parts(k)).toEqual([]);
    play(g, 0, 'upside-down'); expect(g.raw(k)).toBe(5 + 3); expect(g.power(boy)).toBe(P('boy-in-red') + 1);
    const late = play(g, 0, 'boy-in-red', 2); expect(g.power(late)).toBe(P('boy-in-red') + 1); expect(g.raw(late)).toBe(P('boy-in-red'));
    expect(g.parts(k)).toContainEqual({ n: 2, from: p });
  });
});

describe('New company', () => {
  it('the Red Dragon burns only your own side', () => {
    const g = lab(), a = put(g, 0, 'milkmaid'), e = put(g, 1, 'milkmaid'), d = play(g, 0, 'red-dragon');
    expect([a.room, e.room, g.raw(d)]).toEqual([-1, 0, P('red-dragon')]);
  });
  it('King Arthur wakes with 9 Power', () => { expect(P('king-arthur')).toBe(9); });
  it('the Four Seasons make 4-Cost cards cheaper for as long as they hang', () => {
    const g = lab(), a = g.give(0, 'medusa')!, b = g.give(0, 'milkmaid')!, e = g.give(1, 'medusa')!, four = put(g, 0, 'four-seasons');
    expect([a, b, e].map((x) => g.costOf(x))).toEqual([3, 1, 4]); expect(g.costOf(g.give(0, 'mad-meg')!)).toBe(3);
    put(g, 0, 'four-seasons', 1); expect(g.costOf(a)).toBe(2); g.destroy(four); expect(g.costOf(a)).toBe(3);
  });
  it('the Magpie counts cards that come from anywhere but the deck', () => {
    const g = lab(), m = put(g, 0, 'magpie'), a = put(g, 0, 'milkmaid'), n = () => g.raw(m) - P('magpie');
    g.give(0, 'goose'); expect(n()).toBe(1); g.returnToHand(a); expect(n()).toBe(2);
    stock(g, 0, 'fifer'); g.draw(0); expect(n()).toBe(2); g.give(1, 'goose'); expect(n()).toBe(2);
  });
  it('Elijah hands over to a 4-Cost card, and Alcestis brings him back', () => {
    const g = lab(), e = put(g, 0, 'elijah'), [heir] = stock(g, 0, 'alcestis', 'milkmaid');
    g.destroy(e); expect(heir.room).toBe(0);
    expect(e.room).toBe(0); // Alcestis steps out, and her Unveil fetches him straight back
    expect(problems(g.s)).toEqual([]);
    const h = lab(), alone = put(h, 0, 'elijah'); h.destroy(alone); expect(h.table(0)).toEqual([]);
  });
  it('Whistler’s Mother strengthens the leftmost card, makes it cheaper and copies it', () => {
    const g = lab(), a = g.give(0, 'medusa')!; g.give(0, 'milkmaid'); g.buff(a, 1);
    play(g, 0, 'whistlers-mother');
    const copy = g.player(0).hand.at(-1)!; expect([copy.def, ...both(g, copy)]).toEqual(['medusa', 3, P('medusa') + 3]); expect(both(g, a)).toEqual([3, P('medusa') + 3]);
  });
  it('everyone in the room counts for the Mona Lisa', () => {
    const g = lab(), m = put(g, 0, 'mona-lisa'); put(g, 0, 'milkmaid'); put(g, 1, 'milkmaid'); put(g, 1, 'fifer'); put(g, 1, 'fifer', 1);
    expect(g.power(m)).toBe(P('mona-lisa') + 3);
  });
  it('the Simoom leaves Rubble, and the King of Kings makes it worth something', () => {
    const g = lab(); put(g, 0, 'milkmaid'); put(g, 0, 'fifer'); play(g, 0, 'simoom');
    const r = g.player(0).hand.filter((c) => c.def === 'rubble'); expect(r.map((c) => both(g, c))).toEqual([[1, 4], [1, 4]]);
    play(g, 0, r[0], 1); const theirs = put(g, 1, 'rubble'); play(g, 0, 'king-of-kings', 2);
    expect([g.power(r[0]), g.power(theirs)]).toEqual([4 + 3, -1]);
  });
});
