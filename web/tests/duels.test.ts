import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { problems } from '../src/engine/trace';
import { playOut } from './play';
import type { Card, Intent, Side } from '../src/engine/types';

const blank = STARTER_DECKS[3].cards, PLAIN = ['field-of-crows', 'lily-pond', 'quiet-town'];
/** A match with dark rooms, empty hands and plenty of candles. */
function lab(hour = 1): Game {
  const g = Game.create({ seed: 5, decks: [blank, blank], rooms: PLAIN });
  for (const r of g.s.rooms) r.open = false;
  for (const p of g.s.players) { p.hand = []; p.deck = []; p.candles = 20; p.stats.full = 0; }
  g.s.hour = hour;
  return g;
}
const put = (g: Game, side: Side, id: string, room = 0, power?: number): Card => { const c = g.summon(side, id, room)!; if (power !== undefined) c.mod = power - c.base; return c; };
function play(g: Game, side: Side, id: string, room = 0, spare = 20): Card {
  const c = g.give(side, id)!, plan: Intent[] = [{ type: 'play', uid: c.uid, room }];
  g.player(side).candles = g.costOf(c) + spare;
  g.resolve(side === 0 ? [plan, []] : [[], plan]);
  expect(problems(g.s)).toEqual([]);
  return c;
}
const P = (id: string) => CARDS[id].power;
const wins = (g: Game) => g.s.players.map((p) => p.stats.duels);

