import { describe, expect, it } from 'vitest';
import { CARDS, COLLECTION, MAKES, PAINTINGS, SKETCHES, SENSES } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { ROOMS, ROOM_LIST } from '../src/engine/rooms';
import { problems } from '../src/engine/trace';
import { HAND_LIMIT, type Card, type Intent, type Side } from '../src/engine/types';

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
function play(g: Game, side: Side, id: string, room = 0): Card {
  const c = g.give(side, id)!, plan: Intent[] = [{ type: 'play', uid: c.uid, room }];
  g.player(side).candles = 20;
  g.resolve(side === 0 ? [plan, []] : [[], plan]);
  expect(problems(g.s)).toEqual([]);
  return c;
}

describe('Sketches', () => {
  it('have no Power, one per strategy, and never count as paintings', () => {
    for (const c of SKETCHES) { expect(c.power, c.id).toBe(0); expect(c.tags, c.id).toContain('Sketchbook'); expect(c.unveil ?? c.display ?? c.hour ?? c.touch, c.id).toBeUndefined(); }
    expect(PAINTINGS.length + SKETCHES.length).toBe(COLLECTION.length);
    const tags = new Set(COLLECTION.flatMap((c) => c.tags));
    for (const t of tags) expect(SKETCHES.some((c) => c.tags.includes(t)), t).toBe(true);
  });
  it('work in a full room, take no space and end up banished', () => {
    const g = lab();
    const four = [0, 1, 2, 3].map(() => put(g, 0, 'milkmaid'));
    const s = play(g, 0, 'piece-of-turf');
    expect(four.map((c) => g.raw(c))).toEqual([3, 3, 3, 3]);
    expect(g.s.rooms[0].cards[0].length).toBe(4);
    expect(g.s.rooms[0].sketches[0]).toEqual([]);
    expect(g.player(0).banished).toEqual([s]);
    expect(s.room).toBe(-1);
  });
  it('are not stopped by rooms that stop Unveil abilities, and are not echoed either', () => {
    for (const room of ['abbey-in-the-oaks', 'opera-stage']) {
      const g = lab(room), a = put(g, 0, 'milkmaid');
      play(g, 0, 'piece-of-turf');
      expect(g.raw(a), room).toBe(3);
    }
  });
  it('happen twice once an hour with the Young Draughtsman', () => {
    const g = lab(), a = put(g, 0, 'milkmaid');
    put(g, 0, 'draughtsman', 1);
    const one = g.give(0, 'piece-of-turf')!, two = g.give(0, 'piece-of-turf')!;
    g.resolve([[{ type: 'play', uid: one.uid, room: 0 }, { type: 'play', uid: two.uid, room: 0 }], []]);
    expect(g.raw(a)).toBe(1 + 2 * 2 + 2);
    expect(g.player(0).stats.sketches).toBe(2);
  });
  it('do nothing while the enemy has Cerberus, but are still banished', () => {
    const g = lab(), a = put(g, 0, 'milkmaid'), dog = put(g, 1, 'cerberus', 2);
    const s = play(g, 0, 'piece-of-turf');
    expect(g.raw(a)).toBe(1);
    expect(g.player(0).banished).toContain(s);
    dog.snuffed = true;
    play(g, 0, 'piece-of-turf');
    expect(g.raw(a)).toBe(3);
  });
  it('can’t be given Power, hung on a wall or raised from the discard pile', () => {
    const g = lab();
    const s = g.give(0, 'piece-of-turf')!, m = g.give(0, 'milkmaid')!;
    g.buff(s, 5);
    expect(g.raw(s)).toBe(0);
    play(g, 0, 'moneylender', 1);
    expect(g.raw(m)).toBe(5);
    expect(g.summon(0, 'piece-of-turf', 0)).toBeUndefined();
    g.discard(s);
    play(g, 0, 'gravedigger', 1);
    expect(g.player(0).discard).toContain(s);
    expect(problems(g.s)).toEqual([]);
  });
  it('count as cards you play', () => {
    const g = lab(), v = put(g, 0, 'valkyrie'), l = put(g, 0, 'saint-luke', 1), f = put(g, 0, 'floor-scrapers'), swan = put(g, 1, 'threatened-swan');
    play(g, 0, 'simoom');
    expect([v, l, swan].map((c) => g.raw(c) - CARDS[c.def].power)).toEqual([1, 2, 3]);
    expect(f.progress).toBe(2); // the Sketch takes no space, so it's still the Valkyrie and themselves
  });
  it('are played again by the Royal Conjurer, in his room', () => {
    const g = lab(), old = play(g, 0, 'piece-of-turf'), a = play(g, 0, 'piece-of-turf', 1), b = play(g, 0, 'piece-of-turf', 1), luke = put(g, 0, 'saint-luke', 2), k = play(g, 0, 'royal-conjurer', 1);
    // He's the only card there, so both strengthen him. They're used up again, and count as Sketches you've played.
    expect(g.raw(k)).toBe(CARDS['royal-conjurer'].power + 4); expect(g.player(0).banished).toEqual([old, a, b]); expect(g.player(0).hand).toEqual([]); expect(g.raw(luke)).toBe(CARDS['saint-luke'].power + 4);
    const h = lab(); put(h, 1, 'cerberus'); play(h, 0, 'piece-of-turf'); expect(h.raw(play(h, 0, 'royal-conjurer'))).toBe(CARDS['royal-conjurer'].power);
  });
  it('stay hidden from the other player until they are used', () => {
    const g = lab(), c = g.give(0, 'piece-of-turf')!;
    g.stage(0, { type: 'play', uid: c.uid, room: 0 });
    expect(g.viewFor(1).rooms[0].sketches[0][0].def).toBe('hidden');
    expect(g.viewFor(0).rooms[0].sketches[0][0].def).toBe('piece-of-turf');
  });
  it('do what they say', () => {
    let g = lab(), a = put(g, 0, 'milkmaid'), b = put(g, 0, 'red-dragon'), e = put(g, 1, 'golden-helmet');
    g.destroy(a); play(g, 0, 'calavera'); expect([a.room, b.room, g.raw(b)]).toEqual([0, 0, CARDS['red-dragon'].power]); expect(g.player(0).destroyed).toEqual([]);
    play(g, 0, 'sleep-of-reason'); expect(g.raw(e)).toBe(CARDS['golden-helmet'].power - 2);
    const strong = put(g, 1, 'great-bouquet'); play(g, 0, 'abduction'); expect([e.room, strong.room, g.costOf(e)]).toEqual([-1, 0, CARDS['golden-helmet'].cost + 1]); expect(g.player(1).hand).toEqual([e]);
    g = lab(); a = put(g, 0, 'milkmaid'); play(g, 0, 'abduction'); expect(a.room).toBe(0); // nobody to take
    g = lab(); a = put(g, 0, 'milkmaid');
    play(g, 0, 'lone-shell'); expect(g.raw(a)).toBe(1 + 5);
    put(g, 0, 'goose'); play(g, 0, 'lone-shell'); expect(g.raw(a)).toBe(1 + 5);
    g = lab(); a = put(g, 0, 'milkmaid'); b = put(g, 0, 'red-dragon');
    play(g, 0, 'curtain-call'); expect(g.player(0).hand).toContain(a); expect([g.raw(a), g.costOf(a)]).toEqual([3, 1]);
    play(g, 0, 'proportions'); expect(g.table(0).filter((c) => c.def === 'red-dragon').map((c) => c.room).sort()).toContain(0); expect(g.table(0).length).toBe(2);
    play(g, 0, 'stone-hercules'); expect([b.stone, g.raw(b)]).toEqual([true, CARDS['red-dragon'].power + 4]);
    g = lab(); play(g, 0, 'watching-eye', 2); expect(g.whyNotPlay(1, g.give(1, 'milkmaid')!, 2)).toMatch(/kept out/);
    g = lab(); a = put(g, 0, 'floor-scrapers', 2);
    play(g, 0, 'giant-crossbow'); expect([a.progress, a.done]).toEqual([2, false]); // a step, on top of the place they fill themselves
    play(g, 0, 'praying-hands'); expect(a.progress).toBe(2); play(g, 0, 'goose', 2); play(g, 0, 'goose', 2); expect(a.done).toBe(true);
    g = lab(); b = put(g, 0, 'mother-bear'); play(g, 0, 'milkmaid', 1);
    const cubs = () => g.table(0).filter((c) => c.def === 'cub').length;
    expect(cubs()).toBe(1); // one each Hour’s end
    play(g, 0, 'black-cat'); expect(cubs()).toBe(3); expect(g.raw(b)).toBe(CARDS['mother-bear'].power);
    g = lab(); a = put(g, 0, 'young-listener'); a.touched = true;
    play(g, 0, 'praying-hands'); expect([a.touched, g.raw(a)]).toEqual([false, CARDS['young-listener'].power]);
    g = lab(); put(g, 0, 'alchemist'); b = put(g, 0, 'goose');
    play(g, 0, 'the-scream'); expect(g.raw(b)).toBe(6);
    const first = g.give(0, 'milkmaid')!, big = g.give(0, 'red-dragon')!;
    play(g, 0, 'cenotaph'); expect([first, big].map((c) => [g.costOf(c), g.raw(c)])).toEqual([[0, 3], [6, CARDS['red-dragon'].power]]);
  });
});

