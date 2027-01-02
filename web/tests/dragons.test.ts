import { describe, expect, it } from 'vitest';
import { CARDS, STRAYS } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { ROOMS } from '../src/engine/rooms';
import { problems } from '../src/engine/trace';
import { type Card, type Intent, type Side } from '../src/engine/types';

// The Dragon tag, the cards that came with it and the Dragon's Den.
const blank = STARTER_DECKS.find((d) => d.id === 'still-lifes')!.cards, QUIET = ['quiet-town', 'field-of-crows', 'lily-pond'];
function lab(room = 'quiet-town', hour = 3): Game {
  const g = Game.create({ seed: 11, decks: [blank, blank], rooms: [room, ...QUIET.filter((r) => r !== room)].slice(0, 3) });
  g.s.rooms.forEach((r) => { r.open = true; }); g.s.hour = hour;
  for (const p of g.s.players) { p.hand = []; p.deck = []; p.candles = 40; p.purse = 3; }
  return g;
}
const put = (g: Game, side: Side, id: string, room = 0, power?: number): Card => { const c = g.summon(side, id, room)!; if (power !== undefined) g.setPower(c, power); return c; };
const hold = (g: Game, side: Side, id: string): Card => g.give(side, id)!;
function play(g: Game, side: Side, id: string | Card, room = 0): Card {
  const c = typeof id === 'string' ? hold(g, side, id) : id, plan: Intent[] = [{ type: 'play', uid: c.uid, room }]; g.player(side).candles = 40;
  g.resolve([side ? [] : plan, side ? plan : []]); expect(problems(g.s)).toEqual([]); return c;
}

describe('the Dragon tag', () => {
  it('is on the dragons, and not on the people around them', () => {
    expect(Object.values(CARDS).filter((c) => c.dragon).map((c) => c.id).sort()).toEqual(['cetus', 'cloud-dragon', 'fafner', 'festival-dragon', 'fuji-dragon', 'georges-dragon', 'gorynych', 'hydra', 'leviathan', 'red-dragon', 'ryujin', 'salt-dragon', 'wawel-dragon']);
  });
  it('wakes the Dragon Gods in every room, however many there are, and the Princess in hers', () => {
    const g = lab(), lady = put(g, 0, 'dragon-princess'), was = g.total(2, 0); put(g, 0, 'dragon-gods', 1);
    expect([g.power(lady), g.total(2, 0)]).toEqual([1, was]);
    const d = put(g, 0, 'hydra', 1); expect([g.power(lady), g.total(2, 0)]).toEqual([1, was + 3]);
    const w = put(g, 0, 'wawel-dragon'); expect([g.power(lady), g.total(2, 0)]).toEqual([11, was + 3]);
    g.petrify(d); put(g, 1, 'hydra', 2); expect(g.total(2, 0)).toBe(was + 3); g.destroy(d); g.destroy(w); expect(g.total(2, 0)).toBe(was);
  });
  it('gives the Dragon Slayer 5 Power when he destroys one', () => {
    for (const [prey, more] of [['hydra', 5], ['leviathan', 0], ['ogre', 0]] as const) {
      const g = lab(), c = put(g, 0, 'dragon-slayer'), foe = put(g, 1, prey, 0, 4); c.progress = 2; g.resolve([[], []]);
      expect(g.raw(c), prey).toBe(6 + more); expect(foe.room, prey).toBe(prey === 'leviathan' ? 0 : -1);
    }
  });
});

