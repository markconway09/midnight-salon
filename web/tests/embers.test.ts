import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { problems } from '../src/engine/trace';
import type { Card, Intent, Side } from '../src/engine/types';

const blank = STARTER_DECKS[3].cards, QUIET = ['quiet-town', 'field-of-crows', 'lily-pond'];
/** Only the rooms named are open, so each test controls exactly what is on the table. */
function lab(...open: string[]): Game {
  const g = Game.create({ seed: 7, decks: [blank, blank], rooms: [...open, ...QUIET].slice(0, 3) });
  g.s.rooms.forEach((r, i) => { r.open = i < open.length; });
  g.s.hour = 3;
  for (const p of g.s.players) { p.hand = []; p.deck = []; p.candles = 20; p.purse = 3; }
  return g;
}
const put = (g: Game, side: Side, id: string, room = 0): Card => g.summon(side, id, room)!;
function play(g: Game, side: Side, what: string | Card, room = 0): Card {
  const c = typeof what === 'string' ? g.give(side, what)! : what, plan: Intent[] = [{ type: 'play', uid: c.uid, room }];
  g.player(side).candles = 40; g.s.hour = 3;
  g.resolve(side === 0 ? [plan, []] : [[], plan]);
  expect(problems(g.s)).toEqual([]);
  return c;
}
const P = (id: string) => CARDS[id].power;

