import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { ROOM_LIST } from '../src/engine/rooms';
import { problems } from '../src/engine/trace';
import { type Card, type Intent, other, type Side } from '../src/engine/types';
import { playOut } from './play';

// The cards that got a new ability when the numbers came down, and everything that counts cards that are still face down.
const blank = STARTER_DECKS.find((d) => d.id === 'still-lifes')!.cards, QUIET = ['quiet-town', 'field-of-crows', 'lily-pond'];
function lab(...open: string[]): Game {
  const g = Game.create({ seed: 7, decks: [blank, blank], rooms: [...open, ...QUIET.filter((r) => !open.includes(r))].slice(0, 3) });
  g.s.rooms.forEach((r, i) => { r.open = i < open.length; }); g.s.hour = 3;
  for (const p of g.s.players) { p.hand = []; p.deck = []; p.candles = 40; p.purse = 3; }
  return g;
}
const put = (g: Game, side: Side, id: string, room = 0): Card => g.summon(side, id, room)!;
const hour = (g: Game, side: Side, plan: Intent[]) => { g.player(side).candles = 40; g.s.hour = 3; g.resolve(side ? [[], plan] : [plan, []]); expect(problems(g.s)).toEqual([]); };
function play(g: Game, side: Side, ...plays: [string | Card, number?][]): Card[] {
  const cards = plays.map(([what]) => (typeof what === 'string' ? g.give(side, what)! : what));
  hour(g, side, cards.map((c, i) => ({ type: 'play', uid: c.uid, room: plays[i][1] ?? 0 }))); return cards;
}
const touch = (g: Game, c: Card) => hour(g, c.owner, [{ type: 'touch', uid: c.uid }]);
const P = (id: string) => CARDS[id].power, C = (id: string) => CARDS[id].cost;
const kinds = (g: Game, c: string | Card, room = 0) => g.clashes(typeof c === 'string' ? g.make(0, c) : c, room).map((x) => x.what);

