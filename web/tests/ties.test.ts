import { describe, expect, it } from 'vitest';
import { ARCANA, CARDS } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { ROOM_LIST } from '../src/engine/rooms';
import { problems } from '../src/engine/trace';
import type { Card, Intent, Side } from '../src/engine/types';

const blank = STARTER_DECKS[3].cards, QUIET = ['quiet-town', 'field-of-crows', 'lily-pond'];
function lab(...open: string[]): Game {
  const g = Game.create({ seed: 7, decks: [blank, blank], rooms: [...open, ...QUIET].slice(0, 3) });
  g.s.rooms.forEach((r, i) => { r.open = i < open.length; });
  g.s.hour = 3;
  for (const p of g.s.players) { p.hand = []; p.deck = []; p.candles = 20; p.purse = 3; }
  return g;
}
/** Plain cards with exactly this much Power. */
const plain = (g: Game, side: Side, room: number, ...powers: number[]): Card[] => powers.map((n) => { const c = g.summon(side, 'stroller', room)!; c.base = n; return c; });
const deal = (g: Game, side: Side, ...ids: string[]) => ids.map((id) => g.give(side, id)!);
function play(g: Game, side: Side, id: string, room = 0): Card {
  const c = g.give(side, id)!, plan: Intent[] = [{ type: 'play', uid: c.uid, room }];
  g.player(side).candles = 40; g.s.hour = 3;
  g.resolve(side === 0 ? [plan, []] : [[], plan]);
  expect(problems(g.s)).toEqual([]);
  return c;
}
const where = (cs: Card[]) => cs.map((c) => c.room), powers = (g: Game, cs: Card[]) => cs.map((c) => g.raw(c));

/** The only cards that hit every card that ties. All the others pick one of them, and rooms always hit them all. */
const ALL = ['second-thoughts', 'watching-eye', 'upside-down', 'lute-player', 'proportions', 'banner-stitcher', 'gale-maiden', 'alchemist', 'poor-poet', 'three-riders', 'stolen-seascape', 'pact'];

describe('Ace up the Sleeve', () => {
  it('wins level rooms and level duels for its owner, and two of them cancel out', () => {
    const g = lab('quiet-town', 'field-of-crows', 'lily-pond'), [a] = plain(g, 0, 0, 5), [b] = plain(g, 1, 0, 5); expect(g.winning(0)).toBeNull(); expect(g.duel(a, b)).toBe(0);
    const ace = g.summon(0, 'ace-up-sleeve', 1)!; expect([g.winning(0), g.winning(1), g.winning(2)]).toEqual([0, 0, 0]); expect([g.duel(a, b), g.duel(b, a)]).toEqual([1, -1]); expect(g.trump()).toBe(ace);
    g.buff(b, 1); expect(g.winning(0)).toBe(1); expect(g.duel(a, b)).toBe(-1); g.buff(b, -1);
    const other = g.summon(1, 'ace-up-sleeve', 1)!; expect(g.winning(0)).toBeNull(); expect(g.duel(a, b)).toBe(0); expect(g.trump()).toBeUndefined();
    g.destroy(ace); expect(g.winning(0)).toBe(1); other.snuffed = true; expect(g.winning(0)).toBeNull();
  });
  it('doesn’t win a room that nobody has seen yet', () => { const g = lab('quiet-town'); g.summon(0, 'ace-up-sleeve', 0); expect([g.winning(1), g.winning(2)]).toEqual([null, null]); });
});