describe('choosing what burns', () => {
  it('the Hungry Lion eats all your other cards here, and nobody else’s', () => {
    const g = lab(), a = put(g, 0, 'milkmaid'), b = put(g, 0, 'medusa'), away = put(g, 0, 'fifer', 1), e = put(g, 1, 'milkmaid');
    g.buff(a, 2);
    const lion = play(g, 0, 'hungry-lion');
    expect([a.room, b.room, away.room, e.room]).toEqual([-1, -1, 1, 0]);
    expect(g.raw(lion)).toBe(P('hungry-lion') + P('milkmaid') + 2 + P('medusa'));
  });
  it('and gains nothing from what won’t die, or from what comes out of the ashes', () => {
    const g = lab(), rhino = put(g, 0, 'rhinoceros'), h = put(g, 0, 'hydra');
    const lion = play(g, 0, 'hungry-lion');
    expect([rhino.room, h.room]).toEqual([0, -1]); expect(g.raw(lion)).toBe(P('hungry-lion') + P('hydra'));
    expect(g.table(0).filter((c) => c.def === 'hydra').length).toBe(2);
  });
  it('David takes the highest Cost, not the lowest Power, and keeps its Power', () => {
    const g = lab(), small = put(g, 0, 'milkmaid'), big = put(g, 0, 'medusa'), e = put(g, 1, 'red-dragon'); g.buff(small, 9);
    const d = play(g, 0, 'david');
    expect([small.room, big.room, e.room]).toEqual([0, -1, 0]); expect(g.raw(d)).toBe(P('david') + P('medusa'));
  });
  it('and between two that cost the same, he takes one, whichever it is', () => {
    const fates = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const g = lab(); g.s.rng = seed * 7919;
      const a = put(g, 0, 'phoenix'), b = put(g, 0, 'blind-caller'); g.buff(b, 5);
      const d = play(g, 0, 'david'), bird = b.room === 0; // the Phoenix may rise right here, so it’s the other one that tells
      expect([a.room >= 0, g.raw(a)]).toEqual([true, P('phoenix') + (bird ? 3 : 0)]);
      expect(g.raw(d)).toBe(P('david') + (bird ? P('phoenix') : P('blind-caller') + 5));
      fates.add(bird ? 'phoenix' : 'caller');
    }
    expect(fates.size).toBe(2);
  });
  it('the Phoenix rises in the space it leaves when every other room is full', () => {
    const fill = (g: Game, room: number) => { while (g.hasSpace(room, 0)) put(g, 0, 'milkmaid', room); };
    // Its own room is full too, so the only space on the table is the one it was standing in.
    let g = lab(), p = put(g, 0, 'phoenix'); for (const r of [0, 1, 2]) fill(g, r);
    g.destroy(p);
    expect([p.room, g.raw(p), g.at(0, 0).length]).toEqual([0, P('phoenix') + 3, g.spaces(0)]);
    expect(g.player(0).destroyed).toEqual([]); expect(g.player(0).stats.destroyed).toBe(1);
    // It can do it again, and a card that eats it still gets its Power.
    g.destroy(p); expect([p.room, g.raw(p)]).toEqual([0, P('phoenix') + 6]);
    g = lab(); p = put(g, 0, 'phoenix'); fill(g, 1); fill(g, 2);
    const d = play(g, 0, 'david');
    expect([p.room, g.raw(p), g.raw(d)]).toEqual([0, P('phoenix') + 3, P('david') + P('phoenix')]);
    // With space everywhere, any room will do, the one it died in included.
    const seen = new Set<number>();
    for (let seed = 1; seed <= 24; seed++) { g = lab(); g.s.rng = seed * 7919; p = put(g, 0, 'phoenix'); g.destroy(p); seen.add(p.room); }
    expect([...seen].sort()).toEqual([0, 1, 2]);
  });
  it('the Ogre eats every 1-Cost card here on both sides, and discounts don’t fool him', () => {
    const g = lab(), a = put(g, 0, 'milkmaid'), b = put(g, 1, 'fifer'), c = put(g, 1, 'medusa'), away = put(g, 1, 'milkmaid', 1);
    const cheap = put(g, 1, 'boy-in-red'); g.recost(cheap, -1);
    play(g, 0, 'ogre');
    expect([a, b].map((x) => x.room)).toEqual([-1, -1]); expect([c, cheap, away].map((x) => x.room)).toEqual([0, 0, 1]);
  });
  it('but the Night Watch keeps its side safe', () => {
    const g = lab(), a = put(g, 0, 'milkmaid'), b = put(g, 1, 'milkmaid'); put(g, 1, 'night-watch');
    play(g, 0, 'ogre'); expect([a.room, b.room]).toEqual([-1, 0]);
  });
  it('Sardanapalus burns only the cards that want to burn, in every room', () => {
    const g = lab(), m = put(g, 0, 'milkmaid'), blower = put(g, 0, 'ember-blower'), k = put(g, 0, 'koschei', 1), d = put(g, 0, 'daphne', 2), e = put(g, 1, 'ember-blower');
    const s = play(g, 0, 'sardanapalus');
    expect([m.room, blower.room, e.room, s.room]).toEqual([0, -1, 0, 0]);
    expect(g.player(0).hand).toContain(k); expect(g.raw(k)).toBe(2 * P('koschei')); expect(d.repaints).toBe(1);
    const all = Object.values(CARDS).filter((c) => !c.token && /when(ever)? this is destroyed|if this would be destroyed/i.test(c.text)).map((c) => c.id).sort();
    expect(all).toEqual(Object.values(CARDS).filter((c) => !c.token && (c.onDestroyed || c.slips)).map((c) => c.id).sort());
  });
  it('and leaves alone what has been turned to stone', () => {
    const g = lab(), b = put(g, 0, 'ember-blower'); b.stone = true; play(g, 0, 'sardanapalus'); expect(b.room).toBe(0);
  });
  it('Saturn eats the last card you played here, for twice its Cost or its Power', () => {
    const g = lab(), first = play(g, 0, 'medusa'), last = play(g, 0, 'figs-and-bread'), brought = put(g, 0, 'the-infanta'), e = play(g, 1, 'red-dragon'), away = play(g, 0, 'milkmaid', 1);
    const s = play(g, 0, 'saturn');
    expect([first, last, brought, e, away].map((c) => c.room)).toEqual([0, -1, 0, 0, 1]); expect(g.raw(s)).toBe(P('saturn') + 2 * CARDS['figs-and-bread'].cost);
    const t = play(g, 0, 'saturn'); expect(s.room).toBe(-1); expect(g.raw(t)).toBe(P('saturn') + 2 * (P('saturn') + 2 * CARDS['figs-and-bread'].cost));
  });
  it('and passes over the ones that have gone, or were never played here', () => {
    const g = lab(), a = play(g, 0, 'medusa'), b = play(g, 0, 'milkmaid'); g.destroy(b);
    const s = play(g, 0, 'saturn'); expect(a.room).toBe(-1); expect(g.raw(s)).toBe(P('saturn') + 2 * P('medusa'));
    const h = lab(), x = put(h, 0, 'medusa'), z = play(h, 0, 'saturn'); expect(x.room).toBe(0); expect(h.raw(z)).toBe(P('saturn'));
  });
  it('a Distorted card counts at its new Cost, for every card that asks', () => {
    const g = lab(), bread = put(g, 0, 'figs-and-bread'), grown = put(g, 0, 'milkmaid'); put(g, 0, 'fifer'); g.buff(grown, 2);
    expect([g.price(bread), g.price(grown)]).toEqual([7, 1]);
    g.distort(bread); g.distort(grown); expect([g.price(bread), g.price(grown)]).toEqual([1, 3]);
    expect([g.power(bread), g.power(grown)]).toEqual([7 + 1, 1]); // the Fifer cheers on the 1-Cost one
    g.distort(grown); expect(g.price(grown)).toBe(1);
  });
});
