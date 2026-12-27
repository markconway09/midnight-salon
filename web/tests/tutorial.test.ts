import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/engine/cards';
import { Game } from '../src/engine/game';
import { DECK_SIZE, HOURS, type Intent } from '../src/engine/types';
import { type Beat, beats, SETUP, theirTurn, watching } from '../src/ui/lesson';

const play = (g: Game, id: string, room: number): Intent => { const c = g.player(0).hand.find((x) => x.def === id); expect(c, `${id} is in the hand in hour ${g.s.hour}`).toBeTruthy(); return { type: 'play', uid: c!.uid, room }; };
const asked = (g: Game): Intent[] => beats(g.s.hour).flatMap((b) => (typeof b.task === 'object' ? [play(g, b.task.play, b.task.room)] : []));
function until(hour: number): Game {
  const g = Game.create(SETUP);
  while (g.s.hour < hour) {
    const plan = asked(g), h = g.s.hour;
    // Everything the tutor asks for has to be possible.
    const t = g.clone(); for (const i of plan) expect(t.stage(0, i), `hour ${h}`).toBe(true);
    if (beats(h).some((b) => b.task === 'raise')) expect(g.raise(0)).toBe(true);
    const theirs = theirTurn(g); expect(theirs, `hour ${h}`).toHaveLength(1); expect(g.clone().stage(1, theirs[0])).toBe(true);
    g.resolve([plan, theirs]);
  }
  return g;
}

describe('the tutorial match', () => {
  it('has two whole decks and something to say in every hour', () => {
    for (const d of SETUP.decks) { expect(new Set(d).size).toBe(DECK_SIZE); for (const id of d) expect(CARDS[id], id).toBeTruthy(); }
    for (let h = 1; h <= HOURS; h++) { expect(beats(h).at(-1)!.task).toBe(h === HOURS ? 'free' : 'end'); expect(watching(h)).toBeTruthy(); }
    expect(beats(HOURS + 1)).toEqual([]); expect(beats(0)).toEqual([]);
  });
  it('is dealt in the order it’s written, and always the same', () => {
    const [a, b] = [until(HOURS), until(HOURS)]; expect(a.s).toEqual(b.s);
    expect(Game.create(SETUP).player(0).hand.map((c) => c.def)).toEqual(SETUP.decks[0].slice(0, 4));
  });
  it('stands as the texts say it does', () => {
    expect(until(1).player(0).candles).toBe(1);
    const two = until(2); expect(two.totals()[0]).toEqual([5, 4]); expect(two.s.first).toBe(0); expect(two.s.rooms[1].open).toBe(true);
    const three = until(3); expect(three.totals().slice(0, 2)).toEqual([[10, 4], [0, 5]]); expect(three.player(0).candles).toBe(3); expect(three.table().find((c) => c.def === 'laughing-cavalier')!.mod).toBe(4);
    expect(three.s.first).toBe(0);
    const four = until(4); expect(four.totals()).toEqual([[10, 4], [7, 5], [0, 7]]);
    // With the bear on the table there's 1 candle left, and nothing it could pay for.
    const spent = four.clone(); for (const i of asked(four)) spent.stage(0, i); expect(spent.player(0).candles).toBe(1); expect(spent.player(0).hand.every((c) => [0, 1, 2].every((r) => spent.whyNotPlay(0, c, r)))).toBe(true);
    const five = until(5); expect(five.totals()).toEqual([[10, 4], [7, 14], [6, 7]]); expect(five.s.first).toBe(1);
    const six = until(6); expect(six.totals()).toEqual([[10, 4], [23, 14], [7, 18]]); expect(six.s.stake).toBe(2); expect(six.player(0).candles).toBe(6);
  });
  it('is won whatever you do in the last hour', () => {
    const g = until(HOURS), hand = g.player(0).hand.map((c) => c.uid), seen = new Set<string>(); let swept = 0;
    const go = (plan: Intent[], staged: Game) => {
      const end = g.clone(); end.resolve([plan, theirTurn(g)]); seen.add(JSON.stringify(plan));
      expect(end.s.result, JSON.stringify(plan)).toMatchObject({ winner: 0, florins: 4 }); swept += Number(end.totals().every(([a, b]) => a > b));
      for (const uid of hand) for (const room of [0, 1, 2]) { const next: Intent = { type: 'play', uid, room }, t = staged.clone(); if (t.stage(0, next)) go([...plan, next], t); }
    };
    go([], g.clone());
    expect(seen.size).toBeGreaterThan(20); expect(swept, 'all three rooms can be won').toBeGreaterThan(0);
  });
  it('only points at cards that are there', () => {
    for (let h = 1; h <= HOURS; h++) {
      const g = until(h), mine = [...g.player(0).hand, ...g.table().filter((c) => c.owner === 0)].map((c) => c.def);
      for (const b of beats(h) as Beat[]) for (const s of b.at) if (s.startsWith('card ')) expect(mine, `hour ${h}`).toContain(s.slice(5));
    }
  });
});
