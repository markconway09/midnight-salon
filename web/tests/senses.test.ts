import { describe, expect, it } from 'vitest';
import { decide } from '../src/engine/bot';
import { CARDS, COLLECTION, SENSES, STRAYS } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { problems } from '../src/engine/trace';
import { HAND_LIMIT, type Card, type Intent, type Side } from '../src/engine/types';

// My Only Desire, her five Senses, and a room that's won whatever the Power there.
const blank = STARTER_DECKS.find((d) => d.id === 'still-lifes')!.cards, QUIET = ['quiet-town', 'field-of-crows', 'lily-pond'];
/** An empty table in hour 3 with every room open, unless you say otherwise. */
function lab(room = 'quiet-town', hour = 3): Game {
  const g = Game.create({ seed: 11, decks: [blank, blank], rooms: [room, ...QUIET.filter((r) => r !== room)].slice(0, 3) });
  g.s.rooms.forEach((r) => { r.open = true; }); g.s.hour = hour;
  for (const p of g.s.players) { p.hand = []; p.deck = []; p.candles = 40; p.purse = 3; }
  return g;
}
const put = (g: Game, side: Side, id: string, room = 0): Card => g.summon(side, id, room)!;
const stack = (g: Game, side: Side, ...ids: string[]): Card[] => { const cs = ids.map((id) => g.make(side, id)); g.player(side).deck.push(...cs); return cs; };
function hour(g: Game, mine: Intent[] = [], theirs: Intent[] = []): void {
  g.player(0).candles = g.player(1).candles = 40;
  g.resolve([mine, theirs]);
  expect(problems(g.s)).toEqual([]);
}
function play(g: Game, side: Side, id: string, room = 0): Card {
  const c = g.give(side, id)!, plan: Intent[] = [{ type: 'play', uid: c.uid, room }];
  hour(g, side ? [] : plan, side ? plan : []);
  return c;
}
const all = (g: Game, side: Side = 0) => { g.player(side).senses = SENSES.slice(); };

describe('My Only Desire', () => {
  it('shuffles the five Senses into her deck, and all of them cost 1', () => {
    const g = Game.create({ seed: 4, decks: [['desire', ...blank.slice(1)], blank] }), p = g.player(0), mine = [...p.hand, ...p.deck].map((c) => c.def);
    expect(mine).toHaveLength(17);
    for (const id of SENSES) { expect(mine.filter((x) => x === id)).toHaveLength(1); expect([CARDS[id].cost, CARDS[id].power]).toEqual([1, 1]); }
    expect([CARDS.desire.cost, CARDS.desire.power]).toEqual([6, 5]);
  });
  it('wins her room with all five played, whatever the Power there', () => {
    const g = lab(), lady = put(g, 0, 'desire'); put(g, 1, 'sleeping-giant'); put(g, 1, 'red-dragon', 1);
    expect(g.total(0, 1)).toBeGreaterThan(g.total(0, 0));
    g.player(0).senses = SENSES.slice(0, 4);
    expect(g.claim(0)).toBeNull(); expect(g.winning(0)).toBe(1);
    all(g);
    expect(g.claimant(0, 0)).toBe(lady); expect(g.winning(0)).toBe(0); expect(g.winning(1)).toBe(1); expect(g.claim(1)).toBeNull();
    // One room each, so the match goes by total Power.
    expect(g.leader()).toBe(1);
    put(g, 0, 'old-shoes', 2); expect(g.leader()).toBe(0);
  });
  it('decides the match at the end', () => {
    const g = lab('quiet-town', 6); put(g, 0, 'desire'); put(g, 1, 'red-dragon'); put(g, 0, 'old-shoes', 1); all(g); hour(g);
    expect(g.s.result).toMatchObject({ winner: 0, reason: 'rooms' });
  });
  it('goes by Power after all if both sides have done it', () => {
    const g = lab(); put(g, 0, 'desire'); put(g, 1, 'desire'); all(g); all(g, 1); put(g, 1, 'old-shoes');
    expect(g.claim(0)).toBeNull(); expect(g.winning(0)).toBe(1);
  });
  it('stops as soon as her On Display ability does', () => {
    const g = lab(), lady = put(g, 0, 'desire'); put(g, 1, 'red-dragon'); all(g);
    lady.snuffed = true; expect(g.winning(0)).toBe(1);
    lady.snuffed = false; expect(g.winning(0)).toBe(0);
    g.destroy(lady); expect(g.winning(0)).toBe(1);
    const ruin = lab('ruined-gallery'); put(ruin, 0, 'desire'); put(ruin, 1, 'old-shoes', 0); put(ruin, 1, 'red-dragon'); all(ruin); expect(ruin.winning(0)).toBe(1);
  });
  it('counts as winning for everything that asks', () => {
    const g = lab(); put(g, 0, 'desire'); put(g, 1, 'red-dragon'); all(g);
    const fool = play(g, 1, 'court-fool'); expect(g.raw(fool)).toBe(CARDS['court-fool'].power + 2);
    const h = lab(); put(h, 0, 'desire'); put(h, 1, 'red-dragon'); all(h);
    const cavalier = play(h, 0, 'laughing-cavalier'); expect(h.raw(cavalier)).toBe(CARDS['laughing-cavalier'].power + 4);
  });
  it('never turns up by chance, because she needs her Senses', () => {
    expect(COLLECTION.map((c) => c.id)).toContain('desire'); expect(STRAYS.map((c) => c.id)).not.toContain('desire');
    const g = lab(), x = g.make(0, 'red-dragon'); x.cost = 6;
    expect(g.sameCost(x)).not.toContain('desire');
  });
});