describe('a card that says “card” hits one of those that tie', () => {
  const changed = (g: Game, cs: Card[], was: number) => cs.filter((c) => g.raw(c) !== was).length;
  it('when your opponent’s cards are weakened, moved, stolen or destroyed', () => {
    let g = lab(), foes = plain(g, 1, 0, 5, 5, 2);
    play(g, 0, 'philtre-maker'); expect(powers(g, foes).sort()).toEqual([2, 2, 5]);
    g = lab(); foes = plain(g, 1, 0, 4, 4, 9); play(g, 0, 'the-widow'); expect(where(foes).sort()).toEqual([-1, 0, 0]); expect(foes[2].room).toBe(0);
    g = lab(); foes = plain(g, 1, 0, 1, 1, 9); play(g, 0, 'abduction'); expect(where(foes).sort()).toEqual([-1, 0, 0]); expect(g.player(1).hand).toHaveLength(1);
    g = lab('quiet-town', 'field-of-crows'); foes = plain(g, 1, 0, 7, 7, 1); play(g, 0, 'snake-charmer'); expect(foes.filter((c) => c.room !== 0)).toHaveLength(1); expect(foes[2].room).toBe(0);
  });
  it('once in each room, for those that look at several', () => {
    let g = lab('quiet-town', 'field-of-crows', 'lily-pond'), foes = [0, 1, 2].map((r) => plain(g, 1, r, 5, 5));
    play(g, 0, 'writing-on-the-wall'); expect(foes.map((cs) => changed(g, cs, 5))).toEqual([1, 1, 1]);
    g = lab('quiet-town', 'field-of-crows', 'lily-pond'); const own = [0, 1, 2].map((r) => plain(g, 0, r, 1, 1)); play(g, 0, 'reaper'); expect(own.map((cs) => cs.filter((x) => x.room < 0).length)).toEqual([1, 1, 1]);
  });
  it('when your own cards are returned, turned to stone or raised', () => {
    let g = lab(), own = plain(g, 0, 0, 1, 1, 6); play(g, 0, 'curtain-call'); expect(where(own).sort()).toEqual([-1, 0, 0]); expect(g.player(0).hand).toHaveLength(1);
    g = lab(); own = plain(g, 0, 0, 1, 1, 6); play(g, 0, 'stone-hercules'); expect(own.filter((c) => c.stone)).toHaveLength(1); expect(own[2].stone).toBeFalsy();
    g = lab(); own = plain(g, 0, 0, 1, 1, 6); play(g, 0, 'piece-of-turf'); expect(powers(g, own).sort()).toEqual([2, 3, 7]);
    g = lab(); own = plain(g, 0, 0, 1, 1, 6); play(g, 0, 'puck'); expect(own.reduce((n, c) => n + c.repaints, 0)).toBe(1);
  });
  it('in your hand, by Cost and by Power', () => {
    let g = lab(), [a, b, c] = deal(g, 0, 'hanging-quince', 'great-bouquet', 'great-bouquet');
    play(g, 0, 'cenotaph'); expect(g.costOf(a)).toBe(3); expect([b, c].map((x) => g.costOf(x)).sort()).toEqual([4, 6]);
    g = lab(); [a, b, c] = deal(g, 0, 'old-shoes', 'wild-strawberries', 'hanging-quince'); play(g, 0, 'blind-caller'); expect(g.player(0).hand).toHaveLength(2); expect(g.player(0).hand).toContain(c);
    g = lab(); [a, b, c] = deal(g, 0, 'old-shoes', 'hanging-quince', 'hanging-quince'); play(g, 0, 'moneylender'); const n = CARDS['hanging-quince'].power; expect(powers(g, [b, c]).sort((x, y) => x - y)).toEqual([n, n + 4]); expect(g.raw(a)).toBe(CARDS['old-shoes'].power);
  });
  it('and pays for that one only', () => {
    let g = lab(); plain(g, 0, 0, 1, 1, 6);
    expect(g.raw(play(g, 0, 'flea-wraith'))).toBe(CARDS['flea-wraith'].power + 4); expect(g.at(0, 0)).toHaveLength(3);
    g = lab(); plain(g, 0, 0, 2, 2); const own = plain(g, 0, 0, 7); play(g, 0, 'calavera'); expect(g.raw(own[0])).toBe(9);
    g = lab(); plain(g, 0, 0, 3, 4); expect([CARDS.david.power + 3, CARDS.david.power + 4]).toContain(g.raw(play(g, 0, 'david')));
  });
  it('King Arthur sends one of them back for a card from the deck', () => {
    const g = lab('quiet-town', 'field-of-crows', 'lily-pond'); g.player(0).deck = ['old-shoes', 'hanging-quince', 'sunflowers'].map((id) => g.make(0, id));
    const own = plain(g, 0, 1, 1, 1), c = g.summon(0, 'king-arthur', 0)!; g.trigger(c);
    expect(where(own).sort()).toEqual([-1, 1]); expect(g.at(1, 0)).toHaveLength(2); expect(g.player(0).deck).toHaveLength(3);
  });
  it('and it’s chance which one', () => {
    const hit = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) { const g = lab(); g.s.rng = seed * 7919; const foes = plain(g, 1, 0, 5, 5, 5); play(g, 0, 'philtre-maker'); hit.add(foes.findIndex((c) => g.raw(c) === 2)); }
    expect([...hit].sort()).toEqual([0, 1, 2]);
  });
  it('a card alone at the top or bottom is always the one', () => {
    for (let seed = 1; seed <= 10; seed++) { const g = lab(); g.s.rng = seed * 7919; const foes = plain(g, 1, 0, 5, 9, 5); play(g, 0, 'philtre-maker'); expect(powers(g, foes)).toEqual([5, 6, 5]); }
  });
});