describe('the Prophecy of Fire', () => {
  /** The last hour, with the fire waiting in the first room for the other side's next card. */
  const lit = (...open: string[]) => { const g = lab(...open); play(g, 0, ['prophecy-fire']); while (g.s.hour < 6) g.resolve([[], []]); return g; };
  const next = (g: Game, side: Side, ...plays: [string, number][]) => { const cs = plays.map(([id]) => g.give(side, id)!), plan: Intent[] = cs.map((c, i) => ({ type: 'play', uid: c.uid, room: plays[i][1] })); g.player(side).candles = 40; g.resolve(side ? [[], plan] : [plan, []]); expect(problems(g.s)).toEqual([]); return cs; };
  it('destroys the first card the other side plays there in the last hour, once its Unveil has happened', () => {
    const g = lit(), held = g.give(1, 'medusa')!, here = put(g, 1, 'milkmaid'), was = g.raw(held);
    const [a, b] = next(g, 1, ['milkmaid', 0], ['milkmaid', 0]);
    expect([a.room, b.room, here.room]).toEqual([-1, 0, 0]); expect(g.player(1).destroyed).toEqual([a]); expect(g.raw(held)).toBeGreaterThan(was); expect(g.s.rooms[0].snares).toEqual([]);
  });
  it('leaves your own cards, Sketches, other rooms and cards that weren’t played alone', () => {
    const g = lit(); g.arrive(1, 'goose', 0); const [own] = next(g.clone(), 0, ['milkmaid', 0]); expect(own.room).toBe(0);
    const [, away, late] = next(g, 1, ['call-the-hounds', 0], ['milkmaid', 1], ['old-shoes', 0]); expect([away.room, late.room]).toEqual([1, -1]); expect(g.at(0, 1).map((c) => c.def)).toEqual(['goose']);
  });
  it('waits until the last hour, and starts at once if it’s played in it', () => {
    const g = lab(); play(g, 0, ['prophecy-fire']); expect(kinds2(g, 1, 'milkmaid')).toEqual([]); expect(next(g, 1, ['milkmaid', 0])[0].room).toBe(0); expect(g.s.rooms[0].snares).toHaveLength(1);
    for (const first of [0, 1] as Side[]) {
      const h = lab(); h.s.hour = 6; h.s.first = first; const c = h.give(0, 'prophecy-fire')!, m = h.give(1, 'milkmaid')!; h.player(0).candles = h.player(1).candles = 9;
      h.resolve([[{ type: 'play', uid: c.uid, room: 0 }], [{ type: 'play', uid: m.uid, room: 0 }]]); expect(m.room, `side ${first} reveals first`).toBe(first ? 0 : -1);
    }
  });
  const kinds2 = (g: Game, side: Side, id: string, room = 0) => g.clashes(g.make(side, id), room).map((x) => x.what);
  it('is said before you play a card there, for as long as it’s true', () => {
    const g = lit(), v = new Game(g.viewFor(1)); expect([kinds2(v, 1, 'milkmaid'), kinds2(v, 1, 'milkmaid', 1), kinds2(v, 0, 'milkmaid'), kinds2(v, 1, 'piece-of-turf')]).toEqual([['doom'], [], [], []]);
    expect(v.clashes(v.make(1, 'milkmaid'), 0)[0].text).toContain('Prophecy of Fire');
    const a = g.give(1, 'milkmaid')!, b = g.give(1, 'milkmaid')!; expect(g.stage(1, { type: 'play', uid: a.uid, room: 0 })).toBe(true); expect([g.clashes(a, 0).length, g.clashes(b, 0).length]).toEqual([1, 0]);
    for (const id of Object.values(CARDS).filter((c) => c.steady).map((c) => c.id)) expect(kinds2(v, 1, id), id).toEqual([]);
  });
  it('is stopped by whatever keeps cards from being destroyed, and spent on that one', () => {
    const g = lit(); put(g, 1, 'saint-florian'); expect(kinds2(g, 1, 'milkmaid')).toEqual([]); const [a] = next(g, 1, ['milkmaid', 0]); expect(a.room).toBe(0); expect(g.s.rooms[0].snares).toEqual([]);
  });
  it('doesn’t reach a card that was played earlier and stayed face down', () => {
    const g = lab(); play(g, 0, ['prophecy-fire']); g.s.veil = { hour: 4, by: 0 }; expect(kinds2(g, 1, 'milkmaid')).toEqual(['veil']); const [a] = next(g, 1, ['milkmaid', 0]); expect([a.room, a.veiled]).toEqual([0, true]);
    while (!g.s.result) g.resolve([[], []]); expect([a.room, a.revealed]).toEqual([0, true]);
  });
});

