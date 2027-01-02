import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AUGMENTS } from '../src/engine/augments';
import { CARDS, COLLECTION } from '../src/engine/cards';
import { augmentOf, augmenting, boostsOf, botDraft, botGifts, type Draft, enhance, record, restore, takes } from '../src/engine/draft';
import { Game } from '../src/engine/game';
import { STARTER_DECKS } from '../src/engine/decks';
import { problems } from '../src/engine/trace';
import type { Card } from '../src/engine/types';
import { AUGMENTS_ES } from '../src/es/decks';
import { Ledger } from '../src/ui/ledger';
import { playOut } from './play';

const seeded = (n: number) => () => { n = (n * 1103515245 + 12345) & 0x7fffffff; return n / 0x7fffffff; };
const PLAIN = ['starry-village', 'starry-village', 'starry-village'];
/** A quiet match in its first hour, with no rules in the rooms. */
const quiet = () => { const g = Game.create({ seed: 5, decks: [STARTER_DECKS[0].cards, STARTER_DECKS[1].cards], rooms: PLAIN }); for (const r of g.s.rooms) { r.def = 'dark'; r.open = true; } g.s.players[0].hand = []; g.s.players[1].hand = []; return g; };
const put = (g: Game, id: string, side: 0 | 1, room: number, extra?: string): Card => { const c = g.make(side, id, false); if (extra) c.extra = extra; g.summon(side, c, room); return c; };