describe('a card that says “card(s)” hits every one that ties', () => {
  it('here', () => {
    let g = lab(), own = plain(g, 0, 0, 1, 1, 6);
    play(g, 0, 'alchemist'); expect(powers(g, own)).toEqual([6, 6, 6]);
    g = lab(); own = plain(g, 0, 0, 1, 1, 6); play(g, 0, 'second-thoughts'); expect(own.map((c) => c.repaints)).toEqual([1, 1, 0]);
    g = lab(); own = plain(g, 0, 0, 1, 1, 6); play(g, 0, 'watching-eye'); expect(powers(g, own)).toEqual([4, 4, 6]);
    g = lab(); own = plain(g, 0, 0, 1, 1, 6); play(g, 0, 'upside-down'); expect(own.map((c) => c.distorts)).toEqual([1, 1, 0]);
    g = lab(); own = plain(g, 0, 0, 2, 2, 6); play(g, 0, 'lute-player'); expect(where(own)).toEqual([-1, -1, 0]); expect(g.player(0).hand).toHaveLength(2);
    g = lab(); own = plain(g, 0, 0, 0, 0, 6); play(g, 0, 'banner-stitcher'); expect(powers(g, own)).toEqual([2, 2, 6]);
    g = lab(); own = plain(g, 0, 0, 1, 1, 6); g.give(0, 'mephistopheles'); play(g, 0, 'pact'); expect(where(own)).toEqual([-1, -1, 0]);
  });
  it('in the other rooms', () => {
    let g = lab('quiet-town', 'field-of-crows', 'lily-pond'), own = plain(g, 0, 1, 1, 1, 6);
    play(g, 0, 'gale-maiden'); expect(where(own)).toEqual([0, 0, 1]);
    g = lab('quiet-town', 'field-of-crows', 'lily-pond'); own = plain(g, 0, 1, 5, 5, 2); play(g, 0, 'three-riders'); expect(powers(g, own)).toEqual([9, 9, 2]);
    g = lab('quiet-town', 'field-of-crows', 'lily-pond'); own = plain(g, 0, 1, 1, 1, 6); const [poet] = deal(g, 0, 'poor-poet'); g.discard(poet); expect(powers(g, own)).toEqual([4, 4, 6]);
    g = lab('quiet-town', 'field-of-crows', 'lily-pond'); own = plain(g, 0, 0, 1, 1, 6); play(g, 0, 'proportions'); expect(g.at(1, 0).length + g.at(2, 0).length).toBe(2);
  });
  it('and copies each of them', () => {
    const g = lab(), c = g.summon(0, 'stolen-seascape', 0)!; plain(g, 1, 0, 5, 5, 2);
    CARDS['stolen-seascape'].touch!(g, c); expect(g.player(0).hand.map((x) => g.raw(x))).toEqual([5, 5]);
  });
  it('in rooms too', () => {
    let g = lab('storm-city'), own = plain(g, 0, 0, 5, 1), foes = plain(g, 1, 0, 5); g.resolve([[], []]);
    expect(powers(g, [...own, ...foes])).toEqual([3, 1, 3]);
    g = lab('almond-orchard'); own = plain(g, 0, 0, 1, 1, 4); g.resolve([[], []]); expect(powers(g, own)).toEqual([2, 2, 4]);
  });
});

describe('the words say so', () => {
  const SINGLE = /\b(weakest|strongest|lowest-Cost|highest-Cost)( other| enemy| discarded or destroyed)*( [^.,]*?)?\bcards?\b(?!\(s\))/;
  it('“card(s)” on the twelve cards that hit them all, and on no other', () => {
    expect(Object.values(CARDS).filter((c) => c.text.includes('card(s)')).map((c) => c.id).sort()).toEqual(ALL.slice().sort());
    expect(Object.values(ARCANA).filter((a) => a.text.includes('card(s)'))).toEqual([]);
    expect(ALL.filter((id) => SINGLE.test(CARDS[id].text))).toEqual([]);
  });
  it('“card(s)” on every room that looks for the weakest or strongest', () => {
    expect(ROOM_LIST.filter((r) => !/cards here instead/.test(r.text) && SINGLE.test(r.text)).map((r) => `${r.id}: ${r.text}`)).toEqual([]);
  });
});
