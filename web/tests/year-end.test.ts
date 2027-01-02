import { describe, expect, it } from 'vitest';
import { CARDS, COLLECTION, printedOn } from '../src/engine/cards';
import { boostsOf } from '../src/engine/draft';
import { Game } from '../src/engine/game';
import { problems, untold } from '../src/engine/trace';
import { type Card, type Intent, type Side } from '../src/engine/types';
import { reasons } from '../src/ui/why';
import { playOut } from './play';

// The second round of 31 December 2026: every change of Power on a line of its own, nine cards with new rules, and four new cards.
const blank = 'old-shoes stone-hercules drowning-dog hanging-quince liberty minotaur morning-star young-bacchus drinking-horn great-bouquet sunflowers goose-girl'.split(' '), QUIET = ['quiet-town', 'field-of-crows', 'lily-pond'];
function lab(room = 'quiet-town', hour = 3): Game {
  const g = Game.create({ seed: 11, decks: [blank, blank], rooms: [room, ...QUIET.filter((r) => r !== room)].slice(0, 3) });
  g.s.rooms.forEach((r) => { r.open = true; }); g.s.hour = hour;
  for (const p of g.s.players) { p.hand = []; p.deck = []; p.candles = 40; p.purse = 3; }
  return g;
}
const put = (g: Game, side: Side, id: string, room = 0, power?: number): Card => { const c = g.summon(side, id, room)!; if (power !== undefined) g.setPower(c, power); return c; };
const hold = (g: Game, side: Side, id: string): Card => g.give(side, id)!;
const stock = (g: Game, side: Side, ...ids: string[]): Card[] => ids.map((id) => { const c = g.make(side, id); g.player(side).deck.push(c); return c; });
function hour(g: Game, mine: Intent[] = [], theirs: Intent[] = [], candles = 40): void { for (const p of g.s.players) p.candles = candles; g.resolve([mine, theirs]); expect([...problems(g.s), ...untold(g.s)]).toEqual([]); }
function play(g: Game, side: Side, id: string | Card, room = 0): Card {
  const c = typeof id === 'string' ? hold(g, side, id) : id, i: Intent[] = [{ type: 'play', uid: c.uid, room }];
  hour(g, side ? [] : i, side ? i : []); return c;
}
const P = (id: string) => CARDS[id].power;

describe('where a card’s Power comes from', () => {
  it('has a line for every change, also when the same card is behind several', () => {
    const g = lab(), c = put(g, 0, 'pig', 0), by = put(g, 0, 'lamp-keeper', 1), foe = put(g, 1, 'judith', 1);
    g['as']({ src: by.uid }, () => { g.buff(c, 2); g.buff(c, 2); }); g['as']({ src: foe.uid }, () => g.buff(c, -3)); g['as']({ srcRoom: 0 }, () => g.buff(c, 1)); g['by'](c, () => g.buff(c, 4));
    expect(reasons(c)).toEqual([['Printed on the card', P('pig')], ['Lamp Keeper', 2], ['Lamp Keeper', 2], [CARDS.judith.name, -3], [g.rule(0)!.name, 1], ['Its own ability', 4]]);
  });
  it('names each enhancement from a draft and the augment', () => {
    const g = Game.create({ seed: 3, decks: [blank, blank], boosts: [boostsOf({ 'old-shoes': ['varnish', 'light-frame', 'varnish', 'grand-opening'] }), {}], rooms: QUIET });
    const c = [...g.player(0).hand, ...g.player(0).deck].find((x) => x.def === 'old-shoes')!;
    expect(reasons(c)).toEqual([['Printed on the card', P('old-shoes')], ['Fresh Varnish', 2], ['Fresh Varnish', 2]]);
    g.player(0).hand = [c]; g.player(0).deck = g.player(0).deck.filter((x) => x !== c); g.s.rooms.forEach((r) => { r.open = true; }); play(g, 0, c, 0);
    expect(reasons(c).at(-1)).toEqual(['Grand Opening', 3]);
  });
  it('goes along with a copy, starts again with a 1/1 one, and says what a Distort did', () => {
    const g = lab(), c = put(g, 0, 'pig', 0); g.buff(c, 3); const x = g.copyOf(c, 0), y = g.redone(g.copyOf(c, 0), 1, 1); g.arrive(0, x, 1); g.arrive(0, y, 2);
    expect(reasons(x).map(([, n]) => n)).toEqual([P('pig'), 3]); expect(reasons(y).map(([, n]) => n)).toEqual([1]);
    g.distort(c); expect(reasons(c).at(-1)![0]).toBe('Distort'); expect([...problems(g.s), ...untold(g.s)]).toEqual([]);
  });
  it('adds up in matches between decks of any cards at all, and stays hidden with a card that is', () => {
    const ids = COLLECTION.map((d) => d.id); let changes = 0;
    for (let k = 0; k < 40; k++) {
      const pick = (n: number) => Array.from({ length: 12 }, (_, i) => ids[(k * 24 + n * 12 + i * 31 + k * k) % ids.length]).filter((x, i, a) => a.indexOf(x) === i), pad = (d: string[]) => [...d, ...ids.filter((x) => !d.includes(x))].slice(0, 12);
      playOut(900 + k, [pad(pick(0)), pad(pick(1))], 'visitor', { check: (g) => {
        expect([...problems(g.s), ...untold(g.s)]).toEqual([]);
        for (const c of g.table()) { changes += c.log?.length ?? 0; expect(reasons(c).some(([who]) => who === 'Another effect' || !who)).toBe(false); }
        const v = g.viewFor(0); for (const c of [...v.players[1].hand, ...v.players[1].deck]) if (c.def === 'hidden') expect(c.log).toBeUndefined();
      } });
    }
    expect(changes).toBeGreaterThan(200);
  }, 60_000);
});

