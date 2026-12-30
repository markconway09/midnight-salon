import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { problems } from '../src/engine/trace';
import { type Card, type Intent, type Side } from '../src/engine/types';
import { playOut } from './play';

// The Japanese prints, and the older cards that changed along with them.
const blank = STARTER_DECKS.find((d) => d.id === 'still-lifes')!.cards, QUIET = ['quiet-town', 'field-of-crows', 'lily-pond'];
/** An empty table in hour 3 with every room open. */
function lab(hour = 3): Game {
  const g = Game.create({ seed: 11, decks: [blank, blank], rooms: QUIET });
  g.s.rooms.forEach((r) => { r.open = true; }); g.s.hour = hour;
  for (const p of g.s.players) { p.hand = []; p.deck = []; p.candles = 40; p.purse = 3; }
  return g;
}
const put = (g: Game, side: Side, id: string, room = 0): Card => g.summon(side, id, room)!;
/** A plain card with exactly this much Power. */
const plain = (g: Game, side: Side, power: number, room = 0): Card => { const c = put(g, side, 'stroller', room); c.base = power; return c; };
const lose = (g: Game, side: Side, id: string): Card => { const c = put(g, side, id, 2); g.destroy(c); return c; };
function hour(g: Game, mine: Intent[] = [], theirs: Intent[] = [], candles = 40): void { g.player(0).candles = candles; g.player(1).candles = 40; g.resolve([mine, theirs]); expect(problems(g.s)).toEqual([]); }
const plan = (c: Card, room = 0): Intent[] => [{ type: 'play', uid: c.uid, room }];
function play(g: Game, side: Side, what: string | Card, room = 0): Card { const c = typeof what === 'string' ? g.give(side, what)! : what; hour(g, side ? [] : plan(c, room), side ? plan(c, room) : []); return c; }
const P = (id: string) => CARDS[id].power;
const look = (g: Game, id: string, room = 0) => { const c = g.give(0, id)!; return CARDS[id].outlook!(g, c, room); };

describe('the Golden Ratio', () => {
  it('the Plate Ghost keeps counting until there are 10', () => {
    const g = lab(), c = put(g, 0, 'plate-ghost'); hour(g); expect(g.raw(c)).toBe(P('plate-ghost') + 1);
    const more = plain(g, 0, 10 - g.raw(c)); expect(g.total(0, 0)).toBe(10); hour(g); expect(g.raw(c)).toBe(P('plate-ghost') + 1);
    g.buff(more, -1); hour(g); expect(g.raw(c)).toBe(P('plate-ghost') + 2);
  });
  it('Fuji doubles every 5 on the table, bonuses and itself included, and nothing else', () => {
    const g = lab(4), a = plain(g, 0, 5), b = plain(g, 0, 5, 1), c = plain(g, 0, 4), foe = plain(g, 1, 5), lifted = plain(g, 0, 4, 2); put(g, 0, 'lacemaker', 2); expect(g.power(lifted)).toBe(5);
    expect(look(g, 'fuji-lake')).toMatchObject({ text: 'Would double 4 cards right now', good: true }); g.player(0).hand = [];
    const f = play(g, 0, 'fuji-lake'); expect([a, b, c, foe].map((x) => g.raw(x))).toEqual([10, 10, 4, 5]); expect(g.power(lifted)).toBe(10); expect(g.raw(f)).toBe(10);
    const h = lab(4), big = h.give(0, 'fuji-lake')!; h.buff(big, 1); play(h, 0, big); expect(h.raw(big)).toBe(6); // not a 5 any more
  });
});

