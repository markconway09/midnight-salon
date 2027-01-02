import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { problems } from '../src/engine/trace';
import type { Card, Intent, Side } from '../src/engine/types';

const blank = STARTER_DECKS[3].cards, PLAIN = ['field-of-crows', 'lily-pond', 'quiet-town'];
/** A match with dark rooms, empty hands and decks. */
function lab(hour = 2): Game {
  const g = Game.create({ seed: 5, decks: [blank, blank], rooms: PLAIN }, true);
  for (const r of g.s.rooms) r.open = false;
  for (const p of g.s.players) { p.hand = []; p.deck = []; }
  g.s.hour = hour; g.takeEvents();
  return g;
}
const put = (g: Game, side: Side, id: string, room = 0, power?: number): Card => { const c = g.summon(side, id, room)!; if (power !== undefined) c.mod = power - c.base; return c; };
const play = (g: Game, side: Side, ...ids: (string | [string, number])[]): Card[] => {
  const cards = ids.map((x) => g.give(side, typeof x === 'string' ? x : x[0])!), plan = cards.map((c, i): Intent => ({ type: 'play', uid: c.uid, room: typeof ids[i] === 'string' ? 0 : ids[i][1] as number }));
  for (const p of g.s.players) p.candles = 30;
  g.resolve(side === 0 ? [plan, []] : [[], plan]);
  expect(problems(g.s)).toEqual([]);
  // The same uid is another object once a match has been copied, but here it never is.
  return cards;
};
const went = (g: Game) => g.takeEvents().filter((e) => e.t === 'trap').length;
const down = (c: Card) => c.veiled && !c.revealed;