describe('nine cards with new rules', () => {
  it('has the new numbers', () => {
    expect(['broken-pitcher', 'seated-demon', 'pestilence', 'regatta-dog', 'tax-gatherers', 'astronomer', 'umibozu', 'amaterasu', 'night-vigil', 'hagglers', 'guide-of-souls', 'great-comet', 'garden-of-death'].map((id) => `${CARDS[id].cost}/${CARDS[id].power}`))
      .toEqual(['2/6', '5/10', '5/7', '2/1', '3/6', '2/3', '6/20', '2/2', '2/2', '2/2', '6/6', '7/4', '1/2']);
  });
  it('The Broken Pitcher lets the opponent draw, and the Seated Demon throws your hand away for nothing', () => {
    const g = lab(); stock(g, 1, 'pig', 'goose', 'pig'); play(g, 0, 'broken-pitcher'); expect(g.player(1).hand).toHaveLength(2);
    hold(g, 0, 'old-shoes'); hold(g, 0, 'pig'); const d = play(g, 0, 'seated-demon', 1); expect([g.raw(d), g.player(0).discard.length, g.player(0).hand.length]).toEqual([10, 2, 0]);
  });
  it('Umibōzu waits for a card to be moved, on either side', () => {
    const g = lab(), u = hold(g, 0, 'umibozu'); expect(g.whyNotPlay(0, u, 0)).toMatch(/moved last hour/); hour(g); expect(g.whyNotPlay(0, u, 0)).toMatch(/moved last hour/);
    const r = put(g, 1, 'reverend-on-ice', 0); hour(g, [], [{ type: 'move', uid: r.uid, room: 1 }]); g.player(0).candles = 9;
    expect(g.whyNotPlay(0, u, 0)).toBeNull(); hour(g); expect(g.whyNotPlay(0, u, 0)).toMatch(/moved last hour/);
  });
  it('Amaterasu gives the night a seventh hour, but not after the Last Supper', () => {
    const g = lab('quiet-town', 5); expect(g.dawn).toBe(6); const a = play(g, 0, 'amaterasu'); expect([g.s.hour, g.dawn]).toEqual([6, 7]); g.destroy(a); expect(g.dawn).toBe(7);
    hour(g); expect([g.s.hour, g.s.result, g.s.players[0].candles]).toEqual([7, null, 7]); hour(g); expect(g.s.result).not.toBeNull();
    const h = lab('quiet-town', 4); play(h, 0, 'amaterasu'); play(h, 1, 'amaterasu'); expect(h.dawn).toBe(7);
    const late = lab('quiet-town', 6); play(late, 0, 'amaterasu'); expect([late.s.hour, !!late.s.result]).toEqual([6, true]);
    const x = lab('last-supper', 3); play(x, 0, 'amaterasu', 1); expect(x.dawn).toBe(5); hour(x); hour(x); expect([x.s.hour, !!x.s.result]).toEqual([5, true]);
  });
  it('Pestilence counts every loss again, on both sides and in every room', () => {
    const g = lab(), a = put(g, 1, 'pig', 0), b = put(g, 0, 'pig', 1), ok = put(g, 1, 'great-bouquet', 2); const n = P('pig');
    g.buff(a, -n - 2); g.buff(b, 1); g.buff(b, -n - 3); g.buff(ok, -1); const p = put(g, 0, 'pestilence', 2);
    expect([a, b, ok].map((c) => g.power(c))).toEqual([-2 - (n + 2), -2 - (n + 3), P('great-bouquet') - 2]);
    expect(g.parts(a).at(-1)).toEqual({ n: -n - 2, from: p }); g.petrify(p); expect(g.power(a)).toBe(-2);
  });
  it('The Regatta Dog counts everybody here, and Night Vigil gives one candle for any left', () => {
    const g = lab(), d = put(g, 0, 'regatta-dog', 0); put(g, 0, 'pig', 0); put(g, 1, 'pig', 0); put(g, 1, 'pig', 1); expect(g.power(d)).toBe(3);
    put(g, 0, 'night-vigil', 1); hour(g, [], [], 3); expect(g.player(0).candles).toBe(g.s.hour + 1); hour(g, [], [], 0); expect(g.player(0).candles).toBe(g.s.hour);
  });
});