describe('the Procession', () => {
  it('the Sudden Shower makes a card cheaper after an hour with nothing left', () => {
    for (const spare of [0, 1]) {
      const g = lab(), c = put(g, 0, 'sudden-shower'), held = g.give(0, 'great-bouquet')!, shoes = g.give(0, 'old-shoes')!, was = g.costOf(held);
      expect(c.room).toBe(0); hour(g, plan(shoes), [], 1 + spare); expect(g.costOf(held)).toBe(spare ? was : was - 1);
    }
  });
  it('Morning at Nihonbashi gains the number of the hour at each Hour’s start', () => {
    const g = lab(3), c = put(g, 0, 'nihonbashi'); hour(g); expect(g.raw(c)).toBe(P('nihonbashi') + 4); hour(g); hour(g); expect(g.raw(c)).toBe(P('nihonbashi') + 4 + 5 + 6);
  });
  it('the Magi bring one present for each Cost from 1 to 5', () => {
    const g = lab(), ids = ['old-shoes', 'old-shoes', 'lemons-and-rose', 'hanging-quince', 'pythagoreans', 'great-bouquet'], cs = ids.map((id, i) => put(g, 0, id, i % 3)), foe = put(g, 1, 'old-shoes');
    expect(CARDS['great-bouquet'].cost).toBeGreaterThan(5);
    expect(look(g, 'magi')).toMatchObject({ text: 'Has gifts for 4 cards so far' }); g.player(0).hand = [];
    const m = play(g, 0, 'magi', 1), got = cs.map((c, i) => g.raw(c) - P(ids[i]));
    expect(got[0] + got[1]).toBe(2); expect(got.slice(2)).toEqual([2, 2, 2, 0]); expect([g.raw(foe), g.raw(m)]).toEqual([P('old-shoes'), P('magi')]);
  });
});

describe('Duels and Wardens', () => {
  it('Benkei stops everybody who comes in, one after another, and only gains for a win', () => {
    const g = lab(), b = put(g, 0, 'benkei'); g.recording = true;
    play(g, 1, 'old-shoes'); expect(g.raw(b)).toBe(P('benkei') + 3); play(g, 1, 'old-shoes', 1); expect(g.raw(b)).toBe(P('benkei') + 3);
    play(g, 1, 'great-bouquet'); expect(g.raw(b)).toBe(P('benkei') + 3); expect(g.events.filter((e) => e.t === 'duel')).toHaveLength(2);
    play(g, 1, 'sleep-of-reason'); expect(g.events.filter((e) => e.t === 'duel')).toHaveLength(2); // a Sketch isn't somebody to fight
  });
  it('Benkei also stops whoever moves onto his bridge', () => {
    const g = lab(), b = put(g, 0, 'benkei'), foe = put(g, 1, 'old-shoes', 1), friend = put(g, 0, 'old-shoes', 1); g.recording = true;
    g.move(friend, 0); expect(g.events.filter((e) => e.t === 'duel')).toHaveLength(0); g.move(foe, 0); expect(g.events.filter((e) => e.t === 'duel')).toHaveLength(1); expect(g.raw(b)).toBe(P('benkei') + 3);
    g.move(foe, 2); expect(g.raw(b)).toBe(P('benkei') + 3);
  });
  it('Musashi looks for the strongest one in any room, and only destroys it if he wins', () => {
    const g = lab(), small = plain(g, 1, 3), big = plain(g, 1, 7, 2); expect(look(g, 'musashi')).toMatchObject({ good: true, at: big.uid }); g.player(0).hand = [];
    const m = play(g, 0, 'musashi'); expect([small.room, big.room]).toEqual([0, -1]); expect([m.fights, big.fights]).toEqual([1, 1]);
    const h = lab(), giant = plain(h, 1, 20, 1); play(h, 0, 'musashi'); expect(giant.room).toBe(1);
    const alone = lab(); play(alone, 0, 'musashi'); expect(alone.table(0)).toHaveLength(1);
  });
  it('the Ground Spider takes every 1-Cost card they play, from any room, while there’s space', () => {
    const g = lab(), s = put(g, 0, 'ground-spider'), a = play(g, 1, 'milkmaid', 1); expect([a.owner, a.room]).toEqual([0, 0]);
    const b = play(g, 1, 'old-shoes'); expect([b.owner, b.room]).toEqual([0, 0]); const two = play(g, 1, 'lemons-and-rose', 1); expect(two.owner).toBe(1);
    g.s.hour = 3; const c = play(g, 1, 'old-shoes', 2); expect([c.owner, c.room]).toEqual([0, 0]); expect(g.at(0, 0)).toHaveLength(4);
    const late = play(g, 1, 'old-shoes', 2); expect([late.owner, late.room]).toEqual([1, 2]); expect(s.room).toBe(0);
  });
  it('the Ground Spider can’t take what can’t be moved, or a Sketch', () => {
    const g = lab(), held = (put(g, 0, 'ground-spider'), play(g, 1, 'chained-goldfinch', 1)); expect([held.owner, held.room]).toEqual([1, 1]);
    play(g, 1, 'nemesis', 1); expect(g.table(0)).toHaveLength(1);
  });
  it('the Frog and the Hare give back Power and abilities, and leave gains alone', () => {
    const g = lab(), c = put(g, 0, 'fifer'), fine = put(g, 0, 'milkmaid'); g.buff(c, -4); g.petrify(c); g.buff(fine, 2); g.recording = true;
    expect(look(g, 'frog-hare')).toMatchObject({ text: '1 card here to put right', good: true }); g.player(0).hand = [];
    play(g, 0, 'frog-hare'); expect([g.raw(c), c.stone]).toEqual([P('fifer'), false]); expect(g.raw(fine)).toBe(P('milkmaid') + 2); expect(g.power(fine)).toBe(P('milkmaid') + 3);
    expect(g.events.some((e) => e.t === 'mend')).toBe(true); expect(look(g, 'frog-hare')).toEqual({ text: 'No card here has lost anything' });
    const out = put(g, 0, 'lacemaker', 1); out.snuffed = true; const far = plain(g, 0, 5); g.buff(far, -2); g.s.hour = 3; play(g, 0, 'frog-hare', 1); expect([out.snuffed, g.raw(far)]).toEqual([false, 3]);
  });
});