describe('duels', () => {
  it('are fought with the card in the same place, or the nearest one if nobody is there', () => {
    const g = lab(), foes = [put(g, 1, 'old-shoes'), put(g, 1, 'old-shoes'), put(g, 1, 'old-shoes')], mine = [put(g, 0, 'old-shoes'), put(g, 0, 'old-shoes')];
    expect(g.facing(mine[0])).toBe(foes[0]); expect(g.facing(mine[1])).toBe(foes[1]);
    foes[1].revealed = false; expect(g.facing(mine[1])).toBe(foes[0]);
    const alone = put(g, 0, 'old-shoes', 1); expect(g.facing(alone)).toBeUndefined();
    const far = put(g, 1, 'old-shoes', 1); [0, 1, 2].forEach(() => put(g, 0, 'old-shoes', 1)); expect(g.facing(g.at(1, 0)[3])).toBe(far);
  });
  it('are won by the higher Power, and a tie has no winner', () => {
    const g = lab(), a = put(g, 0, 'old-shoes', 0, 5), b = put(g, 1, 'old-shoes', 0, 4);
    expect(g.duel(a, b)).toBe(1); expect(g.duel(b, a)).toBe(-1); expect(wins(g)).toEqual([2, 0]);
    b.mod += 1; expect(g.duel(a, b)).toBe(0); expect(wins(g)).toEqual([2, 0]);
    expect(g.duel(put(g, 0, 'old-shoes', 1))).toBe(0);
  });
  it('go by Power with every bonus, and the Second adds 1 for each duel one of his own cards has been in', () => {
    const g = lab(), a = put(g, 0, 'old-shoes', 0, 3), b = put(g, 1, 'old-shoes', 0, 5), idle = put(g, 0, 'old-shoes', 1, 3);
    expect(g.duel(a, b)).toBe(-1); expect([a.fights, b.fights, g.power(a)]).toEqual([1, 1, 3]);
    // The duel before he came counts too, and so does the one about to start. Won or lost makes no difference.
    const second = put(g, 0, 'second', 2); expect(g.power(a)).toBe(4);
    expect(g.duel(a, b)).toBe(0); expect(g.duel(b, a)).toBe(-1); expect([g.power(a), g.power(b), g.power(idle)]).toEqual([6, 5, 3]);
    second.snuffed = true; expect(g.duel(a, b)).toBe(-1); expect(g.power(a)).toBe(3);
    second.snuffed = false; expect(g.power(a)).toBe(7);
  });
  it('are recorded with what each card fought with', () => {
    const g = lab(); g.recording = true;
    put(g, 0, 'second', 1); const a = put(g, 0, 'old-shoes', 0, 3), b = put(g, 1, 'old-shoes', 0, 5); g.takeEvents(); g.duel(a, b);
    expect(g.takeEvents().find((e) => e.t === 'duel')).toMatchObject({ uid: a.uid, foe: b.uid, n: -1, odds: [4, 5] });
  });
  it('Antaeus grows whenever he loses, also when the other side started it', () => {
    const g = lab(); put(g, 1, 'old-shoes', 0, 9);
    const a = play(g, 0, 'antaeus'); expect(g.raw(a)).toBe(6);
    g.duel(g.at(0, 1)[0], a); expect(g.raw(a)).toBe(9);
    const h = lab(); put(h, 1, 'old-shoes', 0, 1); expect(h.raw(play(h, 0, 'antaeus'))).toBe(3);
  });
  it('Fight with Cudgels hurts both, or nobody when there’s nobody', () => {
    const g = lab(), b = put(g, 1, 'old-shoes', 0, 6), a = play(g, 0, 'cudgels');
    expect([g.raw(a), g.raw(b)]).toEqual([1, 3]); expect(wins(g)).toEqual([0, 1]);
    const h = lab(); expect(h.raw(play(h, 0, 'cudgels'))).toBe(4);
  });
  it('Both Members, the Pierrot and Judith are paid for winning', () => {
    let g = lab(); put(g, 1, 'old-shoes', 0, 3); expect(g.raw(play(g, 0, 'both-members'))).toBe(7);
    g = lab(); put(g, 1, 'old-shoes', 0, 4); expect(g.raw(play(g, 0, 'both-members'))).toBe(4);
    g = lab(); const x = put(g, 1, 'old-shoes', 0, 6); play(g, 0, 'duelling-pierrot'); expect(g.raw(x)).toBe(2); expect(wins(g)).toEqual([1, 0]);
    g = lab(); const y = put(g, 1, 'old-shoes', 0, 6); play(g, 0, 'judith'); expect(y.room).toBe(-1);
    g = lab(); const z = put(g, 1, 'old-shoes', 0, 7); play(g, 0, 'judith'); expect(z.room).toBe(0);
  });
  it('the Wrestlers throw the loser out, themselves included', () => {
    for (const [power, out] of [[2, true], [12, false]] as const) {
      const g = lab(), b = put(g, 1, 'old-shoes', 0, power), a = put(g, 0, 'wrestlers');
      g.resolve([[{ type: 'touch', uid: a.uid }], []]);
      expect(b.room !== 0).toBe(out); expect(a.room !== 0).toBe(!out);
    }
  });
  it('Jacob lights a candle at the end of every hour he wins', () => {
    const g = lab(), b = put(g, 1, 'old-shoes', 0, 4), a = play(g, 0, 'jacob'), next = () => g.player(0).candles - g.s.hour;
    expect([g.raw(a), g.raw(b), next()]).toEqual([5, 4, 1]); g.resolve([[], []]); expect(next()).toBe(1);
    g.buff(b, 5); g.resolve([[], []]); expect(next()).toBe(0);
  });
  it('the Horatii count every win, and Perseus takes on the whole room', () => {
    const g = lab(), h = put(g, 0, 'horatii', 2);
    for (const n of [3, 8, 20]) put(g, 1, 'old-shoes', 0, n);
    const p = play(g, 0, 'perseus'); expect(g.raw(p)).toBe(P('perseus') + 2 * 2); expect(wins(g)).toEqual([2, 1]); expect(g.power(h)).toBe(P('horatii') + 2 * 2);
  });
  it('the Fencing Book sends every card of yours into a duel, and Night Watch keeps its Power', () => {
    const g = lab(), mine = [put(g, 0, 'old-shoes', 0, 5), put(g, 0, 'old-shoes', 0, 5)]; put(g, 1, 'old-shoes', 0, 1); put(g, 1, 'old-shoes', 0, 9);
    play(g, 0, 'fencing-book'); expect(mine.map((c) => g.raw(c))).toEqual([8, 5]);
    const h = lab(); put(h, 1, 'night-watch', 1); const b = put(h, 1, 'old-shoes', 0, 2), a = play(h, 0, 'cudgels');
    expect([h.raw(a), h.raw(b)]).toEqual([1, 2]);
  });
});