describe('the Wild Hunt', () => {
  const hunt = (g: Game, side: Side = 0) => [...g.player(side).hand, ...g.table(side)].filter((c) => c.def === 'wild-hunt');
  it('joins the hand once, then grows wherever it is', () => {
    const g = lab();
    play(g, 0, 'hunt-hounds'); expect(hunt(g).map((c) => g.raw(c))).toEqual([2]);
    play(g, 0, 'call-the-hounds'); expect(hunt(g).map((c) => g.raw(c))).toEqual([5]);
    const [h] = hunt(g);
    g.resolve([[{ type: 'play', uid: h.uid, room: 1 }], []]);
    play(g, 0, 'triumph-of-death'); // no enemy cards
    expect(g.raw(h)).toBe(5);
  });
  it('waits when the hand is full', () => {
    const g = lab();
    for (let i = 0; i < HAND_LIMIT; i++) g.give(0, 'milkmaid');
    g.gather(0, 3);
    expect(hunt(g)).toEqual([]);
    g.discard(g.player(0).hand[0]);
    g.gather(0, 2);
    expect(hunt(g).map((c) => g.raw(c))).toEqual([5]);
  });
  it('grows every copy, in the hand, on the table, in the deck and in the piles, but not the enemy’s', () => {
    const g = lab(), p = g.player(0);
    const [here, there] = [put(g, 0, 'wild-hunt'), put(g, 0, 'wild-hunt', 2)], held = g.give(0, 'wild-hunt')!, lost = put(g, 0, 'wild-hunt', 1), theirs = put(g, 1, 'wild-hunt');
    const next = g.make(0, 'wild-hunt'); p.deck.push(next);
    g.destroy(lost);
    const staged = g.give(0, 'wild-hunt')!; g.stage(0, { type: 'play', uid: staged.uid, room: 1 });
    const n = p.hand.length;
    g.recording = true;
    g.gather(0, 3);
    expect([here, there, held, lost, next, staged].map((c) => g.raw(c))).toEqual([3, 3, 3, 3, 3, 3]);
    expect(g.raw(theirs)).toBe(0);
    expect(p.hand.length).toBe(n);
    expect(g.events.filter((e) => e.t === 'buff').length).toBe(6); // each one is shown
  });
  it('comes back when every copy is gone', () => {
    const g = lab(), h = put(g, 0, 'wild-hunt');
    g.destroy(h); g.gather(0, 2);
    expect(g.player(0).hand.map((c) => g.raw(c))).toEqual([2]);
    expect(g.raw(h)).toBe(2);
  });
  it('is led and doubled', () => {
    const g = lab();
    g.gather(0, 7);
    const l = play(g, 0, 'hunt-leader', 2);
    expect(g.raw(l)).toBe(CARDS['hunt-leader'].power + 9); // it Gathers 2 first
    play(g, 0, 'erlking', 1);
    expect(hunt(g).map((c) => g.raw(c))).toEqual([11, 11]);
    expect(g.raw(play(g, 0, 'hunt-leader', 0))).toBe(CARDS['hunt-leader'].power + 26); // both of them
  });
  it('the Leader brings a rider if there’s none yet', () => {
    const g = lab(), l = play(g, 0, 'hunt-leader');
    expect(hunt(g).map((c) => g.raw(c))).toEqual([2]); expect(g.raw(l)).toBe(CARDS['hunt-leader'].power + 2);
  });
  it('the Erlking makes one copy, however many are just as strong', () => {
    const g = lab(), all = [put(g, 0, 'wild-hunt'), put(g, 0, 'wild-hunt', 1), g.give(0, 'wild-hunt')!, put(g, 0, 'wild-hunt', 2)];
    g.buffEach(all.slice(0, 3), 4);
    play(g, 0, 'erlking');
    expect(hunt(g).map((c) => g.raw(c)).sort((a, b) => a - b)).toEqual([2, 6, 6, 6, 6]);
  });
  it('can only be moved in the hour after a Gather', () => {
    const g = lab('quiet-town', 'quiet-town', 'quiet-town'), h = put(g, 0, 'wild-hunt'), held = g.give(0, 'wild-hunt')!;
    const go = (room: number) => { const was = h.room; g.resolve([[{ type: 'move', uid: h.uid, room }], []]); return h.room !== was; };
    expect(g.canMoveAtAll(h)).toBe(false); expect(go(1), 'nobody has Gathered').toBe(false);
    g.gather(0, 2); expect(g.canMoveAtAll(h), 'not in the same hour').toBe(false);
    g.resolve([[], []]); // hour 4 is over, and it's hour 5
    expect(g.canMoveAtAll(h)).toBe(true); expect(g.canMoveAtAll(held), 'not out of your hand').toBe(false);
    expect(g.whyNotMove(h, 2)).toBeNull(); expect(go(2)).toBe(true);
    expect(g.canMoveAtAll(h), 'it stays put again').toBe(false);
  });
  it('still moves this hour when it Gathers again as the hour starts', () => {
    const g = lab('quiet-town'), h = put(g, 0, 'wild-hunt');
    g.gather(0, 2); g.s.hour = 4; g.gather(0, 2);
    expect(g.canMoveAtAll(h)).toBe(true); g.s.hour = 5; expect(g.canMoveAtAll(h)).toBe(true); g.s.hour = 6; expect(g.canMoveAtAll(h)).toBe(false);
  });
  it('is copied with its freedom to move', () => {
    const g = lab(); put(g, 0, 'wild-hunt', 1);
    play(g, 0, 'erlking');
    expect(g.table(0).filter((c) => c.def === 'wild-hunt').map((c) => g.canMoveAtAll(c))).toEqual([true, true]);
  });
  it('gathers from riders, wolves, the dead and the headless', () => {
    const g = lab();
    put(g, 0, 'wolf-rider'); put(g, 0, 'danse-macabre', 1); put(g, 1, 'golden-helmet', 2);
    play(g, 0, 'goose-girl'); expect(g.raw(hunt(g)[0])).toBe(2);
    g.destroy(put(g, 0, 'milkmaid', 1)); expect(g.raw(hunt(g)[0])).toBe(4);
    const losing = [0, 1, 2].filter((r) => g.total(r, 0) < g.total(r, 1)).length;
    play(g, 0, 'headless-horseman', 1); expect(g.raw(hunt(g)[0])).toBeGreaterThanOrEqual(4 + 2 * (losing - 1));
  });
});