describe('the dragons', () => {
  it('The Festival Dragon costs what the hour leaves of 11', () => {
    const g = lab(), c = hold(g, 0, 'festival-dragon'); for (const [purse, cost] of [[1, 10], [5, 6], [6, 5], [12, 0]]) { g.player(0).purse = purse; expect(g.costOf(c)).toBe(cost); }
  });
  it('Ryūjin destroys the enemy card that moved last, wherever it is', () => {
    const g = lab(), [a, b, still, own] = [put(g, 1, 'ogre', 0), put(g, 1, 'ogre', 1), put(g, 1, 'judith', 2), put(g, 0, 'ogre', 1)];
    g.move(b, 2); g.move(a, 1); g.move(own, 2); play(g, 0, 'ryujin'); expect([a, b, still, own].map((x) => x.room)).toEqual([-1, 2, 2, 2]);
    play(g, 0, 'ryujin', 1); expect(b.room).toBe(-1); play(g, 0, 'ryujin', 1); expect(still.room).toBe(2);
  });
  it('Gorynych becomes two when it loses a duel, whoever started it, and those two don’t start one', () => {
    for (let seed = 1; seed < 30; seed++) {
      const g = lab(); g.s.rng = seed * 7919; for (const r of [0, 1, 2]) put(g, 1, 'rhinoceros', r, 20);
      const c = play(g, 0, 'gorynych'), heads = g.table(0); expect(c.room).toBe(-1); expect(heads.map((x) => [x.def, x.fights])).toEqual([['gorynych', 0], ['gorynych', 0]]);
    }
    const f = lab(), d = put(f, 0, 'gorynych'), foe = put(f, 1, 'pig', 0, 30); f.buff(d, 1); f.duel(foe, d); const heads = f.table(0); expect(heads).toHaveLength(2); f.duel(foe, heads[0]); expect(f.table(0)).toHaveLength(3); expect(f.table(0).every((x) => f.raw(x) === 13 && x.def === 'gorynych')).toBe(true);
    const w = lab(), e = put(w, 1, 'pig'), win = play(w, 0, 'gorynych'); expect([win.room, e.room]).toEqual([0, 0]);
  });
  it('Leviathan changes all three rooms and can’t be destroyed, but it can lose Power', () => {
    const g = lab(), was = g.s.rooms.map((r) => r.def), c = play(g, 0, 'leviathan'); for (const r of g.s.rooms) expect(was).not.toContain(r.def); expect(new Set(g.s.rooms.map((r) => r.def)).size).toBe(3);
    const f = lab(), d = put(f, 0, 'leviathan'); expect(f.destroy(d)).toBe(false); f.buff(d, -4); expect([d.room, f.raw(d)]).toEqual([0, 14]); expect(c.def).toBe('leviathan');
  });
  it('Dragon over Fuji doubles everything that shows 10', () => {
    const g = lab(), a = put(g, 0, 'pig', 1, 10), b = put(g, 0, 'pig', 1, 9), foe = put(g, 1, 'pig', 1, 10), c = play(g, 0, 'fuji-dragon'); expect([a, b, foe, c].map((x) => g.raw(x))).toEqual([20, 9, 10, 20]);
  });
  it('The Salt Dragon gets what the boy gains, and shares what it gains', () => {
    const g = lab(), pig = put(g, 0, 'pig'), boy = put(g, 0, 'salt-boy'); g.trigger(boy); const d = g.table(0).find((x) => x.def === 'salt-dragon')!, now = () => [pig, boy, d].map((x) => g.raw(x));
    expect(now()).toEqual([3, 5, 1]); g.buff(boy, 2); expect(now()).toEqual([5, 5, 3]); g.buff(d, 1); expect(now()).toEqual([6, 5, 4]); g.buff(boy, -1); expect(now()).toEqual([6, 4, 4]);
    const second = put(g, 0, 'salt-boy'); g.trigger(second); const all = () => g.table(0).reduce((n, x) => n + g.raw(x), 0); g.buff(second, 1); expect(all()).toBeLessThan(100); expect(problems(g.s)).toEqual([]);
    g.destroy(d); g.buff(boy, 3); expect([g.raw(d), g.raw(boy)]).toEqual([7 + (g.raw(d) - 7), 4]); expect(g.raw(d)).toBeGreaterThan(6);
    const f = lab(), lone = put(f, 0, 'salt-boy'); f.buff(lone, 2); expect(f.raw(lone)).toBe(7);
  });
  it('The Salt Dragon feeds a neighbour at the end of the hour', () => {
    const g = lab(), pig = put(g, 0, 'pig'), d = put(g, 0, 'salt-dragon'); g.resolve([[], []]); expect([g.raw(pig), g.raw(d)]).toEqual([4, 1]);
  });
  it('Cetus takes a card from their hand when it wins, and turns to stone when it loses', () => {
    const g = lab(); put(g, 1, 'pig'); const prize = hold(g, 1, 'ogre'), c = play(g, 0, 'cetus'); expect([prize.owner, prize.room, c.stone, g.raw(c)]).toEqual([0, 0, false, 5]); expect(g.player(1).hand).not.toContain(prize);
    const f = lab(); put(f, 1, 'pig', 0, 9); hold(f, 1, 'ogre'); const d = play(f, 0, 'cetus'); expect([d.stone, f.raw(d), f.table(0).length]).toEqual([true, 8, 1]);
    const n = lab(); hold(n, 1, 'ogre'); const e = play(n, 0, 'cetus'); expect([e.stone, n.raw(e), n.table(0).length]).toEqual([false, 5, 1]);
  });
  it('Fafner needs a room you’re winning, and is Distorted in your hand for as long as you’re winning two', () => {
    const g = lab(), c = hold(g, 0, 'fafner'), now = (x = g) => { const y = x.find(c.uid)!; return [x.costOf(y), x.raw(y)]; }; expect(g.whyNotPlay(0, c, 0)).not.toBeNull(); put(g, 0, 'pig'); expect(g.whyNotPlay(0, c, 0)).toBeNull();
    g.resolve([[], []]); expect(now()).toEqual([12, 2]); const b = put(g, 0, 'pig', 1); g.resolve([[], []]); expect(now()).toEqual([2, 12]); g.heed(); g.resolve([[], []]); expect(now()).toEqual([2, 12]);
    g.destroy(b); g.heed(); expect(now()).toEqual([12, 2]); expect(g.player(0).stats.distorts).toBe(2);
  });
  it('Fafner turns over in the middle of an hour, and stays as he was once he’s played', () => {
    const g = lab(), c = hold(g, 0, 'fafner'), a = put(g, 0, 'pig', 0); g.recording = true; play(g, 0, 'pig', 1);
    const e = g.takeEvents(), at = (t: string) => e.findIndex((x) => x.t === t); expect(at('distort')).toBeGreaterThan(at('reveal')); expect(at('distort')).toBeLessThan(e.map((x) => x.t).lastIndexOf('hour')); expect(e.filter((x) => x.t === 'distort')).toHaveLength(1);
    g.recording = false; play(g, 0, c, 2 - 1); expect([c.room, g.raw(c)]).toEqual([1, 12]); g.destroy(a); put(g, 1, 'pig', 1, 60); g.resolve([[], []]); expect([c.room, g.raw(c)]).toEqual([1, 12]);
    g.returnToHand(c); g.heed(); expect([g.costOf(c), g.raw(c)]).toEqual([12, 2]);
  });
  it('Fafner stays Distorted if another card did it', () => {
    const g = lab(), c = hold(g, 0, 'fafner'); g.distort(c); g.heed(); expect(g.raw(c)).toBe(12); put(g, 0, 'pig', 0); const b = put(g, 0, 'pig', 1); g.heed(); expect(g.raw(c)).toBe(12); g.destroy(b); g.heed(); expect(g.raw(c)).toBe(12);
    put(g, 0, 'pig', 1); g.distort(c); g.heed(); expect(g.raw(c)).toBe(12);
  });
  it('Fafner sees the moves you plan, and an enemy move in the same hour doesn’t change what he costs', () => {
    const ready = () => { const g = lab(), c = hold(g, 0, 'fafner'), walker = put(g, 0, 'reverend-on-ice', 0); put(g, 0, 'pig', 0); g.heed(); g.player(0).candles = 2; return { g, c, plan: [{ type: 'move', uid: walker.uid, room: 1 }, { type: 'play', uid: c.uid, room: 0 }] as Intent[] }; };
    const { g, c, plan } = ready(), t = g.clone(); expect(plan.map((i) => t.stage(0, i))).toEqual([true, true]); expect(t.raw(t.find(c.uid)!)).toBe(12); g.resolve([plan, []]); expect([c.room, g.raw(c), problems(g.s)]).toEqual([0, 12, []]);
    const f = ready(), foe = put(f.g, 1, 'reverend-on-ice', 2, 30); f.g.s.first = 1; f.g.resolve([f.plan, [{ type: 'move', uid: foe.uid, room: 1 }]]); expect([foe.room, f.c.room, f.g.raw(f.c)]).toEqual([1, 0, 12]);
  });
  it('tells the other side nothing about Fafner', () => {
    const g = lab(), c = hold(g, 0, 'fafner'); put(g, 0, 'pig', 0); put(g, 0, 'pig', 1); g.heed(); expect(c.turned).toBe(true); expect('turned' in g.viewFor(1).players[0].hand[0]).toBe(false); expect(g.viewFor(0).players[0].hand[0].turned).toBe(true);
  });
  it('An enemy card that moves in the same hour doesn’t keep Fafner out', () => {
    const g = lab(); put(g, 0, 'pig'); const c = hold(g, 0, 'fafner'), foe = put(g, 1, 'reverend-on-ice', 1, 9); g.s.first = 1;
    g.resolve([[{ type: 'play', uid: c.uid, room: 0 }], [{ type: 'move', uid: foe.uid, room: 0 }]]); expect([foe.room, c.room, c.revealed]).toEqual([0, 0, true]);
    const f = lab(), d = hold(f, 0, 'fafner'); f.resolve([[{ type: 'play', uid: d.uid, room: 0 }], []]); expect(d.room).toBe(-1);
  });
  it('The Wawel Cave turns into the dragon once it has destroyed three cards', () => {
    const g = lab('quiet-town', 1), c = put(g, 0, 'wawel-cave'); for (let i = 0; i < 3; i++) put(g, 0, 'pig');
    g.resolve([[], []]); g.resolve([[], []]); expect([c.def, c.progress, g.count(0, 0)]).toEqual(['wawel-cave', 2, 2]); g.resolve([[], []]); expect([c.def, g.raw(c), g.count(0, 0)]).toEqual(['wawel-dragon', 15, 1]);
    const f = lab(), d = put(f, 0, 'wawel-cave'); put(f, 0, 'leviathan'); f.resolve([[], []]); expect(d.progress).toBe(0);
  });
  it('Saint George’s Dragon duels what you play beside it, and a winner destroys it and brings a Rose', () => {
    const g = lab(), d = put(g, 0, 'georges-dragon'), weak = play(g, 0, 'pig'); expect([weak.room, d.room]).toEqual([-1, 0]);
    const knight = play(g, 0, 'gorynych'), rose = g.player(0).hand.find((x) => x.def === 'rose')!; expect([knight.room, g.raw(knight), g.costOf(rose), g.raw(rose), d.room, g.player(0).destroyed.includes(d)]).toEqual([0, 17, 0, 5, -1, true]);
    const safe = lab(); put(safe, 0, 'georges-dragon'); expect(play(safe, 0, 'pig', 1).room).toBe(1);
    const f = lab(), e = put(f, 0, 'georges-dragon'); put(f, 0, 'ace-up-sleeve', 1); const even = hold(f, 0, 'pig'); f.setPower(even, 5); play(f, 0, even); expect([even.room, f.raw(even), e.room, f.player(0).hand.length]).toEqual([0, 5, 0, 0]);
  });
  it('says beforehand what Saint George’s Dragon will do', () => {
    const g = lab(); put(g, 0, 'georges-dragon'); const c = hold(g, 0, 'pig'), big = hold(g, 0, 'wawel-dragon');
    expect(g.clashes(c, 0).map((x) => x.what)).toEqual(['doom']); expect(g.clashes(big, 0).map((x) => x.what)).toEqual(['duel']); expect(g.clashes(c, 1)).toEqual([]);
    // A card dragged straight from the testing room's cabinet isn't part of the match yet, on either side of the room.
    const loose = g.make(0, 'pig'); expect(g.clashes(loose, 0).map((x) => x.what)).toEqual(['doom']); expect(g.clashes(g.make(1, 'pig'), 0)).toEqual([]); expect(CARDS.judith.outlook!(g, g.make(1, 'judith'), 0)?.good).toBe(true);
  });
});

describe('the Dragon’s Den', () => {
  it('brings a random dragon to each side at the end of hour 5', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed < 80; seed++) {
      const g = lab('dragons-den', 5), came: string[] = [], own = g.arrive.bind(g); let inside = false; g.s.rng = seed * 7919;
      g.arrive = (side, what, room, as) => { if (inside) return own(side, what, room, as); came.push(`${side}${room}`); seen.add(what as string); inside = true; const c = own(side, what, room, as); inside = false; return c; };
      ROOMS['dragons-den'].onHour!(g, 0); expect(came).toEqual(['00', '10']); expect(problems(g.s)).toEqual([]);
    }
    expect([...seen].sort()).toEqual(STRAYS.filter((c) => c.dragon).map((c) => c.id).sort()); expect(ROOMS['dragons-den'].due).toBe(5);
  });
});