describe('The Senses', () => {
  it('count once each, when they’re played, and wherever they end up', () => {
    const g = lab(), sight = play(g, 0, 'sense-taste'); play(g, 0, 'sense-taste', 1);
    expect(g.player(0).senses).toEqual(['sense-taste']);
    g.destroy(sight); expect(g.player(0).senses).toHaveLength(1);
    put(g, 0, 'sense-smell'); expect(g.player(0).senses).toHaveLength(1); // put on the table, not played
    expect(g.player(1).senses).toEqual([]);
  });
  it('count even in a room that stops their Unveil', () => {
    const g = lab('abbey-in-the-oaks'); play(g, 0, 'sense-taste');
    expect(g.player(0).senses).toEqual(['sense-taste']); expect(g.player(0).candles).toBe(4);
  });
  it('draw another one, never a different card', () => {
    for (const id of SENSES.slice(0, 4)) {
      const g = lab(), [, , next] = stack(g, 0, 'old-shoes', id, 'sense-touch', 'desire'); g.s.rng = 5;
      // With this number, the room that Sight brings doesn't do anything to the cards.
      const c = play(g, 0, id);
      // The first card of the deck is what every hour brings.
      expect(g.player(0).hand.map((x) => x.uid)).toContain(next.uid); expect(g.player(0).hand).not.toContain(c);
      expect(g.player(0).deck.map((x) => x.def)).toEqual([id, 'desire']);
    }
  });
  it('leave the next one in the deck when the hand is full', () => {
    const g = lab(); for (let i = 0; i < HAND_LIMIT; i++) g.give(0, 'old-shoes');
    const c = put(g, 0, 'sense-smell'), [next] = stack(g, 0, 'sense-taste'); g.trigger(c);
    expect(g.player(0).deck).toEqual([next]); g.player(0).hand.pop(); g.trigger(c); expect(g.player(0).hand).toContain(next);
  });
  it('Sight turns the room into a different one, and the cards stay', () => {
    const g = lab(), old = put(g, 0, 'old-shoes'); g.s.rng = 5; const c = play(g, 0, 'sense-sight');
    expect(g.s.rooms[0].def).not.toBe('quiet-town'); expect(old.room).toBe(0); expect(c.room).toBeGreaterThanOrEqual(0);
  });
  it('Smell weakens every enemy card in its room, for as long as it’s there', () => {
    const g = lab(), a = put(g, 1, 'old-shoes'), b = put(g, 1, 'old-shoes', 1), c = put(g, 0, 'sense-smell');
    expect(g.power(a)).toBe(CARDS['old-shoes'].power - 1); expect(g.power(b)).toBe(CARDS['old-shoes'].power);
    g.destroy(c); expect(g.power(a)).toBe(CARDS['old-shoes'].power);
  });
  it('Taste gives a candle for the next hour', () => { const g = lab(); play(g, 0, 'sense-taste'); expect(g.s.hour).toBe(4); expect(g.player(0).candles).toBe(5); });
  it('Touch draws My Only Desire, 1 cheaper, or makes her cheaper in the hand', () => {
    const g = lab(), [, lady] = stack(g, 0, 'old-shoes', 'desire', 'old-shoes'), t = play(g, 0, 'sense-touch');
    expect(g.player(0).hand).not.toContain(lady);
    stack(g, 0, 'old-shoes'); hour(g, [{ type: 'touch', uid: t.uid }]);
    expect(g.player(0).hand).toContain(lady); expect(g.costOf(lady)).toBe(5);
    const h = lab(), held = h.give(0, 'desire')!, u = play(h, 0, 'sense-touch'); hour(h, [{ type: 'touch', uid: u.uid }]); expect(h.costOf(held)).toBe(5);
  });
  it('Touch draws nothing at all when she isn’t there', () => {
    const g = lab(), t = play(g, 0, 'sense-touch'); stack(g, 0, 'old-shoes', 'old-shoes', 'old-shoes');
    hour(g, [{ type: 'touch', uid: t.uid }]); expect(g.player(0).hand).toHaveLength(1); expect(g.player(0).deck).toHaveLength(2);
  });
});