describe('Candlelight', () => {
  it('keeps unspent candles and pays the Firebird', () => {
    const g = lab();
    put(g, 0, 'night-vigil'); const f = put(g, 0, 'firebird');
    g.player(0).candles = 2;
    g.resolve([[], []]);
    expect(g.player(0).candles).toBe(4 + 2);
    expect(g.raw(f)).toBe(CARDS.firebird.power + 2);
    g.player(0).candles = 0;
    g.resolve([[], []]);
    expect(g.player(0).candles).toBe(5);
    expect(g.raw(f)).toBe(CARDS.firebird.power + 2);
  });
  it('gives both sides candles with the Fire Thief, and burns the rest with Mammon', () => {
    const g = lab();
    play(g, 0, 'fire-thief');
    expect([g.player(0).candles, g.player(1).candles]).toEqual([6, 5]);
    const m = g.give(0, 'mammon')!;
    g.resolve([[{ type: 'play', uid: m.uid, room: 0 }], []]);
    expect(g.raw(m)).toBe(CARDS.mammon.power + 3 * 2);
  });
  it('has cards that cost more than any hour gives', () => {
    expect(Math.max(...COLLECTION.map((c) => c.cost))).toBe(8);
    const g = lab(); put(g, 0, 'olympian');
    expect([0, 1, 2].map((r) => g.total(r, 0))).toEqual([CARDS.olympian.power, 5, 5]);
  });
});