describe('the Sketches that changed', () => {
  it('A Piece of Turf gets cheaper for every card with no abilities, on both sides', () => {
    const g = lab(), t = g.give(0, 'piece-of-turf')!, cost = () => g.costOf(t); expect(cost()).toBe(6);
    const shoes = put(g, 0, 'old-shoes'); put(g, 1, 'goose', 2); put(g, 0, 'milkmaid', 1); expect(cost()).toBe(2); expect(g.costOf(g.make(1, 'piece-of-turf'))).toBe(2);
    const m = put(g, 1, 'medusa', 1); expect(cost()).toBe(2); g.petrify(m); expect(cost()).toBe(0); put(g, 1, 'old-shoes', 1); expect(cost()).toBe(0);
    play(g, 0, [t]); expect(g.raw(shoes)).toBe(P('old-shoes') + 2); expect(g.table(1).every((c) => c.mod === 0)).toBe(true);
  });
  it('the Last Sword takes nothing when your card can’t be destroyed, and says so before', () => {
    const g = lab(), a = put(g, 0, 'medusa'), e = put(g, 1, 'red-dragon'); put(g, 0, 'saint-florian'); expect(kinds(g, 'last-sword')).toEqual(['spared']); play(g, 0, ['last-sword']); expect([a.room, e.mod]).toEqual([0, 0]);
    // A card below 0 has no Power to pass on.
    const h = lab(), low = put(h, 0, 'milkmaid'), f = put(h, 1, 'medusa'); h.buff(low, -4); play(h, 0, ['last-sword']); expect([low.room, f.mod]).toEqual([-1, 0]);
  });
  it('Calavera brings back a random lost card, if there’s space', () => {
    const met = new Set<string>();
    for (let seed = 1; seed < 30; seed++) { const g = lab(); g.s.rng = seed * 7919; for (const id of ['old-shoes', 'medusa']) g.destroy(put(g, 0, id, 1)); g.discard(g.give(0, 'goose')); play(g, 0, ['calavera']); const [c, ...more] = g.at(0, 0); expect(more).toEqual([]); expect(c.risen).toBe(true); met.add(c.def); }
    expect([...met].sort()).toEqual(['goose', 'medusa', 'old-shoes']);
    const g = lab(), look = () => CARDS.calavera.outlook!(g, g.make(0, 'calavera'), 0)!; expect(look()).toMatchObject({ good: false }); g.destroy(put(g, 0, 'medusa', 1)); expect(look()).toMatchObject({ good: true });
    for (let i = 0; i < 4; i++) put(g, 0, 'goose'); expect(look().text).toMatch(/No space/); play(g, 0, ['calavera']); expect(g.player(0).destroyed).toHaveLength(1);
  });
  it('the Study of Two Hands readies one used Touch, in its own room', () => {
    const g = lab(), [a, b, away] = [0, 0, 1].map((r) => put(g, 0, 'young-listener', r)), fresh = put(g, 0, 'spanish-singer'); for (const c of [a, b, away]) c.touched = true;
    play(g, 0, ['praying-hands']); expect([a, b].filter((c) => c.touched)).toHaveLength(1); expect([away.touched, fresh.touched]).toEqual([true, false]); expect(g.table(0).every((c) => c.mod === 0)).toBe(true);
  });
  it('the Great Sphere is for the leftmost card, and only takes candles off a Sketch', () => {
    const g = lab(), [a, b] = ['old-shoes', 'red-dragon'].map((id) => g.give(0, id)!); play(g, 0, ['cenotaph']); expect([a, b].map((c) => [c.mod, c.costMod])).toEqual([[2, -1], [0, 0]]);
    const h = lab(), s = h.give(0, 'sleep-of-reason')!, c = h.give(0, 'old-shoes')!; play(h, 0, ['cenotaph']); expect([h.costOf(s), h.raw(s), c.mod]).toEqual([1, 0, 0]); play(lab(), 0, ['cenotaph']);
  });
  it('the World Upside Down only swaps the numbers', () => { const g = lab(), c = put(g, 0, 'old-shoes'); play(g, 0, ['upside-down']); expect([c.cost, g.raw(c)]).toEqual([P('old-shoes'), C('old-shoes')]); });
});

it('the Reverend on Ice moves once, and again after he’s been home', () => {
  const g = lab(), r = put(g, 0, 'reverend-on-ice'), go = (room: number) => hour(g, 0, [{ type: 'move', uid: r.uid, room }]); expect(g.canMoveAtAll(r)).toBe(true); go(1); expect(r.room).toBe(1);
  expect(g.canMoveAtAll(r)).toBe(false); go(2); expect(r.room).toBe(1); g.returnToHand(r); play(g, 0, [r]); expect(g.canMoveAtAll(r)).toBe(true);
});