describe('Hearing', () => {
  it('lets one other card move to its room, in the next hour only', () => {
    const g = lab(), a = put(g, 0, 'old-shoes', 1), b = put(g, 0, 'winter-crow', 2), foe = put(g, 1, 'old-shoes', 2);
    expect(g.canMoveAtAll(a)).toBe(false);
    const c = play(g, 0, 'sense-hearing');
    expect(g.canMoveAtAll(a)).toBe(true); expect(g.canMoveAtAll(b)).toBe(true); expect(g.canMoveAtAll(foe)).toBe(false); expect(g.canMoveAtAll(c)).toBe(false);
    expect(g.whyNotMove(a, 0)).toBeNull(); expect(g.whyNotMove(a, 2)).toContain('Quiet Town');
    const plan = g.clone(); expect(plan.stage(0, { type: 'move', uid: a.uid, room: 0 })).toBe(true); expect(plan.canMoveAtAll(plan.find(b.uid)!)).toBe(false);
    const late = g.clone(); hour(late); expect(late.canMoveAtAll(late.find(a.uid)!)).toBe(false);
    hour(g, [{ type: 'move', uid: a.uid, room: 0 }]); expect(a.room).toBe(0); expect(g.player(0).stats.moved).toBe(1);
  });
  it('isn’t used up by a card that can move anyway', () => {
    const g = lab(), reverend = put(g, 0, 'reverend-on-ice', 1), shoes = put(g, 0, 'old-shoes', 1); play(g, 0, 'sense-hearing');
    expect(g.stage(0, { type: 'move', uid: reverend.uid, room: 0 })).toBe(true); expect(g.stage(0, { type: 'move', uid: shoes.uid, room: 0 })).toBe(true);
  });
  it('can’t move a card that’s pinned in place, or into a full room', () => {
    const g = lab(), pinned = put(g, 0, 'chained-goldfinch', 1), shoes = put(g, 0, 'old-shoes', 2); play(g, 0, 'sense-hearing');
    expect(g.canMoveAtAll(pinned)).toBe(false);
    for (let i = 0; i < 3; i++) put(g, 0, 'old-shoes'); expect(g.whyNotMove(shoes, 0)).not.toBeNull();
  });
  it('calls twice when its Unveil happens twice', () => {
    const g = lab(), a = put(g, 0, 'old-shoes', 1), b = put(g, 0, 'old-shoes', 2), c = play(g, 0, 'sense-hearing'); g.s.hour--; g.trigger(c); g.s.hour++;
    expect(g.stage(0, { type: 'move', uid: a.uid, room: 0 })).toBe(true); expect(g.stage(0, { type: 'move', uid: b.uid, room: 0 })).toBe(true);
  });
});

describe('Bots', () => {
  it('play her on the last hour once they have all five', () => {
    const g = lab('quiet-town', 6); all(g); const lady = g.give(0, 'desire')!; g.give(0, 'old-shoes'); put(g, 1, 'red-dragon'); put(g, 1, 'old-shoes', 1); g.player(0).candles = 6;
    const d = decide(g.viewFor(0), 0, 'curator', 5); expect(d.intents.map((i) => i.uid)).toContain(lady.uid);
  });
});