describe('new abilities', () => {
  it('Hour’s start runs every hour: the Wisp goes home, the Wanderer brings a Rune, the Enchantress a free Sketch', () => {
    const g = lab(), w = put(g, 0, 'wisp'), k = put(g, 1, 'rune-wanderer');
    g.resolve([[], []]);
    expect(g.player(0).hand).toContain(w); expect(g.raw(w)).toBe(3);
    expect(g.player(1).hand.map((c) => c.def)[0]).toMatch(/^rune-/); expect(k.room).toBe(0);
    const h = lab(); put(h, 0, 'cup-enchantress');
    h.resolve([[], []]);
    const free = h.player(0).hand[0];
    expect([h.isSketch(free), h.costOf(free)]).toEqual([true, 0]);
    h.resolve([[], []]);
    expect(h.costOf(free)).toBe(CARDS[free.def].cost);
  });
  it('Flora adds 1 to every gain on the table, but not to losses or to cards in hand', () => {
    const g = lab(), a = put(g, 0, 'milkmaid'), f = put(g, 0, 'flora'), held = g.give(0, 'milkmaid')!;
    g.buff(a, 2); expect(g.raw(a)).toBe(4);
    g.buff(a, -1); expect(g.raw(a)).toBe(3);
    g.buff(f, 2); expect(g.raw(f)).toBe(CARDS.flora.power + 2);
    g.buff(held, 2); expect(g.raw(held)).toBe(3);
    f.snuffed = true; g.buff(a, 1); expect(g.raw(a)).toBe(4);
  });
  it('the Golden Stairs reward one card per kind in each room', () => {
    const g = lab();
    const cards = [put(g, 0, 'milkmaid'), put(g, 0, 'fifer'), put(g, 0, 'young-listener', 1), put(g, 0, 'mother-bear', 2)];
    const was = cards.map((c) => g.raw(c));
    const s = g.give(0, 'golden-stairs')!; s.room = -1;
    g.player(0).candles = 20;
    g.resolve([[{ type: 'play', uid: s.uid, room: 0 }], []]);
    expect(cards.map((c, i) => g.raw(c) - was[i])).toEqual([3, 3, 3, 3]);
  });
  it('the Lady with the Mask becomes the last On Display card and keeps her Power', () => {
    const g = lab();
    play(g, 0, 'golden-helmet', 1);
    const m = play(g, 0, 'masked-lady', 2);
    expect([m.def, g.raw(m)]).toEqual(['golden-helmet', CARDS['masked-lady'].power]);
    const far = put(g, 0, 'goose', 0);
    expect(g.power(far)).toBe(3);
  });
  it('Galatea borrows Touch abilities, the Gorgon turns to stone', () => {
    let g = lab();
    const gal = put(g, 0, 'galatea'), sl = put(g, 0, 'sleeper');
    g.resolve([[{ type: 'touch', uid: gal.uid }], []]);
    expect([g.raw(sl), sl.touched, gal.touched]).toEqual([2 * CARDS.sleeper.power, false, true]);
    g = lab(); const target = put(g, 1, 'golden-helmet'), plain = put(g, 1, 'sunflowers');
    play(g, 0, 'medusa');
    expect([target.stone, plain.stone, g.displayOn(target)]).toEqual([true, false, false]);
    g.returnToHand(target); expect(target.stone).toBe(false);
  });
  it('the Phoenix and the Hydra survive destruction', () => {
    const g = lab(), p = put(g, 0, 'phoenix'), h = put(g, 0, 'hydra');
    g.destroy(p); expect(p.room).toBeGreaterThanOrEqual(0); expect(g.raw(p)).toBe(CARDS.phoenix.power + 3);
    g.buff(h, 2); g.destroy(h);
    const heads = g.table(0).filter((c) => c.def === 'hydra');
    expect(heads.map((c) => g.raw(c))).toEqual([CARDS.hydra.power + 2, CARDS.hydra.power + 2]);
    // Each copy is a whole Hydra, so it can do it again.
    g.destroy(heads[0]); expect(g.table(0).filter((c) => c.def === 'hydra').length).toBe(3);
    expect(problems(g.s)).toEqual([]);
  });
  it('the Minotaur, the Unicorn, the Dutchman and Penelope act at the end of the hour', () => {
    const g = lab(), m = put(g, 0, 'minotaur'), lamb = put(g, 0, 'milkmaid'), u = put(g, 0, 'unicorn', 1), p = put(g, 1, 'penelope', 1);
    const d = put(g, 0, 'flying-dutchman', 1); put(g, 1, 'red-dragon', 2); put(g, 1, 'red-dragon', 2);
    g.resolve([[], []]);
    expect(lamb.room).toBe(-1); expect(m.room).toBe(0); expect(d.room).toBe(2);
    g.resolve([[], []]); g.resolve([[], []]);
    expect(g.raw(u)).toBeGreaterThanOrEqual(CARDS.unicorn.power + 4);
    expect(g.raw(p)).toBe(CARDS.penelope.power + 7);
  });
  it('Typhoeus gets cheaper with every big card', () => {
    const g = lab(), t = g.give(0, 'typhoeus')!;
    put(g, 0, 'red-dragon'); put(g, 0, 'mad-meg'); put(g, 0, 'milkmaid');
    expect(g.costOf(t)).toBe(4);
  });
});