describe('Traps', () => {
  it('are laid face down, work from the next hour, and go off once', () => {
    const g = lab(), [swan] = play(g, 0, 'wrestlers');
    expect(down(swan)).toBe(true); expect(g.total(0, 0)).toBe(0); expect(g.count(0, 0)).toBe(1);
    const [x] = play(g, 1, 'old-shoes');
    expect(swan.revealed).toBe(true); expect(x.room).not.toBe(0); expect(went(g)).toBe(1);
    play(g, 1, 'old-shoes'); expect(went(g)).toBe(0);
  });
  it('don’t go off in the hour they’re played in', () => {
    const g = lab(); g.s.first = 0;
    const a = g.give(0, 'bird-trap')!, b = g.give(1, 'old-shoes')!; for (const p of g.s.players) p.candles = 30;
    g.resolve([[{ type: 'play', uid: a.uid, room: 0 }], [{ type: 'play', uid: b.uid, room: 0 }]]);
    expect(down(a)).toBe(true); expect(b.room).toBe(0);
  });
  it('look just like a card the Veiled Lady keeps face down', () => {
    const see = (id: string) => { const g = lab(); put(g, 1, 'velata'); g.s.nextUid = 500; play(g, 1, id); return JSON.stringify([g.viewFor(0).rooms, g.viewFor(0).held, g.takeEvents().filter((e) => e.t === 'veil').map((e) => [e.src, e.uid, e.room, e.side]), g.viewFor(0).players[1]]); };
    expect(see('delilah')).toBe(see('judith'));
  });
  it('and other face-down cards can’t be touched', () => {
    const g = lab(), [t] = play(g, 0, 'bird-trap'), e = put(g, 1, 'old-shoes');
    expect(g.destroy(t, e)).toBe(false); expect(g.buff(t, -3, e)).toBe(0); expect(g.move(t, 1)).toBe(false); expect(g.returnToHand(t)).toBe(false); expect(g.petrify(t)).toBe(false); expect(g.distort(t)).toBe(false); expect(g.repaint(t)).toBe(false); expect(g.cross(t)).toBe(false);
    play(g, 1, 'thunder-god', 'the-widow'); expect(down(t)).toBe(true); expect(g.raw(t)).toBe(2);
  });
  it('that never go off are turned over after the last hour and only count their Power', () => {
    const g = lab(5), [t] = play(g, 0, 'delilah'), [u] = play(g, 0, 'bird-trap');
    expect(g.s.result).not.toBeNull(); expect([t.revealed, u.revealed]).toEqual([true, true]); expect(g.total(0, 0)).toBe(7); expect(went(g)).toBe(0); expect(g.s.held).toEqual([]);
  });
  it('that come to the table face up still work, from the next hour and once', () => {
    const g = lab(), t = put(g, 0, 'bird-trap'); expect([t.revealed, t.veiled]).toEqual([true, false]); expect(g.total(0, 0)).toBe(2);
    const [a] = play(g, 1, 'old-shoes'); expect(a.room).toBe(0); expect(went(g)).toBe(0);
    const [b] = play(g, 1, 'old-shoes'); expect(b.room).toBe(-1); expect(went(g)).toBe(1); expect(g.primed(t)).toBe(false);
    const [c] = play(g, 1, 'old-shoes'); expect(c.room).toBe(0); expect(went(g)).toBe(0);
  });
  it('work face up for a card that turned into one, and go with it to another room or side', () => {
    let g = lab(), t = put(g, 0, 'old-shoes'); g.transform(t, 'nokken'); play(g, 0); play(g, 1, 'old-shoes'); expect(went(g)).toBe(1);
    g = lab(); t = put(g, 0, 'nokken'); play(g, 0); g.move(t, 1); play(g, 1, 'old-shoes'); expect(went(g)).toBe(0);
    g = lab(); t = put(g, 0, 'nokken'); play(g, 0); g.snatch(t, put(g, 1, 'old-shoes')); play(g, 0, 'old-shoes'); expect(went(g)).toBe(1);
    g = lab(); t = put(g, 0, 'nokken'); play(g, 0); g.petrify(t); play(g, 1, 'old-shoes'); expect(went(g)).toBe(0); g.mend(t); play(g, 1, 'old-shoes'); expect(went(g)).toBe(1);
    g = lab(); const kiss = put(g, 0, 'the-kiss'); t = put(g, 0, 'nokken'); play(g, 0); g.fuse(kiss, t); play(g, 1, 'old-shoes'); expect(went(g)).toBe(1);
  });
  it('can be set off by a card that was only kept face down until the end', () => {
    const g = lab(4); put(g, 1, 'velata'); play(g, 0, 'bird-trap'); const [x] = play(g, 1, 'goose-girl'); expect(down(x)).toBe(true);
    play(g, 0); expect(x.room).toBe(-1); expect(g.s.players[1].destroyed.map((c) => c.def)).toEqual(['goose-girl']);
  });
  it('take no vows, and aren’t touched by a room or a card that answers plays', () => {
    const g = lab(); put(g, 1, 'threatened-swan'); play(g, 0, 'silence'); play(g, 0, 'bird-trap');
    expect(g.s.players[0].vows.length).toBe(1); expect(g.raw(g.at(0, 1)[0])).toBe(CARDS['threatened-swan'].power + 3);
  });
});