describe('spending every candle', () => {
  it('is counted once an hour, for each side, when both are done', () => {
    const g = lab(); g.player(0).candles = 0; g.player(1).candles = 1; g.resolve([[], []]);
    expect(g.s.players.map((p) => p.stats.full)).toEqual([1, 0]);
  });
  it('feeds the Derby, the Blind Leading the Blind and the Procession in Venice', () => {
    const g = lab(), d = put(g, 0, 'derby'); g.player(0).stats.full = 2; expect(g.power(d)).toBe(P('derby') + 2);
    const b = play(g, 0, 'blind-leading', 1, 0); expect(g.raw(b)).toBe(P('blind-leading') + 2); expect(g.power(d)).toBe(P('derby') + 3);
    expect(lab().player(0).stats.full).toBe(0);
    const h = lab(); expect(h.raw(play(h, 0, 'blind-leading', 1, 3))).toBe(P('blind-leading'));
    const v = lab(3); v.player(0).stats.full = 2; const c = play(v, 0, 'venice', 0, 0); expect(v.raw(c)).toBe(P('venice') + 2 * 3);
  });
  it('Tamamo-no-Mae only pays for a perfect record', () => {
    for (const [full, spare, bonus] of [[3, 0, 2], [2, 0, 0], [3, 1, 0]]) { const g = lab(4); g.player(0).stats.full = full; play(g, 0, 'tamamo', 0, spare); expect(g.player(0).bonus).toBe(bonus); }
  });
  it('can be done by burning what’s left', () => {
    const g = lab(), a = put(g, 0, 'old-shoes'); g.s.rooms[0].line[0].push(a.uid); play(g, 0, 'foxfires', 0, 2);
    expect(g.raw(a)).toBe(8); expect(g.player(0).stats.full).toBe(1);
    const m = lab(); play(m, 0, 'mammon', 0, 2); expect(m.player(0).stats.full).toBe(1);
  });
  it('starts well: Mercury in the opening hand, the Postman in hour 2', () => {
    const deck = STARTER_DECKS.find((d) => d.id === 'procession')!.cards;
    for (let seed = 1; seed < 40; seed++) {
      const g = Game.create({ seed, decks: [deck, blank], rooms: PLAIN }), has = (id: string) => g.player(0).hand.some((c) => c.def === id);
      expect(has('mercury')).toBe(true); expect(has('postman')).toBe(false); expect(g.player(0).hand.length).toBe(4);
      g.resolve([[], []]); expect(has('postman')).toBe(true); expect(g.player(0).hand.length).toBe(5);
    }
  });
});

describe('exact numbers', () => {
  it('Luca Pacioli wants 10 or 20', () => {
    for (const [there, now] of [[5, 12], [15, 12], [4, 5], [6, 5]]) { const g = lab(); put(g, 0, 'old-shoes', 0, there); expect(g.raw(play(g, 0, 'pacioli'))).toBe(now); }
  });
  it('Newton rounds 4 to 9 up to 10', () => {
    for (const [there, now] of [[4, 10], [9, 10], [3, 3], [10, 10], [12, 12]]) { const g = lab(), a = put(g, 0, 'old-shoes', 0, there); g.s.rooms[0].line[0].push(a.uid); play(g, 0, 'newton'); expect(g.raw(a)).toBe(now); }
  });
  it('the Balance makes it even, up to 6', () => {
    for (const [there, now] of [[3, 4], [7, 7], [30, 10]]) { const g = lab(); put(g, 1, 'old-shoes', 0, there); expect(g.raw(play(g, 0, 'balance'))).toBe(now); }
  });
  it('the Three Graces want exactly three', () => {
    const g = lab(), a = put(g, 0, 'three-graces'), b = put(g, 0, 'old-shoes'); expect(g.power(b)).toBe(3);
    put(g, 0, 'old-shoes'); expect([g.power(a), g.power(b)]).toEqual([6, 6]); put(g, 0, 'old-shoes'); expect(g.power(b)).toBe(3);
  });
  it('the Pythagoreans want 1, 2, 3 and themselves', () => {
    for (const [ids, comes] of [[['old-shoes', 'lemons-and-rose', 'hanging-quince'], true], [['old-shoes', 'lemons-and-rose'], false]] as const) {
      const g = lab(); ids.forEach((id, i) => put(g, 0, id, i ? 1 : 0)); const top = g.make(0, 'old-shoes'), sheet = g.make(0, 'newton'); g.player(0).deck = [sheet, top, g.make(0, 'sunflowers')];
      play(g, 0, 'pythagoreans', 2); expect(g.raw(top)).toBe(10); expect(top.room).toBe(comes ? 2 : -1);
    }
  });
  it('the Geometer makes everyone a 5, as far as they can be', () => {
    const g = lab(), a = put(g, 0, 'old-shoes', 0, 1), b = put(g, 1, 'old-shoes', 0, 9), r = put(g, 1, 'rhinoceros'), far = put(g, 1, 'old-shoes', 1, 9);
    const c = play(g, 0, 'geometer'); expect([a, b, r, far, c].map((x) => g.raw(x))).toEqual([5, 5, P('rhinoceros'), 9, P('geometer')]);
  });
});