describe('cards that used to draw', () => {
  it('only four are left that do, besides the Senses, which only draw their own, and one room', () => {
    const draws = COLLECTION.filter((c) => /\bdraw (?!a card,|this,)/i.test(c.text)).map((c) => c.id);
    expect(draws.sort()).toEqual(['astronomer', 'birds-of-joy-and-sorrow', 'sibyl', 'treasure-ship']);
    expect([...Object.values(CARDS).filter((c) => c.token), ...ROOM_LIST].filter((c) => /\bdraw/i.test(c.text)).map((c) => c.id)).toEqual([...SENSES, 'slow-ford']);
  });
  it('Ember Blower lights candles when destroyed', () => {
    const g = lab(); g.destroy(put(g, 0, 'ember-blower'));
    g.resolve([[], []]);
    expect(g.player(0).candles).toBe(4 + 2);
  });
  it('Palm Reader guesses where the opponent plays', () => {
    for (const [room, power] of [[0, 5], [1, 1]]) {
      const g = lab(), c = g.give(0, 'palm-reader')!, e = g.give(1, 'milkmaid')!;
      g.resolve([[{ type: 'play', uid: c.uid, room: 0 }], [{ type: 'play', uid: e.uid, room }]]);
      expect(g.raw(c)).toBe(power);
    }
  });
  it('The Anatomist repeats Unveil abilities, then destroys', () => {
    const g = lab(), a = put(g, 0, 'spanish-singer'), b = put(g, 0, 'goose-girl'), k = put(g, 0, 'emperor-moth', 1);
    const c = play(g, 0, 'anatomist');
    // The Singer has no Unveil, so he can stay.
    expect([a.room, b.room, k.room]).toEqual([0, -1, 1]);
    expect(g.table(0).filter((x) => x.def === 'goose').length).toBe(1);
    expect(g.at(0, 0)).toEqual([a, c]);
  });
  it('The Anatomist and the Gazer can’t send each other round in circles', () => {
    const g = lab();
    put(g, 0, 'anatomist'); put(g, 0, 'crystal-gazer');
    play(g, 0, 'anatomist'); put(g, 0, 'anatomist'); play(g, 0, 'crystal-gazer'); play(g, 0, 'the-scream');
    expect(problems(g.s)).toEqual([]);
  });
  it('Poor Poet’s pages land on the weakest card(s) in each room', () => {
    const g = lab(), a = put(g, 0, 'milkmaid'), b = put(g, 0, 'red-dragon'), c = put(g, 0, 'fifer', 2);
    g.discard(g.give(0, 'poor-poet'));
    expect([a, b, c].map((x) => g.raw(x))).toEqual([4, CARDS['red-dragon'].power, CARDS.fifer.power + 3]);
  });
  it('Wide-Eyed Boy gives the next painting +3, and only that one', () => {
    const g = lab(), boy = put(g, 0, 'young-listener'), s = g.give(0, 'watching-eye')!, a = g.give(0, 'milkmaid')!, b = g.give(0, 'fifer')!;
    const at = (c: Card, room: number): Intent => ({ type: 'play', uid: c.uid, room });
    g.resolve([[{ type: 'touch', uid: boy.uid }, at(s, 2), at(a, 1), at(b, 1)], []]);
    expect([g.raw(a), g.raw(b), boy.mark]).toEqual([4, CARDS.fifer.power, 0]);
  });
  it('The Gleaners pick up the strongest lost card, cheaper', () => {
    const g = lab(), f = put(g, 0, 'gleaners', 1), big = put(g, 0, 'red-dragon'), small = put(g, 0, 'milkmaid');
    g.destroy(small); g.destroy(big);
    g.resolve([[], []]);
    expect(f.done).toBe(true); expect(g.player(0).hand).toContain(big); expect(g.player(0).destroyed).toEqual([small]); expect(g.costOf(big)).toBe(big.cost - 2);
  });
  it('Boy with a Basket feeds only plain cards', () => {
    const g = lab(), a = g.give(0, 'sunflowers')!, b = g.give(0, 'old-shoes')!, c = g.give(0, 'milkmaid')!;
    play(g, 0, 'fruit-boy');
    expect([a, b, c].map((x) => g.raw(x) - CARDS[x.def].power)).toEqual([2, 2, 0]);
  });
  it('The Scholar’s Vision repeats the last Sketch where it is played, and never itself', () => {
    const g = lab(), a = put(g, 0, 'milkmaid', 1);
    play(g, 0, 'scholars-vision', 1); expect(g.raw(a)).toBe(1 + 2); // nothing to repeat yet, only its own +2
    play(g, 0, 'piece-of-turf', 0); expect(g.raw(a)).toBe(3);
    play(g, 0, 'scholars-vision', 1); expect(g.raw(a)).toBe(3 + 2 + 2);
    play(g, 0, 'scholars-vision', 1); expect(g.raw(a)).toBe(7 + 2 + 2);
  });
  it('The Last Sword gives up your strongest card for as much Power off one of theirs', () => {
    const g = lab(), e = put(g, 1, 'red-dragon');
    play(g, 0, 'last-sword'); expect(g.raw(e)).toBe(CARDS['red-dragon'].power); // nothing to give up
    const a = put(g, 0, 'milkmaid'), b = put(g, 0, 'medusa'); put(g, 0, 'lacemaker');
    play(g, 0, 'last-sword'); expect([a.room, b.room]).toEqual([0, -1]); expect(g.raw(e)).toBe(CARDS['red-dragon'].power - CARDS.medusa.power - 1); // with what the Lacemaker added
  });
  it('The Roc hatches at the end of the hour a big card is played', () => {
    const g = lab(), egg = put(g, 0, 'rocs-egg', 1);
    play(g, 0, 'mad-meg'); expect(egg.def).toBe('rocs-egg');
    play(g, 0, 'three-riders'); expect([egg.def, g.raw(egg), egg.room]).toEqual(['roc', 14, 1]); // The Three Riders had given the egg 4.
  });
  it('The Genie never wishes for candles in the last hour', () => {
    for (let seed = 0; seed < 12; seed++) {
      const g = lab(); g.s.hour = 6; g.s.rng = seed;
      expect(g.raw(play(g, 0, 'genie'))).toBe(CARDS.genie.power + 4);
      expect(g.player(0).next).toBe(0);
    }
  });
  it('Ace up the Sleeve counts as raised stakes, says so, and only for its owner', () => {
    const g = lab(), mine = put(g, 0, 'insolent-letter', 1), sharp = put(g, 0, 'cardsharp', 2), theirs = put(g, 1, 'insolent-letter', 1), sharper = put(g, 1, 'cardsharp', 2);
    const extra = (c: Card) => g.power(c) - g.raw(c);
    expect([mine, sharp, theirs, sharper].map(extra)).toEqual([0, 0, 0, 0]);
    const ace = put(g, 0, 'ace-up-sleeve');
    expect([mine, sharp, theirs, sharper].map(extra)).toEqual([5, 4, 0, 0]);
    expect(g.parts(mine)).toEqual([{ n: 5, from: ace }]);
    const c = put(g, 0, 'card-players', 1);
    g.recording = true;
    g.resolve([[{ type: 'touch', uid: c.uid }], []]);
    expect(g.raw(c)).toBe(CARDS['card-players'].power + 6);
    expect(g.events.some((e) => e.t === 'assist' && e.src === ace.uid && e.uid === c.uid)).toBe(true);
    g.player(0).raised = true;
    expect(g.parts(mine)).toEqual([{ n: 5, from: mine }]);
  });
  it('the Runes', () => {
    const g = lab(), w = put(g, 0, 'rune-wanderer', 1), a = put(g, 0, 'milkmaid'), b = put(g, 0, 'red-dragon'), was = g.raw(w);
    play(g, 0, 'rune-ash'); expect([g.raw(a), g.raw(b), g.raw(w)]).toEqual([3, CARDS['red-dragon'].power, was + 1]);
    play(g, 0, 'rune-wolf'); expect([a.repaints, b.repaints]).toEqual([1, 0]);
  });
  it('Rune of the Steed changes the room, and lets one card leave it in the next hour only', () => {
    const g = lab('quiet-town'), a = put(g, 0, 'milkmaid'), b = put(g, 0, 'red-dragon'), c = put(g, 0, 'fifer', 1), e = put(g, 1, 'milkmaid');
    expect(g.canMoveAtAll(a)).toBe(false); g.s.rng = 99; play(g, 0, 'rune-steed'); expect(g.s.rooms[0].def).not.toBe('quiet-town'); g.s.rooms[0].def = 'quiet-town';
    expect([a, b, c, e].map((x) => g.canMoveAtAll(x))).toEqual([true, true, false, false]); expect([1, 2].map((r) => g.whyNotMove(a, r))).toEqual([null, null]);
    expect(g.stage(0, { type: 'move', uid: a.uid, room: 2 })).toBe(true); expect(g.canMoveAtAll(b)).toBe(false);
    const h = lab('quiet-town'), x = put(h, 0, 'milkmaid'); play(h, 0, 'rune-steed'); h.s.rooms[0].def = 'quiet-town'; h.resolve([[], []]); expect(h.canMoveAtAll(x)).toBe(false);
  });
  it('the Lily Pond lifts each side’s first card, and the Mirror Bar copies the strongest', () => {
    let g = lab('lily-pond'); const a = g.give(0, 'milkmaid')!, b = g.give(0, 'fifer')!, e = g.give(1, 'fifer')!;
    const at = (c: Card): Intent => ({ type: 'play', uid: c.uid, room: 0 });
    g.resolve([[at(a), at(b)], [at(e)]]);
    expect([a, b, e].map((c) => g.raw(c) - CARDS[c.def].power)).toEqual([2, 0, 2]);
    g = lab('mirror-bar'); g.s.hour = 4; put(g, 0, 'milkmaid'); put(g, 0, 'drinking-horn'); for (let i = 0; i < 4; i++) put(g, 1, 'lemons-and-rose');
    g.resolve([[], []]); expect(g.at(0, 0).length).toBe(2);
    g.resolve([[], []]); expect(g.at(0, 0).map((c) => c.def)).toEqual(['milkmaid', 'drinking-horn', 'drinking-horn']); expect(g.at(0, 1).length).toBe(4);
  });
});