describe('augments', () => {
  it('have a picture, a Spanish text and cards they’re good for', () => {
    for (const a of Object.values(AUGMENTS)) { expect(existsSync(`public/art/${a.art}.webp`), a.art).toBe(true); expect(AUGMENTS_ES[a.id], a.id).toHaveLength(2); expect(COLLECTION.filter((c) => a.fits(c)).length, a.id).toBeGreaterThan(20); }
  });
  it('Second Coat, Grand Opening and Red Glaze work with the Unveil', () => {
    const g = quiet(), a = put(g, 'milkmaid', 0, 0, 'grand-opening'), b = put(g, 'pale-horse', 0, 1, 'second-coat'), foe = put(g, 'great-bouquet', 1, 2), d = put(g, 'old-shoes', 0, 2, 'red-glaze');
    g.trigger(a); expect(g.raw(a)).toBe(CARDS.milkmaid.power + 3);
    g.player(0).stats.destroyed = 1; g.trigger(b); expect(g.raw(b)).toBe(CARDS['pale-horse'].power + 6);
    g.trigger(d); expect([g.raw(foe), g.raw(d)]).toEqual([CARDS['great-bouquet'].power - 2, CARDS['old-shoes'].power + 2]); expect(g.player(0).history).not.toContain('old-shoes');
  });
  it('Late Hours, Permanent Exhibition and Group Portrait count as printed, and stone stops them', () => {
    const g = quiet(), a = put(g, 'unicorn', 0, 0, 'late-hours'); g.tick(a); expect(g.raw(a)).toBe(CARDS.unicorn.power + 4);
    g.player(0).stats.discarded = 2; const m = put(g, 'memento-mori', 0, 1, 'permanent-exhibition'); expect(g.power(m)).toBe(CARDS['memento-mori'].power + 8);
    const p = put(g, 'old-shoes', 0, 2, 'group-portrait'); put(g, 'sunflowers', 0, 2); put(g, 'sunflowers', 0, 2); expect(g.power(p)).toBe(5); expect(g.parts(p)).toEqual([{ n: 2, from: 'extra' }]);
    expect(g.def(p).plain).toBe(false); expect(g.def(p).tags).not.toContain('Still Lifes');
    g.petrify(p); expect(g.power(p)).toBe(3);
  });
  it('Insured pays out once, and only when there’s space', () => {
    const g = quiet(), a = put(g, 'old-shoes', 0, 0, 'insured');
    g.destroy(a); expect(g.player(0).hand).toContain(a); expect(g.raw(a)).toBe(5); expect(g.player(0).stats.destroyed).toBe(1);
    g.discard(a); expect(g.player(0).discard).toContain(a);
    const b = put(g, 'old-shoes', 0, 0, 'insured'); while (g.give(0, 'goose')); g.destroy(b); expect(g.player(0).destroyed).toContain(b); expect(b.claimed).toBeFalsy();
  });
  it('On Tour moves once, and Candlelight lights a candle while you’re winning', () => {
    const g = quiet(), a = put(g, 'old-shoes', 0, 0, 'on-tour'), b = put(g, 'sunflowers', 0, 1, 'candlelight');
    expect(g.canMoveAtAll(b)).toBe(false); expect(g.canMoveAtAll(a)).toBe(true);
    g.resolve([[{ type: 'move', uid: a.uid, room: 2 }], []]); expect(a.room).toBe(2); expect(g.canMoveAtAll(a)).toBe(false);
    expect([g.player(0).candles, g.player(1).candles]).toEqual([3, 2]);
  });
  it('Opening Night is in the first hand, and the other side can’t see an augment it shouldn’t', () => {
    const cards = STARTER_DECKS[0].cards, id = cards.find((x) => AUGMENTS['opening-night'].fits(CARDS[x]))!;
    for (let seed = 1; seed < 30; seed++) {
      const g = Game.create({ seed, decks: [cards, STARTER_DECKS[1].cards], rooms: ['quiet-town', 'field-of-crows', 'lily-pond'], boosts: [{ [id]: { cost: 0, power: 0, extra: 'opening-night' } }, {}] });
      expect(g.player(0).hand.some((c) => c.def === id)).toBe(true); expect(JSON.stringify(g.viewFor(1))).not.toContain('opening-night');
    }
  });
  it('are offered after the second and fourth match, one for each card', () => {
    const d: Draft = { picks: STARTER_DECKS[0].cards.slice(), offer: [], wins: 0, losses: 0, over: false }, seen: boolean[] = [];
    for (const won of [true, null, true, false, true]) {
      record(d, won); seen.push(augmenting(d));
      const what = d.gifts![0], id = d.picks.find((x) => takes(d.boosts, x, what))!; expect(enhance(d, what, id)).toBe(true);
      if (seen.at(-1)) { expect(augmentOf(d.boosts, id)).toBe(what); for (const a of Object.keys(AUGMENTS)) expect(takes(d.boosts, id, a)).toBe(false); }
    }
    expect(seen).toEqual([false, true, false, true, false]); expect(restore(JSON.parse(JSON.stringify(d)))).toEqual(d);
  });
  it('keep every number right in whole matches between drafted decks full of them', () => {
    const met = new Set<string>();
    for (let k = 0; k < 28; k++) {
      const rnd = seeded(k + 40), decks: [string[], string[]] = [botDraft(rnd), botDraft(rnd)], ledger = new Ledger();
      const g = Game.create({ seed: 700 + k, decks, boosts: [boostsOf(botGifts(decks[0], [4, 10], rnd)), boostsOf(botGifts(decks[1], [4, 10], rnd))] }, true);
      const hour = () => {
        const events = g.takeEvents();
        expect(problems(g.s), `match ${k}`).toEqual([]);
        for (let i = 0; i < events.length; i = Ledger.endOf(events, i) + 1) {
          const end = new Game(events[Ledger.endOf(events, i)].snap);
          for (const e of events.slice(i, Ledger.endOf(events, i) + 1)) if (e.t === 'extra') met.add(new Game(e.snap).find(e.uid!)!.extra!);
          ledger.head(end); ledger.settleCards(end); ledger.settleRooms(end); ledger.count(end);
          for (const c of end.table()) if (ledger.power(end, c) !== end.power(c)) throw new Error(`${c.def} shows ${ledger.power(end, c)}, not ${end.power(c)}`);
          if (String(ledger.totals) !== String(end.totals())) throw new Error(`match ${k} shows ${ledger.totals}, not ${end.totals()}`);
        }
      };
      hour(); playOut(700 + k, decks, 'visitor', { game: g, check: hour });
    }
    expect([...met].sort()).toEqual(['candlelight', 'grand-opening', 'insured', 'late-hours', 'red-glaze', 'second-coat']);
  }, 60_000);
});
