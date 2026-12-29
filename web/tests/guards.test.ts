import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { problems } from '../src/engine/trace';
import type { Card, Intent, Side } from '../src/engine/types';

// The cards that keep others safe, the ones that answer a loss, and Silence reaching a card before it's turned over.
const blank = STARTER_DECKS.find((d) => d.id === 'still-lifes')!.cards, QUIET = ['quiet-town', 'field-of-crows', 'lily-pond'];
function lab(...open: string[]): Game {
  const g = Game.create({ seed: 7, decks: [blank, blank], rooms: [...open, ...QUIET.filter((r) => !open.includes(r))].slice(0, 3) });
  g.s.rooms.forEach((r, i) => { r.open = i < open.length; }); g.s.hour = 3;
  for (const p of g.s.players) { p.hand = []; p.deck = []; p.candles = 40; p.purse = 3; }
  return g;
}
const put = (g: Game, side: Side, id: string, room = 0): Card => g.summon(side, id, room)!;
/** Play cards in one hour, in this order. */
function play(g: Game, side: Side, ...plays: [string | Card, number?][]): Card[] {
  const cards = plays.map(([what]) => (typeof what === 'string' ? g.give(side, what)! : what)), plan: Intent[] = cards.map((c, i) => ({ type: 'play', uid: c.uid, room: plays[i][1] ?? 0 }));
  g.player(side).candles = 40; g.s.hour = 3; g.resolve(side ? [[], plan] : [plan, []]); expect(problems(g.s)).toEqual([]); return cards;
}
const P = (id: string) => CARDS[id].power;
const kinds = (g: Game, id: string, room = 0) => g.clashes(g.make(0, id), room).map((x) => x.what);

describe('Saint Florian', () => {
  it('keeps every card in his room from being destroyed, on both sides, whoever tries', () => {
    const g = lab(), a = put(g, 0, 'milkmaid'), e = put(g, 1, 'milkmaid'), away = put(g, 0, 'milkmaid', 1), f = put(g, 0, 'saint-florian');
    expect([a, e, f].map((c) => g.destroy(c))).toEqual([false, false, false]); expect(g.destroy(away)).toBe(true);
    const [d] = play(g, 0, ['red-dragon']); expect([a.room, f.room, d.room]).toEqual([0, 0, 0]);
    // Everything else still happens to them.
    g.buff(a, -1); expect(a.mod).toBe(-1); expect(g.move(e, 1)).toBe(true); expect(g.destroy(e)).toBe(true);
    f.snuffed = true; expect(g.destroy(a)).toBe(true);
  });
  it('is said before you play a card there that would destroy your own', () => {
    const g = lab(); expect(kinds(g, 'flea-wraith')).toEqual([]); put(g, 1, 'saint-florian'); expect([kinds(g, 'flea-wraith'), kinds(g, 'flea-wraith', 1), kinds(g, 'ferryman')]).toEqual([['spared'], [], []]);
  });
  it('stops a room that destroys too', () => {
    const doomed = (florian: boolean) => { const g = lab('last-day'); g.s.hour = 4; const a = put(g, 0, 'milkmaid'), f = florian ? put(g, 0, 'saint-florian') : null; put(g, 1, 'red-dragon'); g.resolve([[], []]); return [a.room, f?.room]; };
    expect(doomed(false)).toEqual([-1, undefined]); expect(doomed(true)).toEqual([0, 0]);
  });
});

describe('the Night Watch', () => {
  it('brings your weakened cards back to their printed Power as an hour starts, in every room, and leaves the rest', () => {
    const g = lab(), low = put(g, 0, 'milkmaid'), far = put(g, 0, 'medusa', 1), weak = put(g, 0, 'medusa', 2), foe = put(g, 1, 'milkmaid'), watch = put(g, 0, 'night-watch', 2), grown = put(g, 0, 'milkmaid', 1); g.buff(grown, 2);
    g.buff(low, -P('milkmaid') - 2); g.buff(far, -P('medusa') - 1); g.buff(weak, -1); g.buff(foe, -P('milkmaid') - 2); g.buff(watch, -P('night-watch') - 1); g.resolve([[], []]);
    expect([low, far, weak, foe, watch, grown].map((c) => g.raw(c) - P(c.def))).toEqual([0, 0, 0, -P('milkmaid') - 2, 0, 2]);
  });
  it('leaves a card alone that has a number below 0 printed on it, unless it has fallen further', () => {
    const g = lab(), up = put(g, 0, 'bewitched-man'), down = put(g, 0, 'bewitched-man', 1); put(g, 0, 'night-watch', 2); g.buff(up, 1); g.buff(down, -2); g.resolve([[], []]);
    expect([g.raw(up), g.raw(down)]).toEqual([P('bewitched-man') + 1, P('bewitched-man')]);
  });
});

describe('the Gilder', () => {
  it('adds 1 Power to each card that costs 4 or more and takes 1 off another', () => {
    const g = lab(); put(g, 0, 'gilder', 1); const held = g.give(0, 'medusa')!;
    const [big] = play(g, 0, ['red-dragon']); expect([g.raw(big), g.costOf(held)]).toEqual([P('red-dragon') + 1, CARDS.medusa.cost - 1]);
    const [small] = play(g, 0, ['milkmaid', 1]); expect([g.raw(small) - P('milkmaid'), g.costOf(held)]).toEqual([0, CARDS.medusa.cost - 1]);
    // The other side's cards mean nothing to him, and neither does one that's put there by an ability.
    play(g, 1, ['red-dragon', 2]); g.arrive(0, 'medusa', 2); expect(g.costOf(held)).toBe(CARDS.medusa.cost - 1);
    const h = lab(); put(h, 0, 'gilder', 1); const free = h.give(0, 'milkmaid')!; free.costMod = -1; play(h, 0, ['medusa']); expect(h.costOf(free)).toBe(0); expect(free.costMod).toBe(-1);
  });
});

describe('Silence', () => {
  it('reaches the card before it’s turned over', () => {
    const g = lab(); g.recording = true; const [, m] = play(g, 0, ['silence'], ['lacemaker', 1]), seen = g.events.filter((e) => e.uid === m.uid && ['stone', 'reveal'].includes(e.t));
    expect(seen.map((e) => e.t)).toEqual(['stone', 'reveal']);
    expect(seen.map((e) => { const c = new Game(e.snap).find(m.uid)!; return [c.revealed, c.stone]; })).toEqual([[false, true], [true, true]]);
    // The other side sees that something was silenced, and not what.
    const v = new Game(new Game(seen[0].snap).viewFor(1)).find(m.uid)!; expect([v.def, v.stone]).toEqual(['hidden', false]);
  });
  it('so an On Display ability never works for a moment, and one that needs no Unveil is stopped too', () => {
    const g = lab(); g.recording = true; const a = put(g, 0, 'milkmaid', 1); play(g, 0, ['silence'], ['lacemaker', 1]);
    expect(g.events.every((e) => { const x = new Game(e.snap), c = x.find(a.uid)!; return x.power(c) === x.raw(c); })).toBe(true);
  });
  it('is spent on a card without abilities, and says nothing about it', () => {
    const g = lab(); g.recording = true; const [s, m, n] = play(g, 0, ['silence'], ['old-shoes', 1], ['lacemaker', 1]);
    expect([s.mark, m.stone, n.stone]).toEqual([0, false, false]); expect(g.events.some((e) => e.t === 'stone')).toBe(false);
  });
});