describe('Repaint', () => {
  it('turns a card into a painting that costs 1 more, keeps gained Power and uses the new Unveil', () => {
    let used = 0;
    for (let seed = 0; seed < 60; seed++) {
      const g = lab(), a = put(g, 0, 'milkmaid'); g.s.rng = seed; g.buff(a, 3); g.recording = true;
      play(g, 0, 'second-thoughts');
      const at = g.events.findIndex((e) => e.t === 'repaint'), id = new Game(g.events[at].snap).find(a.uid)!.def, next = g.events[at + 1];
      expect(CARDS[id].cost).toBe(2); expect(CARDS[id].token || CARDS[id].sketch).toBeFalsy();
      expect(a.repaints).toBe(id === 'changeling' ? 2 : 1); // he goes on by himself at the end of the hour
      expect(next.t === 'unveil' && next.uid === a.uid, id).toBe(!!CARDS[id].unveil);
      used += +!!CARDS[id].unveil;
      expect(new Game(g.events[at].snap).raw(new Game(g.events[at].snap).find(a.uid)!)).toBe(CARDS[id].power + 3);
    }
    expect(used).toBeGreaterThan(10); // about three in ten of them have one
  });
  it('stays quiet in hand, and where Unveil abilities don’t happen', () => {
    for (let seed = 0; seed < 25; seed++) {
      const g = lab('abbey-in-the-oaks'), a = put(g, 0, 'milkmaid'), h = g.give(0, 'milkmaid')!; g.s.rng = seed; g.recording = true;
      g.repaint(a); g.repaint(h);
      expect(g.events.filter((e) => e.t === 'unveil')).toEqual([]);
      expect(g.events.filter((e) => e.t === 'blocked' && e.uid === a.uid && e.what === 'unveil').length).toBe(CARDS[a.def].unveil ? 1 : 0);
    }
  });
  it('goes up to the dearest painting and no further', () => {
    const g = lab(), a = put(g, 0, 'sun-chariot');
    expect(g.repaint(a)).toBe(true); expect(a.cost).toBe(8); const top = a.def;
    expect(g.repaint(a)).toBe(false); expect(a.def).toBe(top);
  });
  it('Medea repaints her neighbours, and only yours', () => {
    const g = lab(), a = put(g, 0, 'milkmaid'), b = put(g, 0, 'red-dragon'), far = put(g, 0, 'fifer', 1), e = put(g, 1, 'fifer');
    const m = play(g, 0, 'medea');
    expect([a.repaints, b.repaints, far.repaints, e.def, m.def]).toEqual([1, 1, 0, 'fifer', 'medea']);
  });
  it('Daphne turns instead of dying', () => {
    const g = lab(), d = put(g, 0, 'daphne');
    expect(g.destroy(d)).toBe(false);
    expect([d.room, d.cost]).toEqual([0, 3]); expect(g.player(0).destroyed).toEqual([]);
  });
  it('the Fox Wife repaints a card in hand at its old cost', () => {
    const g = lab(), a = g.give(0, 'milkmaid')!, b = g.give(0, 'red-dragon')!; g.give(0, 'piece-of-turf');
    play(g, 0, 'fox-wife');
    expect(CARDS[a.def].cost).toBe(2); expect(a.cost + a.costMod).toBe(1); expect(b.def).toBe('red-dragon');
  });
  it('Proteus and Puck work on their own room only', () => {
    const g = lab(), p = put(g, 0, 'proteus');
    const here = play(g, 0, 'milkmaid'), there = play(g, 0, 'milkmaid', 1);
    expect([here.repaints, there.repaints, p.repaints]).toEqual([1, 0, 0]);
    const h = lab(), a = put(h, 0, 'milkmaid'), b = put(h, 0, 'milkmaid', 1), k = put(h, 0, 'puck');
    h.resolve([[], []]); expect([a.repaints, b.repaints, k.repaints]).toEqual([1, 0, 0]);
  });
  it('the Caterpillar changes, uses what it became, then changes again', () => {
    let both = 0;
    for (let seed = 0; seed < 60; seed++) {
      const g = lab(), c = put(g, 0, 'caterpillar'); put(g, 0, 'milkmaid'); g.s.rng = seed;
      g.recording = true; g.resolve([[], []]);
      const own = g.events.filter((e) => e.uid === c.uid && (e.t === 'repaint' || e.t === 'unveil'));
      // What it turned into each time, with "!" for every one that has an Unveil.
      const want = own.filter((e) => e.t === 'repaint').flatMap((e) => (CARDS[new Game(e.snap).find(c.uid)!.def].unveil ? ['repaint', 'unveil'] : ['repaint']));
      expect(own.map((e) => e.t)).toEqual(want);
      expect(c.repaints).toBe(2);
      both += +(want.length === 4);
    }
    expect(both).toBeGreaterThan(3);
  });
  it('Ovid and the White Bull count every coat', () => {
    const g = lab(), a = put(g, 0, 'milkmaid'), plain = put(g, 0, 'red-dragon', 1), o = put(g, 0, 'ovid', 2), bull = put(g, 0, 'white-bull', 2);
    g.repaint(a); g.repaint(a);
    expect(g.parts(a).some((x) => x.from === o && x.n === 2)).toBe(true);
    expect(g.power(plain)).toBe(CARDS['red-dragon'].power); expect(g.power(bull)).toBe(CARDS['white-bull'].power + 4);
  });
});