describe('Encore', () => {
  it('Urashima Tarō gains the number of the hour he comes home in', () => {
    const g = lab(5), c = put(g, 0, 'urashima'); g.returnToHand(c); expect(g.raw(c)).toBe(P('urashima') + 5);
  });
  it('Oniji sends every 1 and 2 home, and they’re free for one hour', () => {
    const g = lab(), a = put(g, 0, 'old-shoes', 1), b = put(g, 0, 'lemons-and-rose', 2), c = put(g, 0, 'hanging-quince'), foe = put(g, 1, 'old-shoes');
    const o = play(g, 0, 'oniji'); expect([a, b, c, foe, o].map((x) => x.room)).toEqual([-1, -1, 0, 0, 0]); expect(g.s.hour).toBe(4); expect([a, b].map((x) => g.costOf(x))).toEqual([0, 0]);
    hour(g); expect([a, b].map((x) => g.costOf(x))).toEqual([1, 2]);
  });
  it('the Consequences go home by themselves and drink 1 where they were, however they left', () => {
    const g = lab(), c = put(g, 0, 'consequences', 1), foe = plain(g, 1, 9, 1), other = plain(g, 1, 20); hour(g);
    expect(g.player(0).hand).toContain(c); expect([g.raw(c), g.raw(foe), g.raw(other)]).toEqual([P('consequences') + 1, 8, 20]);
    play(g, 0, c, 0); expect(g.raw(other)).toBe(19); expect(g.raw(c)).toBe(P('consequences') + 2); // played, and home again as the next hour starts
    const h = lab(), d = put(h, 0, 'consequences'), e = plain(h, 1, 9); h.returnToHand(d); expect([h.raw(d), h.raw(e)]).toEqual([P('consequences') + 1, 8]);
  });
});

describe('Revenants, Sanguine and Gamblers', () => {
  it('the Lantern Ghost digs up the last card you lost at the end of every hour', () => {
    const g = lab(), old = lose(g, 0, 'great-bouquet'), last = lose(g, 0, 'old-shoes'); put(g, 0, 'lantern-ghost', 1); hour(g); expect([old.room, last.room, last.risen]).toEqual([-1, 1, true]); hour(g); expect(old.room).toBe(1);
  });
  it('the Laughing Hannya drinks from the strongest one in every room', () => {
    const g = lab(), foes = [plain(g, 1, 5, 0), plain(g, 1, 3, 0), plain(g, 1, 6, 1)], c = play(g, 0, 'hannya'); expect(foes.map((x) => g.raw(x))).toEqual([3, 3, 4]); expect(g.raw(c)).toBe(P('hannya') + 4);
  });
  it('the Treasure Ship draws a card for each hour you’re winning its room', () => {
    const g = lab(); for (let i = 0; i < 6; i++) { const c = g.make(0, 'old-shoes', false); g.player(0).deck.push(c); }
    put(g, 0, 'treasure-ship'); const n = () => g.player(0).hand.length; hour(g); expect(n()).toBe(2); // one for the ship, one for the new hour
    plain(g, 1, 9); hour(g); expect(n()).toBe(3);
  });
});