describe('the Bonfire King', () => {
  it('burns the next card after its Unveil, wherever it is, and gains its Power', () => {
    const g = lab(), k = put(g, 0, 'bonfire-king'); touch(g, k); expect(g.raw(k)).toBe(P('bonfire-king'));
    const [s] = play(g, 0, ['piece-of-turf', 1]); expect(g.player(0).banished).toEqual([s]); // Sketches don't count
    const [c, after] = play(g, 0, ['goose-girl', 1], ['old-shoes', 1]);
    expect([c.room, after.room, g.raw(k)]).toEqual([-1, 1, P('bonfire-king') + P('goose-girl')]); expect(g.table(0).filter((x) => x.def === 'goose')).toHaveLength(1);
  });
  it('works in the hour you touch him, on what is played after that', () => {
    const g = lab(), k = put(g, 0, 'bonfire-king'), [a, b] = [g.give(0, 'old-shoes')!, g.give(0, 'lemons-and-rose')!];
    hour(g, 0, [{ type: 'play', uid: a.uid, room: 0 }, { type: 'touch', uid: k.uid }, { type: 'play', uid: b.uid, room: 0 }]);
    expect([k.touched, g.raw(k)].concat(a.room, b.room)).toEqual([true, P('bonfire-king') + P('lemons-and-rose'), 0, -1]);
  });
  it('gains nothing from a card that can’t be destroyed, and his promise is spent', () => {
    const g = lab(), k = put(g, 0, 'bonfire-king'); touch(g, k); put(g, 0, 'saint-florian', 1); const [c] = play(g, 0, ['old-shoes', 1]); expect([c.room, g.raw(k)]).toEqual([1, P('bonfire-king')]);
    const [d] = play(g, 0, ['old-shoes']); expect(d.room).toBe(0);
  });
  it('burns it even if he has gone himself by then', () => { const g = lab(), k = put(g, 0, 'bonfire-king'); touch(g, k); g.destroy(k); const [c] = play(g, 0, ['old-shoes']); expect(c.room).toBe(-1); });
  it('sends Koschei home twice as strong', () => {
    const g = lab(), k = put(g, 0, 'bonfire-king'); touch(g, k); const [c] = play(g, 0, ['koschei']);
    expect(g.player(0).hand).toContain(c); expect(g.raw(c)).toBe(2 * P('koschei')); expect(g.raw(k)).toBe(P('bonfire-king') + P('koschei'));
  });
  it('warns you while you hold the next card, and the one after that is safe', () => {
    const g = lab(), k = put(g, 0, 'bonfire-king'), a = g.give(0, 'old-shoes')!, b = g.give(0, 'old-shoes')!; expect(kinds(g, a)).toEqual([]);
    expect(g.stage(0, { type: 'touch', uid: k.uid })).toBe(true); expect(kinds(g, a)).toEqual(['doom']); expect(g.clashes(a, 0)[0].by).toBe(k.uid); expect(kinds(g, 'piece-of-turf')).toEqual([]);
    expect(g.stage(0, { type: 'play', uid: a.uid, room: 0 })).toBe(true); expect(kinds(g, a, 0)).toEqual(['doom']); expect(kinds(g, b)).toEqual([]);
    const h = lab(), l = put(h, 0, 'bonfire-king'); touch(h, l); expect(kinds(h, 'old-shoes')).toEqual(['doom']); expect(l.mark).toBeTruthy(); put(h, 0, 'night-watch', 1); expect(kinds(h, 'old-shoes')).toEqual([]);
    play(h, 0, ['old-shoes']); expect(l.mark).toBeFalsy();
  });
});

describe('Pandora', () => {
  it('plays three Sketches, none of which destroys a card of yours', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      const g = lab('quiet-town'); g.s.rng = seed * 7919; const mine = [put(g, 0, 'old-shoes'), put(g, 0, 'milkmaid'), put(g, 0, 'lemons-and-rose', 1)], luke = put(g, 0, 'saint-luke', 1); put(g, 1, 'medusa'); put(g, 1, 'milkmaid'); g.give(0, 'old-shoes');
      const played = g.player(0).stats.sketches; play(g, 0, ['pandora']);
      expect(g.player(0).stats.destroyed, `seed ${seed}`).toBe(0); expect(mine.every((c) => !g.player(0).destroyed.includes(c))).toBe(true);
      expect(g.player(0).stats.sketches - played).toBeGreaterThanOrEqual(3); expect(g.player(0).banished.length).toBeGreaterThanOrEqual(3); expect(luke.mod).toBeGreaterThanOrEqual(6); g.player(0).banished.forEach((c) => seen.add(c.def));
      expect(g.s.rooms.every((r) => r.sketches.flat().length === 0)).toBe(true);
    }
    expect(seen.size).toBeGreaterThan(15);
  });
  it('looks after your cards in every room, for that hour only', () => {
    const g = lab(), a = put(g, 0, 'old-shoes', 1), p = put(g, 0, 'pandora'); g.shelter(p); expect([g.destroy(a), g.destroy(p), g.destroy(put(g, 1, 'old-shoes'))]).toEqual([false, false, true]); g.s.hour++; expect(g.destroy(a)).toBe(true);
  });
});