describe('cards with their own Sketches', () => {
  it('Scheherazade has a Tale for each thing that happens, and only one of each in hand', () => {
    const g = lab(), told = () => g.player(0).hand.map((c) => c.def), early = g.give(0, 'scheherazade')!, foe = put(g, 1, 'red-dragon'), own = put(g, 0, 'milkmaid');
    g.buff(foe, -1); g.buff(early, 1); g.repaint(own); expect(told()).toEqual(['scheherazade']); // still in hand, so she isn't telling anything yet
    g.player(0).hand = []; const s = put(g, 0, 'scheherazade'); g.resolve([[], []]); expect(told()).toEqual([]);
    g.buff(own, 1); expect(told()).toEqual([]); g.buff(s, 1); g.buff(s, 1); expect(told()).toEqual(['tale-fish']);
    g.buff(foe, -1); g.buff(own, -1); expect(told()).toEqual(['tale-fish', 'tale-dawn']);
    g.repaint(put(g, 1, 'milkmaid')); expect(told()).toEqual(['tale-fish', 'tale-dawn', 'tale-net']);
    g.player(0).hand = []; g.buff(foe, -1); expect(told()).toEqual(['tale-dawn']);
    g.player(0).hand = []; g.setPower(s, 9); g.setPower(foe, 1); expect(told()).toEqual(['tale-fish', 'tale-dawn']);
  });
  it('each Tale does what it says', () => {
    const g = lab(), a = put(g, 0, 'milkmaid'), b = put(g, 0, 'mad-meg'), e = put(g, 1, 'red-dragon'); put(g, 1, 'milkmaid');
    play(g, 0, 'tale-net'); expect([g.raw(a), g.raw(e)]).toEqual([1, CARDS['red-dragon'].power - 3]);
    play(g, 0, 'tale-dawn'); expect([g.raw(a), g.raw(b)]).toEqual([3, CARDS['mad-meg'].power + 2]);
    // What they turn into is random, and some of those send the next one away before it has its turn.
    const painted = Array.from({ length: 30 }, (_, i) => { const h = lab(), two = [put(h, 0, 'milkmaid'), put(h, 0, 'mad-meg')]; h.s.rng = (i + 1) * 7919; play(h, 0, 'tale-fish'); return two.map((c) => c.repaints).join(); });
    expect(painted.filter((x) => x === '1,1').length).toBeGreaterThan(20);
  });
  it('the Pact feeds Mephistopheles, and comes back only if it was paid', () => {
    const g = lab(), m = play(g, 0, 'mephistopheles', 1), a = put(g, 0, 'milkmaid');
    const pacts = () => g.player(0).hand.filter((c) => c.def === 'pact');
    const use = (room: number) => { g.player(0).candles = 20; const uid = pacts()[0].uid; g.resolve([[{ type: 'play', uid, room }], []]); };
    expect(pacts().length).toBe(1);
    use(0); expect([a.room, g.raw(m), pacts().length]).toEqual([-1, CARDS.mephistopheles.power + 4, 1]);
    use(1); expect([m.room, g.raw(m), pacts().length]).toEqual([1, CARDS.mephistopheles.power + 4, 0]); // only he is there, and he is safe
  });
  it('the Sibyl’s Prophecies are in the deck from the start, and say nothing to the other side', () => {
    const deck = [...blank.slice(1), 'sibyl'], g = Game.create({ seed: 5, decks: [deck, blank], rooms: ['field-of-crows', 'lily-pond', 'quiet-town'] });
    const all = [...g.player(0).deck, ...g.player(0).hand];
    expect(all.length).toBe(15); expect(all.filter((c) => c.def.startsWith('prophecy-')).length).toBe(3);
    expect(all.filter((c) => c.created).length).toBe(3);
    expect(g.viewFor(1).players[0].deck.every((c) => c.def === 'hidden')).toBe(true);
    expect(g.player(1).deck.length + g.player(1).hand.length).toBe(12);
  });
  it('each Prophecy comes true', () => {
    const g = lab(), a = put(g, 0, 'milkmaid'), big = put(g, 0, 'red-dragon'), weak = put(g, 1, 'milkmaid'), strong = put(g, 1, 'mad-meg');
    play(g, 0, 'prophecy-bough'); expect([g.raw(a), g.raw(big)]).toEqual([1, CARDS['red-dragon'].power + 4]);
    play(g, 0, 'prophecy-flood'); expect(strong.room).not.toBe(0);
    play(g, 0, 'prophecy-fire'); expect(weak.room).toBe(0); g.s.hour = 6; expect(play(g, 1, 'goose').room).toBe(-1); // the one played in the last hour
  });
  it('every card that makes others lists real ones', () => {
    for (const [id, made] of Object.entries(MAKES)) { expect(CARDS[id], id).toBeDefined(); for (const m of made) expect(CARDS[m]?.token || MAKES[m]?.includes(id), m).toBe(true); }
  });
});

describe('what a room would stop', () => {
  const kinds = (g: Game, id: string, room = 0) => g.clashes(g.make(0, id), room).map((c) => c.what);
  it('is known before the card is played, for every rule that stops something', () => {
    const cases: [string, string, string, string][] = [
      ['abbey-in-the-oaks', 'milkmaid', 'unveil', 'fifer'], ['ruined-gallery', 'fifer', 'display', 'milkmaid'],
      ['prison-of-stairs', 'reverend-on-ice', 'pinned', 'milkmaid'], ['prison-of-stairs', 'snake-charmer', 'pinned', 'the-widow'],
      ['waters-of-forgetting', 'fifer', 'stone', 'milkmaid'], ['falling-city', 'milkmaid', 'doom', ''], ['masked-ball', 'milkmaid', 'change', ''],
      ['river-bend', 'milkmaid', 'cross', 'chained-goldfinch'], ['homeward-beach', 'milkmaid', 'back', 'chained-goldfinch'],
    ];
    for (const [room, hit, what, miss] of cases) {
      expect(kinds(lab(room), hit), `${hit} in ${room}`).toContain(what);
      if (miss) expect(kinds(lab(room), miss), `${miss} in ${room}`).toEqual([]);
    }
    expect(cases.length).toBe(9);
  });
  it('and only for the card it will happen to, when two are played in the same hour', () => {
    for (const [room, what] of [['falling-city', 'doom'], ['river-bend', 'cross']]) {
      const g = lab(room), a = g.give(0, 'milkmaid')!, b = g.give(0, 'fifer')!;
      expect([kinds(g, 'milkmaid'), kinds(g, 'piece-of-turf')]).toEqual([[what], []]);
      expect(g.stage(0, { type: 'play', uid: a.uid, room: 0 })).toBe(true);
      expect([g.clashes(a, 0).map((c) => c.what), g.clashes(b, 0)]).toEqual([[what], []]);
      g.resolve([[{ type: 'play', uid: b.uid, room: 0 }], []]); expect(kinds(g, 'milkmaid')).toEqual([]);
    }
  });
  it('covers every room that has such a rule', () => {
    const rules = ['noUnveil', 'noDisplay', 'sealed', 'forget', 'swaps', 'rejects', 'dooms', 'crosses'] as const;
    for (const r of ROOM_LIST) if (rules.some((k) => r[k])) expect(COLLECTION.some((c) => kinds(lab(r.id), c.id).length), r.id).toBe(true);
    for (const r of ROOM_LIST) if (!rules.some((k) => r[k])) for (const c of COLLECTION) expect(kinds(lab(r.id), c.id), `${c.id} in ${r.id}`).toEqual([]);
  }, 20_000);
  it('includes enemy cards, and names them', () => {
    const g = lab(), v = put(g, 1, 'vacuum-philosopher');
    expect(g.clashes(g.make(0, 'milkmaid'), 0)).toMatchObject([{ what: 'unveil', by: v.uid }]);
    expect(kinds(g, 'milkmaid', 1)).toEqual([]);
    put(g, 1, 'cerberus', 2);
    expect(kinds(g, 'piece-of-turf')).toEqual(['sketch']);
  });
  it('tells the truth: a stopped Unveil really doesn’t happen, and an unlisted one does', () => {
    for (const room of [undefined, 'abbey-in-the-oaks']) {
      const g = room ? lab(room) : lab(), c = g.give(0, 'milkmaid')!, h = g.give(0, 'goose-girl')!;
      const stopped = g.clashes(c, 0).some((x) => x.what === 'unveil');
      g.resolve([[{ type: 'play', uid: c.uid, room: 0 }], []]);
      expect(g.raw(h) > CARDS['goose-girl'].power, String(room)).toBe(!stopped);
    }
  });
});

