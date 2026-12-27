import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { problems } from '../src/engine/trace';
import type { Card, Intent, Side } from '../src/engine/types';

const blank = STARTER_DECKS[3].cards;
function lab(hour = 3): Game {
  const g = Game.create({ seed: 11, decks: [blank, blank], rooms: ['quiet-town', 'field-of-crows', 'lily-pond'] });
  g.s.rooms.forEach((r) => { r.open = false; });
  g.s.hour = hour;
  for (const p of g.s.players) { p.hand = []; p.deck = []; p.candles = 20; p.purse = hour; }
  return g;
}
const put = (g: Game, side: Side, id: string, room = 0): Card => g.summon(side, id, room)!;
function play(g: Game, side: Side, ...what: (string | Card)[]): Card[] {
  const cs = what.map((x) => (typeof x === 'string' ? g.give(side, x)! : x)), plan: Intent[] = cs.map((c) => ({ type: 'play', uid: c.uid, room: 0 }));
  g.player(side).candles = 20;
  g.resolve(side === 0 ? [plan, []] : [[], plan]);
  expect(problems(g.s)).toEqual([]);
  return cs;
}
const rest = (g: Game) => { g.resolve([[], []]); expect(problems(g.s)).toEqual([]); };

describe('Power for the next card', () => {
  it('+2 from the Drummer Boy, twice if he does it twice', () => {
    let g = lab(); const [, b, c] = play(g, 0, 'drummer-boy', 'goose-girl', 'fifer');
    expect([g.raw(b), g.raw(c)]).toEqual([CARDS['goose-girl'].power + 2, CARDS.fifer.power]);
    g = lab(); put(g, 0, 'priestess-of-fumes'); const [boy, d] = play(g, 0, 'drummer-boy', 'fifer');
    expect([g.raw(d), boy.mark]).toEqual([CARDS.fifer.power + 4, 0]);
  });
  it('all that Saint Martin has, as it was when he was unveiled', () => {
    const g = lab(), m = g.give(0, 'saint-martin')!; g.buff(m, 3);
    play(g, 0, m); expect(m.mark).toBe(7); g.buff(m, 5); g.destroy(m);
    const [c] = play(g, 0, 'fifer'); expect(g.raw(c)).toBe(CARDS.fifer.power + 7);
  });
  it('nothing if he has nothing to give', () => {
    const g = lab(), m = g.give(0, 'saint-martin')!; g.buff(m, -6);
    play(g, 0, m); expect(g.player(0).vows).toEqual([]);
  });
});

describe('candles', () => {
  it('the Candle Thief takes one whenever they have extra, like the one the Fire Thief gives them', () => {
    const g = lab(3), t = put(g, 0, 'candle-thief');
    rest(g); expect([g.player(0).candles, g.player(1).candles, g.raw(t)]).toEqual([4, 4, 2]);
    play(g, 0, 'fire-thief'); expect([g.player(0).candles, g.player(1).candles, g.raw(t)]).toEqual([5 + 2 + 1, 5, 3]);
  });
  it('two thieves can’t take the same one', () => {
    const g = lab(3), ts = [put(g, 0, 'candle-thief'), put(g, 0, 'candle-thief')]; g.candles(1, 1);
    rest(g); expect([g.player(0).candles, g.player(1).candles, ts.map((t) => g.raw(t)).sort()]).toEqual([5, 4, [2, 3]]);
  });
  it('the Orrery Master sets yours to his Power, and they go up from there', () => {
    const g = lab(4); g.player(0).bonus = 0;
    play(g, 0, 'orrery-master'); expect(g.player(0).candles).toBe(6);
    rest(g); expect(g.player(0).candles).toBe(7);
    const h = lab(3), m = h.give(0, 'orrery-master')!; h.buff(m, 2); expect(CARDS['orrery-master'].outlook!(h, m, 0)).toEqual({ text: 'You’d get 8 candles next hour', good: true });
    play(h, 0, m); expect(h.player(0).candles).toBe(8);
  });
  it('the Nightmare makes nothing dearer than 6', () => {
    const g = lab(3); g.give(1, 'milkmaid'); g.give(1, 'red-dragon'); g.give(1, 'typhoeus'); g.give(1, 'king-solomon');
    const before = g.player(1).hand.map((c) => g.costOf(c)); play(g, 0, 'nightmare');
    expect(g.player(1).hand.map((c) => g.costOf(c))).toEqual(before.map((n) => (n < 6 ? n + 1 : n)));
  });
});