describe('the Conjurer', () => {
  const deal = (mine: string[], theirs: string[]) => { const g = lab(); for (const id of theirs) g.give(1, id); g.player(0).deck = mine.map((id) => g.make(0, id)); return g; };
  it('takes the text of their dearest card when you draw him, and keeps his own Cost and Power', () => {
    const g = deal(['conjurer'], ['milkmaid', 'medusa', 'great-bouquet', 'piece-of-turf']), c = g.draw(0)!;
    // The Bouquet costs more, but there’s nothing on it to copy.
    expect([c.dream, g.def(c).unveil, g.costOf(c), g.raw(c)]).toEqual(['medusa', CARDS.medusa.unveil, C('conjurer'), P('conjurer')]);
    const e = put(g, 1, 'golden-helmet'); play(g, 0, [c]); expect(e.stone).toBe(true);
  });
  it('has nothing to learn from an empty hand, and learns only when he’s drawn', () => { const g = deal(['conjurer'], []); expect(g.draw(0)!.dream).toBe(''); g.give(1, 'medusa'); expect(g.give(0, 'conjurer')!.dream).toBe(''); });
  it('learns in the opening hand too, once both hands are dealt', () => {
    const deck = ['conjurer', ...blank.slice(1)], g = Game.create({ seed: 5, stacked: true, decks: [deck, ['old-shoes', 'medusa', 'milkmaid', 'goose-girl', ...blank.slice(4)]] });
    expect(g.player(0).hand.find((c) => c.def === 'conjurer')!.dream).toBe('medusa');
  });
  it('isn’t given away to the other side', () => {
    const g = deal(['conjurer'], ['medusa']); g.draw(0); expect(g.viewFor(1).players[0].hand.map((c) => [c.def, c.dream])).toEqual([['hidden', '']]);
  });
  it('sees no more than the other player when both of you draw one', () => {
    const g = lab(); g.player(0).deck = [g.make(0, 'conjurer')]; g.player(1).deck = [g.make(1, 'medusa')]; g.resolve([[], []]); expect(g.player(0).hand[0].dream).toBe('medusa');
    const h = lab(); h.player(1).deck = [h.make(1, 'conjurer')]; h.player(0).deck = [h.make(0, 'medusa')]; h.resolve([[], []]); expect(h.player(1).hand[0].dream).toBe('medusa');
  });
});

describe('copies', () => {
  it('the Ape Forger makes a 1/1 of the dearest card in their deck', () => {
    const g = lab(); g.player(1).deck = ['old-shoes', 'milkmaid', 'great-bouquet', 'medusa'].map((id) => g.make(1, id)); play(g, 0, ['ape-forger']);
    const [c] = g.player(0).hand; expect([c.def, g.costOf(c), g.raw(c), c.home]).toEqual(['great-bouquet', 1, 1, null]); g.buff(c, 2); expect(g.raw(c)).toBe(3); expect(g.player(1).deck).toHaveLength(3);
    g.distort(c); expect([g.costOf(c), g.raw(c)]).toEqual([3, 1]);
  });
  it('the Copyist copies the last other card you played, wherever it is now, and no Sketch', () => {
    const g = lab(); play(g, 0, ['medusa', 1], ['milkmaid', 2]); g.destroy(g.table(0).find((c) => c.def === 'milkmaid')!); play(g, 0, ['piece-of-turf', 1]); play(g, 0, ['copyist']);
    expect(g.player(0).hand.map((c) => [c.def, g.costOf(c)])).toEqual([['milkmaid', C('milkmaid')]]);
    const h = lab(); play(h, 0, ['copyist']); expect(h.player(0).hand).toEqual([]);
  });
  it('and says which one that is, cards still face down included', () => {
    const g = lab(), a = g.give(0, 'medusa')!, c = g.give(0, 'copyist')!, ask = () => CARDS.copyist.outlook!(g, c, 0);
    expect(ask()).toEqual({ text: 'You haven’t played another card yet' }); g.stage(0, { type: 'play', uid: a.uid, room: 1 }); expect(ask()).toEqual({ text: 'Would copy The Gorgon', good: true });
  });
});

