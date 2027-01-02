import { describe, expect, it } from 'vitest';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import type { GameEvent, Side } from '../src/engine/types';
import { Ledger } from '../src/ui/ledger';
import { playOut } from './play';

const SIDES: Side[] = [0, 1];
/** Play matches between starter decks and hand every hour's events to the ledger, the way the match screen does. */
function watch(matches: number, step: (ledger: Ledger, events: GameEvent[], from: number, to: number) => void) {
  // Few decks hold Prudence, and her sharing has steps of its own, so each of those plays some extra matches.
  const evens = STARTER_DECKS.filter((d) => d.cards.includes('prudence'));
  for (let k = 0; k < matches + 12; k++) {
    const decks: [string[], string[]] = [(k < matches ? STARTER_DECKS[k % STARTER_DECKS.length] : evens[k % evens.length]).cards, STARTER_DECKS[(k * 7 + 3) % STARTER_DECKS.length].cards];
    const game = Game.create({ seed: 500 + k, decks }, true), ledger = new Ledger();
    const hour = (g: Game) => {
      const events = g.takeEvents();
      for (let i = 0; i < events.length; i = Ledger.endOf(events, i) + 1) step(ledger, events, i, Ledger.endOf(events, i));
    };
    hour(game);
    playOut(500 + k, decks, 'critic', { game, check: hour });
  }
}

describe('what the screen shows of ongoing effects', () => {
  it('is right after every step, and no room total turns back on its way there', () => {
    let steps = 0, shifts = 0, evened = 0;
    const level = [false, false];
    watch(STARTER_DECKS.length, (ledger, events, from, to) => {
      const end = new Game(events[to].snap), seen = [ledger.totals.map((t) => [...t])];
      ledger.head(end); steps++;
      for (let i = from; i <= to; i++) seen.push(ledger.count(new Game(events[i].snap)).map((t) => [...t]));
      const cards = ledger.settleCards(end); ledger.settleRooms(end); shifts += cards.length;
      expect(new Set(cards.map((x) => x.uid)).size).toBe(cards.length); expect(cards.every((x) => x.n && x.from.length)).toBe(true);
      seen.push(ledger.count(end).map((t) => [...t]));
      for (const c of end.table()) if (ledger.power(end, c) !== end.power(c)) throw new Error(`${c.def} shows ${ledger.power(end, c)}, not ${end.power(c)}`);
      expect(ledger.totals).toEqual(end.totals());
      // When Prudence starts or stops sharing, every room first shows what it has by itself and then evens out, so it may turn once.
      const turns = SIDES.map((s) => { const now = !!end.leveller(s), was = level[s]; level[s] = now; if (now !== was) evened++; return now !== was; });
      for (let r = 0; r < 3; r++) for (const s of SIDES) {
        const way = seen.slice(1).map((t, i) => Math.sign(t[r][s] - seen[i][r][s])).filter(Boolean);
        expect(new Set(way).size, `room ${r + 1} after ${events[from].t}`).toBeLessThan(turns[s] ? 3 : 2);
      }
    });
    expect(evened).toBeGreaterThan(0); expect(steps).toBeGreaterThan(2000); expect(shifts).toBeGreaterThan(300);
  }, 60_000);

  /** A room with these cards face up on the first side. */
  function wall(...ids: string[]): Game {
    const g = Game.create({ seed: 4, decks: [STARTER_DECKS[0].cards, STARTER_DECKS[1].cards], rooms: ['white-church', 'white-church', 'white-church'] });
    for (const id of ids) g.arrive(0, id, 0);
    return g;
  }
  it('adds up an ability that counts twice', () => {
    const g = wall('grand-gallery', 'bookworm'), ledger = new Ledger(), worm = g.table(0).find((c) => c.def === 'bookworm')!;
    const once = wall('bookworm'), alone = once.table(0)[0], one = once.power(alone) - once.raw(alone), [shift] = ledger.settleCards(g).filter((x) => x.uid === worm.uid);
    expect(one).toBeGreaterThan(0); expect(shift.n).toBe(2 * one); expect(ledger.power(g, worm)).toBe(g.power(worm));
  });
  it('says nothing when one lender takes over from another', () => {
    const g = wall('lacemaker', 'milkmaid'), ledger = new Ledger(), [first, maid] = g.table(0);
    expect(g.power(maid) - g.raw(maid)).toBe(1);
    ledger.sync(g);
    g.arrive(0, 'lacemaker', 0); g.destroy(first);
    expect(g.power(maid) - g.raw(maid)).toBe(1);
    expect(ledger.settleCards(g)).toEqual([]);
  });
  it('names who lends, but not an effect that has just ended', () => {
    const g = wall('milkmaid', 'lacemaker'), ledger = new Ledger(), [maid, maker] = g.table(0);
    expect(ledger.settleCards(g)).toEqual([{ uid: maid.uid, n: 1, from: [String(maker.uid)], givers: [String(maker.uid)], fresh: [String(maker.uid)] }]);
    g.destroy(maker);
    expect(ledger.settleCards(g)).toEqual([{ uid: maid.uid, n: -1, from: [String(maker.uid)], givers: [], fresh: [] }]);
  });
});