describe('cracks in the paint', () => {
  it('Saint Sebastian takes 1 from everyone, and only what they lose', () => {
    const g = lab(), a = put(g, 0, 'old-shoes'), b = put(g, 1, 'old-shoes'); put(g, 1, 'rhinoceros');
    expect(g.raw(play(g, 0, 'sebastian'))).toBe(P('sebastian') + 2); expect([g.raw(a), g.raw(b)]).toEqual([2, 2]);
  });
  it('Job pays back twice what was lost, in every room', () => {
    const g = lab(), a = put(g, 0, 'sunflowers', 1, 5), b = put(g, 0, 'old-shoes', 0, 5), e = put(g, 1, 'sunflowers', 0, 5);
    play(g, 0, 'job'); expect([a, b, e].map((x) => g.raw(x))).toEqual([5 + 2 * (P('sunflowers') - 5), 5, 5]);
  });
});

describe('staying face down', () => {
  const finish = (g: Game) => { while (!g.s.result) g.resolve([[], []]); };
  it('next to the Veiled Lady, a card counts for nothing until the last hour is done', () => {
    const g = lab(2); put(g, 0, 'velata'); put(g, 0, 'old-shoes', 1);
    const c = play(g, 0, 'blind-caller'); expect([c.revealed, c.veiled]).toEqual([false, true]); expect(g.total(0, 0)).toBe(4);
    const other = play(g, 0, 'old-shoes', 1); expect(other.revealed).toBe(true);
    const e = play(g, 1, 'old-shoes'); expect(e.revealed).toBe(true);
    const keep = g.give(0, 'sunflowers')!; finish(g);
    expect(c.revealed).toBe(true); expect(keep.room).toBe(-1); expect(g.player(0).discard).toContain(keep); expect(g.total(0, 0)).toBe(9);
  });
  it('works for cards played in the same hour, after her', () => {
    const g = lab(2), before = g.give(0, 'old-shoes')!, lady = g.give(0, 'velata')!, after = g.give(0, 'old-shoes')!, sheet = g.give(0, 'piece-of-turf')!;
    g.resolve([[before, lady, after, sheet].map((c) => ({ type: 'play', uid: c.uid, room: 0 })), []]);
    expect([before, lady, after].map((c) => c.revealed)).toEqual([true, true, false]); expect(g.player(0).banished).toContain(sheet);
  });
  it('doesn’t happen once she’s been put out, or in the last hour', () => {
    let g = lab(2); put(g, 0, 'velata').snuffed = true; expect(play(g, 0, 'old-shoes').revealed).toBe(true);
    g = lab(6); put(g, 0, 'velata'); expect(play(g, 0, 'old-shoes').revealed).toBe(true);
  });
  it('the Conspirators cover the next hour, for both sides', () => {
    const g = lab(3); play(g, 0, 'conspirators'); const a = g.give(0, 'old-shoes')!, b = g.give(1, 'old-shoes')!; for (const p of g.s.players) p.candles = 9;
    g.resolve([[{ type: 'play', uid: a.uid, room: 1 }], [{ type: 'play', uid: b.uid, room: 1 }]]);
    expect([a.veiled, b.veiled]).toEqual([true, true]); const c = play(g, 0, 'old-shoes', 2); expect(c.revealed).toBe(true);
    finish(g); expect([a.revealed, b.revealed, a.veiled, b.veiled]).toEqual([true, true, false, false]);
  });
  it('is announced before the card is played, and what was hidden stays hidden from the other side', () => {
    const g = lab(2); put(g, 0, 'velata'); const c = g.give(0, 'red-dragon')!;
    expect(g.clashes(c, 0).map((x) => x.what)).toEqual(['veil']); expect(g.clashes(c, 1)).toEqual([]);
    g.player(0).candles = 9; g.resolve([[{ type: 'play', uid: c.uid, room: 0 }], []]);
    const seen = new Game(g.viewFor(1)); expect(seen.find(c.uid)).toMatchObject({ def: 'hidden', veiled: true }); expect(seen.s.held).toEqual([{ uid: c.uid, paid: 0 }]);
    expect(new Game(g.viewFor(0)).find(c.uid)!.def).toBe('red-dragon'); expect(g.whyNotMove(c, 1)).not.toBeNull();
  });
  it('takes them in the order they were played', () => {
    const g = lab(4); g.recording = true; put(g, 0, 'velata'); const a = play(g, 0, 'old-shoes'), b = play(g, 0, 'lemons-and-rose'); g.takeEvents(); finish(g);
    expect(g.takeEvents().filter((e) => e.t === 'reveal').map((e) => e.uid)).toEqual([a.uid, b.uid]);
  });
});