describe('four new cards', () => {
  it('The Hagglers knock 1 off cards printed weaker than they cost', () => {
    const g = lab(); put(g, 0, 'hagglers'); const cost = (id: string, side: Side = 0) => g.costOf(hold(g, side, id));
    expect([cost('selene'), cost('second'), cost('pig'), cost('last-sword'), cost('selene', 1)]).toEqual([4, 1, CARDS.pig.cost, CARDS['last-sword'].cost, 5]);
    const s = hold(g, 0, 'sun-king'); g.buff(s, 9); expect(g.costOf(s)).toBe(4); expect(printedOn(s)).toEqual([5, 0]);
  });
  it('The Guide of Souls comes back stronger, and wakes a lost card with that Power elsewhere', () => {
    const g = lab(), c = hold(g, 0, 'guide-of-souls'); g.discard(c); expect(g.player(0).hand).toContain(c); expect(g.raw(c)).toBe(8);
    const [x] = stock(g, 0, 'guide-of-souls'); g.bury(0, x); expect([g.player(0).hand.includes(x), g.raw(x)]).toEqual([true, 8]); g.player(0).hand = [c];
    const y = put(g, 0, 'pig', 1); g.destroy(y); play(g, 0, c, 0); expect([y.room > 0, g.raw(y)]).toEqual([true, 8]); expect(reasons(y).at(-1)![0]).toBe('The Guide of Souls');
    // Its Unveil comes after that, so what it gains then is on top.
    const h = lab(), d = hold(h, 0, 'guide-of-souls'), z = put(h, 0, 'old-troll', 1); h.destroy(z); play(h, 0, d, 0); expect([z.room > 0, h.raw(z)]).toEqual([true, 7]);
  });
  it('The Great Comet gets cheaper and stronger, unless there’s no space in hand', () => {
    const g = lab(), c = hold(g, 0, 'great-comet'); g.discard(c); g.discard(c); expect([g.costOf(c), g.raw(c)]).toEqual([5, 12]);
    while (g.give(0, 'pig')); const [x] = stock(g, 0, 'great-comet'); g.bury(0, x); expect(g.player(0).discard).toContain(x); expect(g.raw(x)).toBe(4);
  });
  it('The Garden of Death buries the cheapest card in each deck', () => {
    const g = lab(); stock(g, 0, 'great-bouquet', 'old-shoes', 'sunflowers'); stock(g, 1, 'great-bouquet', 'second'); const p = play(g, 0, 'garden-of-death');
    expect([g.player(0).discard.map((c) => c.def), g.player(1).discard.map((c) => c.def), p.room]).toEqual([['old-shoes'], ['second'], 0]);
  });
});