describe('each Trap', () => {
  it('The Bird Trap destroys a card that costs 1 or 2, and leaves dearer ones', () => {
    const g = lab(), [t] = play(g, 0, 'bird-trap'), [a] = play(g, 1, 'old-troll'); expect(a.room).toBe(0); expect(down(t)).toBe(true);
    const [b] = play(g, 1, 'goose-girl'); expect(b.room).toBe(-1); expect(t.revealed).toBe(true);
  });
  it('The Boy in the Frame runs off and grows', () => {
    const g = lab(), [t] = play(g, 0, 'boy-in-the-frame'); play(g, 1, 'old-shoes'); expect(t.room).not.toBe(0); expect(g.raw(t)).toBe(7);
  });
  it('The Cutpurse takes every extra candle', () => {
    const g = lab(), [t] = play(g, 0, 'cutpurse'); expect(down(t)).toBe(true); g.candles(1, 3); play(g, 0);
    expect(t.revealed).toBe(true); expect(g.s.players[0].candles).toBe(g.s.hour + 3); expect(g.s.players[1].candles).toBe(g.s.hour);
  });
  it('The Wreckers take a discarded or buried card', () => {
    const g = lab(); play(g, 0, 'wreckers'); const moth = g.give(1, 'emperor-moth')!; g.discard(moth);
    expect(moth.owner).toBe(0); expect(g.s.players[0].hand).toContain(moth); expect(g.s.players[1].stats.discarded).toBe(0);
  });
  it('The Gamblers’ Quarrel waits for a raise', () => {
    const g = lab(), [t] = play(g, 0, 'gamblers-quarrel'); play(g, 0); expect(down(t)).toBe(true); g.raise(1); play(g, 0); expect(g.raw(t)).toBe(8);
    const k = lab(); k.raise(1); const [u] = play(k, 0, 'gamblers-quarrel'); play(k, 0); expect(down(u)).toBe(true);
  });
  it('The Pickpockets copy a dear card for 2 less', () => {
    const g = lab(); play(g, 0, 'pickpockets'); play(g, 1, 'judith'); const x = g.s.players[0].hand.at(-1)!; expect(x.def).toBe('judith'); expect(g.costOf(x)).toBe(2);
  });
  it('Driven from the Temple sends back the last card they played', () => {
    const g = lab(), [t] = play(g, 0, 'money-changers'); put(g, 1, 'old-shoes'); put(g, 1, 'old-shoes'); play(g, 1, 'old-shoes'); expect(down(t)).toBe(true);
    const [x] = play(g, 1, 'lemons-and-rose'); expect(t.revealed).toBe(true); expect(x.room).toBe(-1); expect(g.s.players[1].hand).toContain(x);
  });
  it('The Raising of Lazarus brings back a destroyed card, with its Unveil', () => {
    const g = lab(), [t] = play(g, 0, 'lazarus'), a = put(g, 0, 'flea-wraith'); g.destroy(a); expect(t.revealed).toBe(true); expect(a.room).toBe(0); expect(a.risen).toBe(true);
  });
  it('Delilah cuts down 10 Power or more', () => {
    const g = lab(), [t] = play(g, 0, 'delilah'), e = put(g, 1, 'old-shoes', 0, 9); play(g, 0); expect(down(t)).toBe(true); g.buff(e, 1); play(g, 0); expect(g.raw(e)).toBe(4);
  });
  it('The Listener uses the Unveil as well', () => {
    const g = lab(), [t] = play(g, 0, 'listener'); play(g, 1, 'old-shoes'); expect(down(t)).toBe(true); play(g, 1, 'fire-thief'); expect(t.revealed).toBe(true); expect(g.s.players[0].purse).toBe(g.s.hour + 1 + 2);
  });
  it('The Water Spirit Drinks 3 from it', () => {
    const g = lab(), [t] = play(g, 0, 'nokken'), [x] = play(g, 1, 'old-troll'); expect(g.raw(t)).toBe(7); expect(x.log!.at(-1)).toMatchObject({ n: -3, by: 'nokken' });
  });
  it('The Wrestlers throw themselves out when they lose', () => {
    const g = lab(), [t] = play(g, 0, 'wrestlers'), [x] = play(g, 1, 'minotaur'); expect(t.room).not.toBe(0); expect(x.room).toBe(0);
  });
  it('Duelling Pierrot lies down again when he loses, and is ready at once', () => {
    const g = lab(), [t] = play(g, 0, 'duelling-pierrot'), line = g.s.rooms[0].line[0]; const [x] = play(g, 1, 'minotaur'); expect(g.raw(x)).toBe(CARDS.minotaur.power - 4); expect(down(t)).toBe(true); expect(line.length).toBe(0);
    play(g, 1, 'goose-girl'); expect(t.revealed).toBe(true); expect(g.s.players[0].stats.duels).toBe(1);
  });
});

it('The Winnower and Cleopatra discard by Power', () => {
  for (const [id, gone] of [['winnower', 'goose-girl'], ['cleopatra', 'minotaur']] as const) { const g = lab(); for (const x of ['goose-girl', 'old-troll', 'minotaur']) g.give(0, x); play(g, 0, id); expect(g.s.players[0].discard.map((c) => c.def)).toEqual([gone]); }
});
it('Pestilence takes every loss again, one by one, above 0 as well', () => {
  const g = lab(), a = put(g, 1, 'old-shoes', 0, 9); g.buff(a, -2); g.buff(a, 1); g.buff(a, -3); put(g, 0, 'pestilence', 1);
  expect(g.power(a)).toBe(9 - 2 + 1 - 3 - 5); expect(g.parts(a).map((x) => x.n)).toEqual([-2, -3]);
});