describe('reworked abilities', () => {
  it('the Gale Maiden pulls a cheap enemy card out of another room', () => {
    const g = lab(), near = put(g, 1, 'milkmaid'), dear = put(g, 1, 'medusa', 1), cheap = put(g, 1, 'lemons-and-rose', 2), own = put(g, 0, 'milkmaid', 1); play(g, 0, ['gale-maiden']);
    expect([near, dear, cheap, own].map((c) => c.room)).toEqual([0, 1, 0, 1]);
  });
  it('the Crying Spider goes once its own side is full', () => {
    const g = lab(); play(g, 0, ['smiling-spider']); const s = g.at(0, 1)[0]; expect([s.def, g.raw(s)]).toEqual(['crying-spider', -2]);
    for (let i = 0; i < 4; i++) g.summon(0, 'old-shoes', 0); g.resolve([[], []]); expect(s.room).toBe(0); // your side being full is nothing to her
    for (let i = 0; i < 3; i++) put(g, 1, 'old-shoes'); g.resolve([[], []]); expect(s.room).toBe(-1); expect(g.at(0, 1)).toHaveLength(3);
  });
  it('the Pearl pays at the start of an hour you’re winning her room', () => {
    const g = lab(); put(g, 0, 'pearl'); const a = g.give(0, 'milkmaid')!; g.resolve([[], []]); expect(a.mod).toBe(1); put(g, 1, 'medusa'); g.resolve([[], []]); expect(a.mod).toBe(1);
  });
  it('the Sirens wait for a 6-Cost card, whatever you paid for it', () => {
    const g = lab(), s = put(g, 0, 'siren-flock'), foes = [put(g, 1, 'medusa', 1), put(g, 1, 'milkmaid', 1), put(g, 1, 'old-shoes', 2)]; play(g, 0, ['medusa', 2]); expect(s.done).toBe(false);
    const c = g.give(0, 'cloud-dragon')!; c.costMod = -5; play(g, 0, [c, 1]); expect(s.done).toBe(true); expect(foes.map((x) => x.room)).toEqual([0, 1, 0]);
  });
  it('the Labours want three different Costs', () => { const g = lab(), h = put(g, 0, 'hercules'); play(g, 0, ['old-shoes', 1], ['milkmaid', 1], ['lemons-and-rose', 1]); expect(h.done).toBe(false); play(g, 0, ['hanging-quince', 2]); expect([h.done, g.raw(h)]).toEqual([true, P('hercules') + 10]); });
  it('the Firebird counts every candle above the hour', () => { const g = lab(), f = put(g, 0, 'firebird'); g.candles(0, 3); g.resolve([[], []]); expect(g.raw(f)).toBe(P('firebird') + 3); g.resolve([[], []]); expect(g.raw(f)).toBe(P('firebird') + 3); });
  it('repeating Sketches and repeating Unveils stop each other in time', () => {
    for (let seed = 1; seed <= 25; seed++) { const g = lab(); g.s.rng = seed; put(g, 0, 'royal-conjurer'); play(g, 0, ['the-scream'], ['the-scream']); play(g, 0, ['royal-conjurer'], ['the-scream']); expect(g.player(0).banished.length).toBeLessThan(200); }
  });
});