describe('the newest decks', () => {
  // The first half of the matches and the second, so each stays well under the limit on a busy computer.
  const newest = STARTER_DECKS.slice(61), others = STARTER_DECKS.slice(46);
  it.each([0, 1])('play whole matches without breaking anything, part %i', (part) => {
    expect(newest.length).toBe(14);
    newest.forEach((a, i) => others.forEach((b, k) => {
      if (k % 2 !== part) return;
      const decks: [string[], string[]] = (i + k) % 3 ? [a.cards, b.cards] : [b.cards, a.cards];
      playOut(900 + i * 30 + k, decks, 'visitor', { check: (g) => expect(problems(g.s), `${a.id} ${b.id}`).toEqual([]) });
    }));
  }, 60_000);
});

describe('what a card tells you while you hold it', () => {
  const ask = (g: Game, id: string, room = 0) => { const c = g.give(0, id)!; return CARDS[id].outlook!(g, c, room); };
  it('says who it would duel, with everything counted', () => {
    const g = lab(), b = put(g, 1, 'sunflowers'); put(g, 0, 'second', 1);
    expect(ask(g, 'judith')).toEqual({ text: 'Faces Sunflowers, 8 against 8', good: false, at: b.uid });
    expect(ask(g, 'duelling-pierrot')).toMatchObject({ text: 'Faces Sunflowers, 4 against 4' });
    expect(ask(g, 'judith', 1)).toEqual({ text: 'Nobody to duel here yet' }); expect(ask(g, 'judith', -1)).toBeUndefined();
  });
  it('does the sums, with cards waiting to be turned over', () => {
    const g = lab(), a = g.give(0, 'lemons-and-rose')!; g.stage(0, { type: 'play', uid: a.uid, room: 0 });
    expect(ask(g, 'pacioli')).toEqual({ text: 'You’d have 9 here', good: false }); expect(ask(g, 'newton')).toEqual({ text: 'You have 4 here', good: true });
    expect(ask(g, 'pythagoreans')).toEqual({ text: 'Your cards would cost 6 in total', good: false });
    expect(a.revealed).toBe(false);
    g.player(0).candles = 4; expect(ask(g, 'foxfires')).toEqual({ text: 'Would give Lemons and a Rose +7', good: true });
    expect(ask(g, 'foxfires', 1)).toEqual({ text: 'You haven’t played a card here for it' });
  });
});
