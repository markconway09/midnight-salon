import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { HOUSE } from '../src/engine/house';
import { problems, Tracer } from '../src/engine/trace';
import { type Side, HOURS, ROOM_SPACES } from '../src/engine/types';
import { bonusOf, partsOf } from '../src/ui/ledger';
import { playOut } from './play';

const SIDES: Side[] = [0, 1];
const PLAIN = ['field-of-crows', 'lily-pond', 'steam-railway'];
const decks = (k = 0): [string[], string[]] => [STARTER_DECKS[k % STARTER_DECKS.length].cards, STARTER_DECKS[(k * 7 + 3) % STARTER_DECKS.length].cards];
const start = (house = '', seed = 5) => Game.create({ seed, decks: decks(), rooms: PLAIN, house }, true);

describe('house rules', () => {
  it('each have a name, a text and a painting', () => {
    for (const [id, r] of Object.entries(HOUSE)) { expect(r.id).toBe(id); expect(r.text.length).toBeGreaterThan(10); expect(existsSync(`public/art/${r.art}.webp`), r.art).toBe(true); }
    expect(new Set(Object.values(HOUSE).map((r) => r.name)).size).toBe(Object.keys(HOUSE).length);
  });
  it('change nothing in a match without one', () => {
    const g = start();
    expect(g.house).toBeUndefined(); expect(g.s.stake).toBe(1); expect(g.player(0).candles).toBe(1); expect(g.player(0).hand.length).toBe(4);
    expect(g.s.rooms.map((r) => r.open)).toEqual([true, false, false]); expect(g.spaces(0)).toBe(ROOM_SPACES);
  });
  it('light one more candle every hour, for both', () => {
    const g = start('candle');
    for (let hour = 1; hour <= HOURS; hour++) { for (const s of SIDES) expect(g.player(s).candles).toBe(hour + 1); g.resolve([[], []]); }
  });
  it('light three more in the last hour only', () => {
    const g = start('finale');
    for (let hour = 1; hour <= HOURS; hour++) { for (const s of SIDES) expect(g.player(s).candles).toBe(hour === HOURS ? HOURS + 3 : hour); g.resolve([[], []]); }
  });
  it('deal two more cards, and a card that is due still comes on time', () => {
    const g = start('hands');
    for (const s of SIDES) { expect(g.player(s).hand.length).toBe(6); expect(g.player(s).deck.length).toBe(start().player(s).deck.length - 2); }
    const due = Object.values(CARDS).find((c) => c.due && !c.token);
    if (!due) return;
    const deck = [due.id, ...decks()[0].filter((id) => id !== due.id)].slice(0, 12), d = Game.create({ seed: 8, decks: [deck, deck], rooms: PLAIN, house: 'hands' });
    for (let hour = 1; hour < due.due!; hour++) { expect(d.player(0).hand.some((c) => c.def === due.id)).toBe(false); d.resolve([[], []]); }
    expect(d.player(0).hand.some((c) => c.def === due.id)).toBe(true);
  });
  it('open every room at once, and only once', () => {
    const g = start('open');
    expect(g.s.rooms.every((r) => r.open)).toBe(true);
    expect(g.takeEvents().filter((e) => e.t === 'open').map((e) => e.room)).toEqual([0, 1, 2]);
    g.resolve([[], []]); g.resolve([[], []]);
    expect(g.takeEvents().some((e) => e.t === 'open')).toBe(false);
  });
  it('raise what a match is worth', () => {
    const g = start('stakes'); expect(g.s.stake).toBe(2);
    g.retreat(1); expect(g.s.result).toMatchObject({ winner: 0, florins: 2 });
  });
  it('take 1 off cards that cost 5 or more', () => {
    const g = start('patron'), plain = start();
    for (const d of Object.values(CARDS).filter((x) => !x.token && !x.costShift)) {
      const cost = (x: Game) => x.costOf(x.make(0, d.id));
      expect(cost(g), d.id).toBe(cost(plain) - (d.cost >= 5 ? 1 : 0));
    }
  });
  it('give small cards 1 Power, and say where it comes from', () => {
    const g = start('small'), small = g.summon(0, 'milkmaid', 0)!, big = g.summon(1, Object.values(CARDS).find((c) => c.plain && c.cost >= 4)!.id, 0)!;
    const cheap = CARDS[small.def].cost <= 2;
    expect(partsOf(g, small).get('house')).toBe(cheap ? 1 : undefined); expect(partsOf(g, big).has('house')).toBe(false);
    expect(g.total(0, 0)).toBe(g.power(small)); expect(bonusOf(g, 0, 0).size).toBe(0);
  });
  it('leave space for three cards in a room', () => {
    const g = start('narrow');
    expect([0, 1, 2].map((r) => g.spaces(r))).toEqual([3, 3, 3]);
    for (let i = 0; i < 4; i++) g.summon(0, 'milkmaid', 0);
    expect(g.s.rooms[0].cards[0].length).toBe(3);
  });
  it('lend both sides the same big card, for 2 less', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed < 25; seed++) {
      const g = start('loan', seed), lent = SIDES.map((s) => g.player(s).hand.at(-1)!);
      expect(lent[0].def).toBe(lent[1].def); expect(CARDS[lent[0].def].cost).toBeGreaterThanOrEqual(5); expect(CARDS[lent[0].def].sketch).toBeFalsy();
      for (const c of lent) expect(c.costMod).toBe(-2);
      expect(g.takeEvents().filter((e) => e.t === 'give').length).toBe(2);
      seen.add(lent[0].def);
    }
    expect(seen.size).toBeGreaterThan(5);
  });
  it('hold up over whole matches, and look the same to a player as they are', () => {
    for (const [k, house] of Object.keys(HOUSE).entries()) for (const seed of [40 + k, 90 + k]) {
      const g = Game.create({ seed, decks: decks(seed), house }, true), trace = new Tracer(0), said: string[] = [];
      const check = (x: Game) => { expect(problems(x.s), house).toEqual([]); for (const e of x.takeEvents()) said.push(...trace.lines(e)); };
      check(g); playOut(seed, decks(seed), 'critic', { game: g, check });
      expect(g.s.result, house).toBeTruthy(); expect(said.filter((l) => l.includes('WARN')), house).toEqual([]);
    }
  }, 60_000);
});