describe('shifting shapes', () => {
  it('the Chameleon has other numbers every hour in your hand, and keeps the last ones on the table', () => {
    const g = lab(1), c = g.give(0, 'chameleon')!, seen = new Set<string>(); g.buff(c, 2);
    for (let i = 0; i < 40; i++) { g.s.hour = 1; rest(g); expect([c.cost >= 0 && c.cost <= 3, c.base >= 2 && c.base <= 10, c.mod]).toEqual([true, true, 2]); seen.add(`${c.cost}/${c.base}`); }
    expect(seen.size).toBeGreaterThan(12);
    const [cost, base] = [c.cost, c.base]; play(g, 0, c); expect([c.room, c.cost, c.base]).toEqual([0, cost, base]);
  });
  it('and nobody but you is told', () => {
    const g = lab(1); g.give(0, 'chameleon'); rest(g);
    expect(g.viewFor(1).players[0].hand.map((c) => [c.def, c.cost, c.base])).toEqual([['hidden', 0, 0]]);
  });
  it('the Changeling is somebody dearer every hour, and goes on until nothing is', () => {
    const g = lab(1), [c] = play(g, 0, 'changeling');
    for (const cost of [2, 3, 4, 5, 6]) {
      expect([c.cost, c.dream]).toEqual([cost, 'changeling']); expect(g.raw(c)).toBeGreaterThanOrEqual(0); expect(g.def(c).hour).toBe(CARDS.changeling.hour);
      expect(g.def(c).display).toBeUndefined();
      if (cost < 6) rest(g);
    }
    expect(g.player(0).stats.repaints).toBe(5);
  });
});

describe('the other side’s cards', () => {
  it('the Beguiler leads the top card of their deck to your side, and it does its thing for you', () => {
    const g = lab(), top = g.make(1, 'milkmaid'), next = g.make(1, 'fifer'); g.player(1).deck = [g.make(1, 'piece-of-turf'), top, next]; const h = g.give(0, 'goose')!;
    play(g, 0, 'the-beguiler');
    expect([top.room, top.owner, top.created, g.raw(h)]).toEqual([0, 0, true, 4]); expect(next.owner).toBe(1);
  });
  it('unless the Night Watch is on, or your side is full', () => {
    let g = lab(), top = g.make(1, 'milkmaid'); g.player(1).deck = [top]; put(g, 1, 'night-watch', 1);
    play(g, 0, 'the-beguiler'); expect(top.owner).toBe(1);
    g = lab(); top = g.make(1, 'milkmaid'); g.player(1).deck = [top]; for (let i = 0; i < 3; i++) put(g, 0, 'goose');
    play(g, 0, 'the-beguiler'); expect(top.owner).toBe(1);
  });
  it('the Vacuum Philosopher stops both sides', () => {
    const g = lab(); put(g, 0, 'vacuum-philosopher'); const h = g.give(0, 'goose')!;
    play(g, 0, 'milkmaid'); expect(g.raw(h)).toBe(1);
  });
  it('the Apotheosis of War counts both lost piles, as they are now', () => {
    const g = lab(), a = put(g, 0, 'milkmaid'), b = put(g, 1, 'red-dragon', 1), w = put(g, 0, 'apotheosis-of-war'); g.buff(b, 2);
    expect(g.power(w)).toBe(0); g.destroy(a); g.destroy(b); g.discard(g.give(1, 'fifer')!);
    expect(g.power(w)).toBe(CARDS.milkmaid.power + CARDS['red-dragon'].power + 2 + CARDS.fifer.power);
    expect(new Game(g.viewFor(1)).power(new Game(g.viewFor(1)).find(w.uid)!)).toBe(g.power(w));
  });
});

describe('Sketches that only one card brings', () => {
  it('can come from the Jealous Enchantress too', () => {
    const g = lab(1), seen = new Set<string>(); put(g, 0, 'cup-enchantress');
    for (let i = 0; i < 160; i++) { g.s.hour = 1; rest(g); for (const c of g.player(0).hand.splice(0)) seen.add(c.def); }
    expect(['tale-net', 'prophecy-fire', 'rune-ash', 'pact'].filter((id) => seen.has(id)).length).toBeGreaterThanOrEqual(3);
    expect([...seen].every((id) => CARDS[id].sketch)).toBe(true);
  });
  it('Scheherazade grows with her own Tales, and with no other Sketch', () => {
    const g = lab(), s = put(g, 0, 'scheherazade', 1), was = g.raw(s);
    play(g, 0, 'piece-of-turf'); expect(g.raw(s)).toBe(was); play(g, 0, 'tale-dawn'); expect(g.raw(s)).toBe(was + 1);
  });
});