describe('cards that are still face down', () => {
  it('count for the Street Urchin, the Mona Lisa, the Drowning Dog and everyone else who counts a room', () => {
    // The Urchin is turned over first, with two cards beside it that nobody has seen yet.
    const g = lab(), [u] = play(g, 0, ['street-urchin'], ['old-shoes'], ['old-shoes'], ['old-shoes', 1]); expect(g.raw(u)).toBe(P('street-urchin') + 2);
    const h = lab(), m = put(h, 0, 'mona-lisa'), dog = put(h, 0, 'drowning-dog'), n = put(h, 0, 'narcissus', 1), was = [m, dog, n].map((c) => h.power(c));
    for (const [side, r] of [[0, 0], [1, 0], [0, 1]] as const) { const c = put(h, side, 'old-shoes', r); c.revealed = false; }
    expect([m, dog, n].map((c, i) => h.power(c) - was[i])).toEqual([2, -2, -P('narcissus')]);
  });
  it('count for those who look at the whole table, and for rooms', () => {
    const g = lab(), t = put(g, 0, 'old-troll'), was = g.power(t); const c = put(g, 0, 'old-shoes', 1), seen = g.power(t); c.revealed = false; expect(g.power(t)).toBe(seen); expect(seen).toBeGreaterThanOrEqual(was);
    for (const id of ['sea-of-ice', 'moonlit-river', 'ramsgate-sands']) { const h = lab(id), a = put(h, 0, 'old-shoes'), b = put(h, 0, 'old-shoes'), on = [h.power(a), h.total(0, 0), h.total(0, 1)]; b.revealed = false; expect([h.power(a), h.total(0, 0) + h.power(b), h.total(0, 1)].slice(0, 1), id).toEqual(on.slice(0, 1)); expect(h.total(0, 1), id).toBe(on[2]); }
  });
  it('tell nobody more than where they are', () => {
    const g = lab(), c = g.give(1, 'medusa')!; put(g, 0, 'mona-lisa'); g.stage(1, { type: 'play', uid: c.uid, room: 0 });
    const v = new Game(g.viewFor(0)); expect(v.at(0, 1)).toEqual([]); expect(v.s.rooms[0].cards[1][0]).toMatchObject({ def: 'hidden', revealed: false }); expect(v.count(0)).toBe(2);
  });
});

it('the new cards hold together in whole matches, in any company', () => {
  const NEW = ['bonfire-king', 'pandora', 'conjurer', 'ape-forger', 'copyist', 'gale-maiden', 'smiling-spider', 'royal-conjurer', 'music-master', 'second', 'jacob', 'skeleton-painter', 'pearl', 'siren-flock', 'the-scream', 'galatea', 'anatomist', 'gravedigger', 'saturn', 'proportions', 'abduction', 'calavera', 'last-sword', 'sibyl', 'piece-of-turf', 'praying-hands', 'cenotaph', 'black-cat', 'old-shoes', 'reverend-on-ice'];
  for (let i = 0; i < 60; i++) {
    const g0 = Game.create({ seed: 300 + i, decks: [blank, blank] }), deck = () => g0.shuffle(NEW.slice()).slice(0, 12), rooms = g0.shuffle(ROOM_LIST.map((r) => r.id)).slice(0, 3);
    playOut(300 + i, [deck(), deck()], 'visitor', { rooms, check: (g) => { expect(problems(g.s), `match ${i}`).toEqual([]); for (const s of [0, 1] as Side[]) for (const c of g.table()) expect(new Game(g.viewFor(s)).power(new Game(g.viewFor(s)).find(c.uid)!), `match ${i}, seat ${other(s)}`).toBe(g.power(c)); } });
  }
}, 60_000);

it('a Sketch that another card plays is told as played, not as used again', () => {
  const g = lab(); play(g, 0, ['piece-of-turf']); g.recording = true; const [k] = play(g, 0, ['royal-conjurer']);
  const used = g.takeEvents().filter((e) => e.t === 'sketch'); expect(used).toHaveLength(1); expect(used[0].src).toBe(used[0].uid); expect(used[0].src).not.toBe(k.uid);
});