describe('the Cumaean Sibyl', () => {
  const PROPHECIES = ['prophecy-bough', 'prophecy-flood', 'prophecy-fire'];
  /** The three Prophecies played one after another, the last of them in the third room. */
  const told = (g: Game) => PROPHECIES.forEach((id, i) => { g.s.hour = 3; play(g, 0, id, i); });
  it('draws one of the Prophecies left in the deck, and makes none up', () => {
    const met = new Set<string>();
    for (let seed = 1; seed < 25; seed++) {
      const g = lab(); g.s.rng = seed * 7919; const deck = ['old-shoes', ...PROPHECIES, 'old-shoes', 'old-shoes'].map((id) => { const c = g.make(0, id, false); g.player(0).deck.push(c); return c; });
      play(g, 0, 'sibyl'); const got = g.player(0).hand.filter((c) => c.def.startsWith('prophecy')); expect(got).toHaveLength(1); expect(deck).toContain(got[0]); met.add(got[0].def);
    }
    expect(met.size).toBe(3); const g = lab(); play(g, 0, 'sibyl'); expect(g.player(0).hand).toEqual([]);
  });
  it('comes to the room of the last Prophecy from your hand, your deck, your lost pile or another room', () => {
    const from: Record<string, (g: Game) => Card> = {
      hand: (g) => g.give(0, 'sibyl')!, deck: (g) => { const c = g.make(0, 'sibyl', false); g.player(0).deck.push(...['old-shoes', 'old-shoes', 'old-shoes', 'old-shoes'].map((id) => g.make(0, id, false)), c); return c; },
      discarded: (g) => { const c = g.give(0, 'sibyl')!; g.discard(c); return c; }, destroyed: (g) => lose(g, 0, 'sibyl'), table: (g) => put(g, 0, 'sibyl', 0),
    };
    for (const [where, make] of Object.entries(from)) { const g = lab(), c = make(g); told(g); expect([c.room, c.revealed, g.table(0).length], where).toEqual([2, true, 1]); expect(problems(g.s)).toEqual([]); }
  });
  it('stays where she is until all three are told, and when there’s no space', () => {
    const g = lab(), c = g.give(0, 'sibyl')!; for (const id of PROPHECIES.slice(0, 2)) play(g, 0, id); play(g, 0, PROPHECIES[0]); expect(g.player(0).hand).toContain(c);
    const h = lab(), d = h.give(0, 'sibyl')!; for (let i = 0; i < 4; i++) put(h, 0, 'goose', 2); told(h); expect(h.player(0).hand).toContain(d);
  });
  it('tells the other side nothing about her until she comes', () => {
    const g = lab(); g.give(0, 'sibyl'); expect(JSON.stringify(g.viewFor(1))).not.toContain('sibyl');
  });
});

it('matches between the decks that have them always finish with a table that adds up', () => {
  const NEW = ['plate-ghost', 'fuji-lake', 'sudden-shower', 'nihonbashi', 'magi', 'tamamo', 'benkei', 'musashi', 'ground-spider', 'frog-hare', 'urashima', 'oniji', 'consequences', 'lantern-ghost', 'hannya', 'treasure-ship', 'scheherazade', 'sibyl'];
  const decks = STARTER_DECKS.filter((d) => d.cards.some((c) => NEW.includes(c))); expect(NEW.filter((id) => !decks.some((d) => d.cards.includes(id)))).toEqual([]);
  for (let i = 0; i < 40; i++) playOut(1200 + i, [decks[(i * 5) % decks.length].cards, decks[(i * 7 + 3) % decks.length].cards], 'visitor', { check: (g) => expect(problems(g.s)).toEqual([]) });
}, 30_000);