describe('new rooms', () => {
  it('the Lonely Shore takes one card an hour, Sketches included', () => {
    const g = lab('lonely-shore'), a = g.give(0, 'milkmaid')!, b = g.give(0, 'piece-of-turf')!;
    expect(g.stage(0, { type: 'play', uid: a.uid, room: 0 })).toBe(true);
    expect(g.whyNotPlay(0, b, 0)).toMatch(/one card/);
    expect(g.whyNotPlay(0, b, 1)).toBeNull();
  });
  it('forgetting, copying, calm and storms', () => {
    let g = lab('waters-of-forgetting'); const f = play(g, 0, 'fifer'); expect(f.stone).toBe(true);
    g = lab('copyists-room'); play(g, 0, 'goose-girl'); play(g, 0, 'milkmaid'); expect(g.player(0).hand.map((c) => c.def)).toEqual(['goose-girl', 'milkmaid']);
    g = lab('white-church'); const m = put(g, 0, 'milkmaid'); g.buff(m, -3); expect(g.raw(m)).toBe(1);
    // What was lost somewhere else comes back there: when it's played, moved or brought there, and when the room opens.
    const hurt = (c: Card) => { c.mod = -4; return c; }, fresh = (c: Card) => expect([c.room, c.mod]).toEqual([0, 0]);
    const own = hurt(g.give(0, 'rose-banquet')!); g.player(0).candles = 40; g.resolve([[{ type: 'play', uid: own.uid, room: 0 }], []]); fresh(own); const v = hurt(put(g, 1, 'medusa', 1)); expect(v.mod).toBe(-4); g.move(v, 0); fresh(v);
    const up = put(g, 0, 'medusa', 1); g.buff(up, 3); g.move(up, 0); expect(up.mod).toBe(3);
    const x = hurt(g.give(1, 'lacemaker')!); g.arrive(1, x, 0); fresh(x);
    const late = Game.create({ seed: 7, decks: [blank, blank], rooms: ['quiet-town', 'white-church', 'lily-pond'] }), y = hurt(put(late, 0, 'medusa', 1)); y.mod = -2; late.resolve([[], []]); expect([late.s.rooms[1].open, y.mod]).toEqual([true, 0]);
    g = lab('storm-city'); const d = put(g, 0, 'red-dragon'); g.resolve([[], []]); expect(g.raw(d)).toBe(CARDS['red-dragon'].power - 2);
    g = lab('quiet-bedroom'); expect([g.power(put(g, 0, 'goose')), g.power(put(g, 0, 'milkmaid'))]).toEqual([4, 1]);
    g = lab('architects-dream'); for (const id of ['milkmaid', 'lacemaker', 'rhinoceros']) put(g, 0, id); expect(g.total(0, 0) - g.at(0, 0).reduce((n, c) => n + g.power(c), 0)).toBe(5);
  });
  it('opening rooms hand things out fairly', () => {
    for (const id of ['golden-castle', 'hunting-wood', 'cabinet-of-wonders', 'slow-ford', 'silent-sphinx', 'great-hall', 'iron-works']) {
      const g = Game.create({ seed: 3, decks: [blank, blank], rooms: [id, 'quiet-town', 'lily-pond'] });
      expect(problems(g.s), id).toEqual([]);
      expect(g.player(0).hand.length, id).toBe(g.player(1).hand.length);
      expect(ROOMS[id].text.length).toBeGreaterThan(10);
    }
    expect(Game.create({ seed: 3, decks: [blank, blank], rooms: ['golden-castle', 'quiet-town', 'lily-pond'] }).player(0).candles).toBe(2);
  });
});

describe('Stopped effects', () => {
  const watch = (...open: string[]) => { const g = lab(...open); g.recording = true; return g; };
  /** What the match screen is told when something doesn't happen. */
  const told = (g: Game, c: Card) => g.events.filter((e) => e.t === 'blocked' && e.uid === c.uid);
  it('name the room that stopped them', () => {
    for (const [room, id, what] of [['abbey-in-the-oaks', 'milkmaid', 'unveil'], ['ruined-gallery', 'hooded-friar', 'display']] as const) {
      const g = watch(room), c = play(g, 0, id);
      expect(told(g, c), id).toMatchObject([{ what, srcRoom: 0 }]);
    }
  });
  it('name the card that stopped them', () => {
    const g = watch(), pump = put(g, 1, 'vacuum-philosopher'), c = play(g, 0, 'milkmaid');
    expect(told(g, c)).toMatchObject([{ what: 'unveil', src: pump.uid }]);
    const h = watch(), dog = put(h, 1, 'cerberus'), s = play(h, 0, 'piece-of-turf');
    expect(told(h, s)).toMatchObject([{ what: 'sketch', src: dog.uid }]);
  });
  it('are not announced where nothing is stopped', () => {
    const g = watch(), c = play(g, 0, 'milkmaid');
    expect(told(g, c)).toEqual([]);
  });
  it('say how many candles change, and when', () => {
    const g = watch(), c = play(g, 0, 'fire-thief');
    expect(g.events.filter((e) => e.t === 'candles' && e.src === c.uid)).toMatchObject([{ side: 0, n: 2, when: 'next' }, { side: 1, n: 1, when: 'next' }]);
  });
});
