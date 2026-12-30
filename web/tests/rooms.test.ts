import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { ROOM_LIST, ROOMS } from '../src/engine/rooms';
import { problems } from '../src/engine/trace';
import { type Card, HAND_LIMIT, type Intent, type Side } from '../src/engine/types';

const blank = STARTER_DECKS[3].cards, QUIET = ['quiet-town', 'field-of-crows', 'lily-pond'], both = [0, 1] as Side[];
/** Only the rooms named are open, and nobody has any cards. */
function lab(hour: number, ...open: string[]): Game {
  const g = Game.create({ seed: 7, decks: [blank, blank], rooms: [...open, ...QUIET].slice(0, 3) });
  g.s.rooms.forEach((r, i) => { r.open = i < open.length; r.cards = [[], []]; });
  g.s.hour = hour;
  for (const p of g.s.players) { p.hand = []; p.deck = []; p.candles = 20; p.purse = 3; p.wide = 0; }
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
const rest = (g: Game) => { g.resolve([[], []]); expect(problems(g.s)).toEqual([]); };
/** A match in which this room has just opened. */
const opened = (id: string, seed = 3) => Game.create({ seed, decks: [blank, blank], rooms: [id, 'quiet-town', 'field-of-crows'] });

describe('rooms that bring something when they open', () => {
  it('a card with Touch, or with a Commission, for each side', () => {
    for (let seed = 1; seed < 12; seed++) for (const [id, kind] of [['great-hall', 'touch'], ['iron-works', 'commission']] as const) {
      const g = opened(id, seed);
      for (const s of both) { const [c, ...more] = g.at(0, s); expect(more.length, id).toBe(0); expect(!!CARDS[c.def][kind], `${c.def} in ${id}`).toBe(true); }
      expect(problems(g.s)).toEqual([]);
    }
  });
  it('the Slow Ford makes hands bigger for good, and both sides draw', () => {
    const g = opened('slow-ford'), quiet = opened('quiet-town');
    for (const s of both) { expect(g.player(s).hand.length).toBe(quiet.player(s).hand.length + 1); expect(g.holds(s)).toBe(HAND_LIMIT + 2); }
    g.redecorate(0); expect(g.holds(0)).toBe(HAND_LIMIT + 2);
    while (g.give(0, 'milkmaid')); expect(g.player(0).hand.length).toBe(HAND_LIMIT + 2);
  });
  it('the Silent Sphinx has Rubble for everybody, and likes it', () => {
    const g = opened('silent-sphinx');
    for (const s of both) {
      expect(g.at(0, s).map((c) => [c.def, g.power(c)])).toEqual([['rubble', 3]]);
      expect([...g.player(s).deck, ...g.player(s).hand].filter((c) => c.def === 'rubble').length).toBe(1);
    }
    expect(g.power(put(g, 0, 'rubble', 1))).toBe(0);
  });
});

describe('rooms that act at the end of one hour', () => {
  it('say so when that hour starts, and never at any other time', () => {
    for (const r of ROOM_LIST.filter((x) => x.due)) {
      const g = lab(r.due! - 1, r.id); g.recording = true;
      rest(g); expect(g.takeEvents().filter((e) => e.t === 'due'), r.id).toMatchObject([{ room: 0, snap: { hour: r.due } }]);
      rest(g); expect(g.takeEvents().filter((e) => e.t === 'due'), r.id).toEqual([]);
    }
  });
  it('are every room whose rule names an hour', () => {
    for (const r of ROOM_LIST) expect(r.due, r.id).toBe(Number(/end of hour (\d)/.exec(r.text)?.[1] ?? 0) || undefined);
  });
  it('are used up afterwards, and never turn up again once their hour is over', () => {
    const g = lab(3, 'steam-railway'); expect(g.finished(0)).toBe(false);
    rest(g); expect(g.finished(0)).toBe(true);
    for (let i = 0; i < 60; i++) { g.s.hour = 5; g.redecorate(0); expect(ROOMS[g.s.rooms[0].def].due ?? 6).toBeGreaterThanOrEqual(5); g.s.rooms[0].cards = [[], []]; }
  });
  it('the Last Day takes only the side that’s losing', () => {
    let g = lab(4, 'last-day'); const a = put(g, 0, 'red-dragon'), b = put(g, 1, 'milkmaid'), c = put(g, 1, 'goose');
    rest(g); expect([a.room, b.room, c.room]).toEqual([0, -1, -1]);
    g = lab(4, 'last-day'); const d = put(g, 0, 'milkmaid'), e = put(g, 1, 'milkmaid');
    rest(g); expect([d.room, e.room]).toEqual([0, 0]);
    g = lab(3, 'last-day'); const f = put(g, 0, 'red-dragon'), h = put(g, 1, 'milkmaid');
    rest(g); expect([f.room, h.room]).toEqual([0, 0]);
  });
  it('the Steam Railway brings two cards of the same Cost', () => {
    for (let k = 0; k < 10; k++) {
      const g = lab(3, 'steam-railway'); g.s.rng = k * 977 + 1; g.recording = true;
      rest(g);
      const [a, b] = g.takeEvents().filter((e) => e.t === 'summon' && e.srcRoom === 0 && e.src === undefined).map((e) => new Game(e.snap).find(e.uid!)!);
      expect(CARDS[a.def].cost).toBe(CARDS[b.def].cost); expect([a.owner, b.owner]).toEqual([0, 1]);
    }
  });
});

describe('reworked rooms', () => {
  it('the Sea of Ice no longer asks for more candles', () => {
    const g = lab(3, 'sea-of-ice'), c = g.give(0, 'milkmaid')!; expect(g.costOf(c, 0)).toBe(g.costOf(c));
    put(g, 1, 'goose'); expect([g.total(0, 0), g.total(0, 1)]).toEqual([4, 1]);
  });
  it('the Masked Ball lets the new card use its Unveil', () => {
    let used = 0;
    for (let k = 0; k < 30; k++) {
      const g = lab(3, 'masked-ball'); g.s.rng = k * 131 + 7; g.recording = true;
      const c = play(g, 0, 'milkmaid'), at = g.events.findIndex((e) => e.t === 'transform' && e.uid === c.uid);
      expect(at).toBeGreaterThan(0);
      const now = new Game(g.events[at].snap).find(c.uid)!.def, went = g.events.slice(at).some((e) => e.t === 'unveil' && e.uid === c.uid && e.srcRoom === 0);
      expect(went, now).toBe(!!CARDS[now].unveil); if (went) used++;
    }
    expect(used).toBeGreaterThan(3);
  });
  it('a Shade has the Power of the card it replaces, and a lost Shade leaves nothing', () => {
    const g = lab(3, 'isle-of-the-dead', 'quiet-town'), c = put(g, 0, 'red-dragon', 1); g.buff(c, 3);
    g.destroy(c);
    const [shade] = g.at(0, 0); expect([shade.def, g.raw(shade)]).toEqual(['shade', CARDS['red-dragon'].power + 3]);
    g.destroy(shade); expect(g.at(0, 0)).toEqual([]);
    g.discard(g.give(1, 'milkmaid')!); expect(g.at(0, 1).map((x) => g.raw(x))).toEqual([CARDS.milkmaid.power]);
    expect([CARDS.shade.cost, CARDS.shade.power]).toEqual([2, 0]);
  });
  it('the Unfinished Tower pays one card of the first to fill it, for good and only once', () => {
    const g = lab(2, 'unfinished-tower', 'quiet-town'), cs = [0, 1, 2, 3].map(() => put(g, 0, 'goose'));
    rest(g); expect(cs.map((c) => g.raw(c)).sort()).toEqual([1, 1, 1, 7]); expect(g.finished(0)).toBe(true);
    const lucky = cs.find((c) => g.raw(c) === 7)!; g.move(lucky, 1); expect(g.power(lucky)).toBe(7);
    put(g, 0, 'goose'); const theirs = [0, 1, 2, 3].map(() => put(g, 1, 'goose'));
    rest(g); expect(theirs.map((c) => g.raw(c))).toEqual([1, 1, 1, 1]); expect(g.at(0, 0).map((c) => g.raw(c))).toEqual([1, 1, 1, 1]);
  });
  it('the Moonlit River lifts the card, not the room, and only while it’s alone', () => {
    const g = lab(3, 'moonlit-river'), c = put(g, 0, 'milkmaid'); expect([g.power(c), g.raw(c)]).toEqual([6, 1]);
    const d = put(g, 0, 'goose'); expect([g.power(c), g.power(d)]).toEqual([1, 1]);
  });
  it('the Prison of Stairs holds cards, but doesn’t protect them', () => {
    const g = lab(3, 'prison-of-stairs'), c = put(g, 0, 'milkmaid');
    expect([g.moveRandom(c), g.returnToHand(c)]).toEqual([false, false]); expect(g.destroy(c)).toBe(true);
  });
  it('the Homeward Beach sends back what you play, after its Unveil, but not what arrives', () => {
    const g = lab(3, 'homeward-beach'), h = g.give(0, 'goose')!, c = play(g, 0, 'milkmaid');
    expect([c.room, g.player(0).hand.includes(c), g.raw(h)]).toEqual([-1, true, 4]);
    const stuck = play(g, 0, 'chained-goldfinch'); expect(stuck.room).toBe(0);
    expect(g.arrive(0, 'goose', 0)!.room).toBe(0);
  });
});

describe('the Starry Village', () => {
  const candles = (g: Game) => both.map((s) => g.player(s).candles);
  it('looks who’s winning at the start of the hour, after a new room has opened', () => {
    const g = Game.create({ seed: 3, decks: [blank, blank], rooms: ['quiet-town', 'starry-village', 'field-of-crows'] }); put(g, 0, 'medusa', 1);
    rest(g); expect([g.s.hour, ...candles(g)]).toEqual([2, 3, 2]); expect(g.player(0).purse).toBe(3);
    put(g, 1, 'red-dragon', 1); expect(candles(g)).toEqual([3, 2]); rest(g); expect(candles(g)).toEqual([3, 4]);
    put(g, 0, 'red-dragon', 1).mod = -CARDS.medusa.power; expect(g.winning(1)).toBeNull(); rest(g); expect(candles(g)).toEqual([4, 4]);
  });
  it('pays before Hour’s start abilities, so they count that candle, and shows where it comes from', () => {
    const g = lab(3, 'starry-village'), bird = put(g, 0, 'firebird'); g.recording = true; rest(g);
    expect(bird.mod).toBe(1); const e = g.events.find((x) => x.t === 'candles')!; expect(e).toMatchObject({ side: 0, n: 1, when: 'now', srcRoom: 0 }); expect(e.src).toBeUndefined();
    const h = lab(3, 'starry-village'), w = put(h, 1, 'wisp'); rest(h); expect(w.room).toBe(-1); expect(candles(h)).toEqual([4, 5]);
  });
});

describe('the rooms of 29 December', () => {
  it('The Golden Castle has two cards for whoever is ahead there when hour 4 is over', () => {
    const run = (mine: number, theirs: number) => { const g = lab(4, 'golden-castle'); for (const [s, n] of [[0, mine], [1, theirs]] as [Side, number][]) { put(g, s, 'milkmaid').base = n; g.player(s).deck = ['milkmaid', 'milkmaid', 'milkmaid', 'milkmaid'].map((id) => g.make(s, id)); } rest(g); return both.map((s) => g.player(s).hand.length); };
    // Everybody draws a card as the next hour starts.
    expect(run(5, 2)).toEqual([3, 1]); expect(run(1, 2)).toEqual([1, 3]); expect(run(2, 2), 'a tie pays nobody').toEqual([1, 1]);
  });
  it('The Field of Crows makes each of your cards there stronger, not the side as a whole', () => {
    const g = lab(3, 'field-of-crows', 'quiet-town'), a = put(g, 0, 'milkmaid'), b = put(g, 0, 'milkmaid'), away = put(g, 0, 'milkmaid', 1), foe = put(g, 1, 'milkmaid'), was = g.power(a);
    g.discard(g.give(0, 'milkmaid')!); expect([a, b, away, foe].map((c) => g.power(c) - was)).toEqual([1, 1, 0, 0]);
    g.destroy(put(g, 0, 'milkmaid', 1)); expect([a, b, foe].map((c) => g.power(c) - was)).toEqual([2, 2, 0]); expect(g.total(0, 0)).toBe(2 * (was + 2));
  });
  it('The Orchard in Blossom looks for the weakest on both sides at once', () => {
    const g = lab(3, 'almond-orchard'), cs = [[0, 1], [0, 4], [1, 2], [1, 1]].map(([s, n]) => { const c = put(g, s as Side, 'milkmaid'); c.base = n; return c; });
    rest(g); expect(cs.map((c) => c.mod)).toEqual([1, 0, 0, 1]); cs[1].mod = -3; rest(g); expect(cs.map((c) => c.mod)).toEqual([1, -2, 0, 1]);
  });
  it('The Hunting Wood gathers for every card that’s played there', () => {
    const g = lab(3, 'hunting-wood', 'quiet-town'), hunt = (s: Side) => [...g.player(s).hand, ...g.player(s).deck].filter((c) => c.def === 'wild-hunt').map((c) => c.mod);
    play(g, 0, 'goose'); play(g, 1, 'goose'); play(g, 0, 'goose'); play(g, 0, 'goose', 1); expect([hunt(0), hunt(1)]).toEqual([[2], [1]]);
  });
  it('Whitby by Moonlight lets one card on each side drink, from any room, and waits until there’s somebody', () => {
    const g = lab(2, 'whitby', 'quiet-town'), dry = play(g, 0, 'milkmaid'); expect(dry.mod).toBe(0);
    const foe = put(g, 1, 'medusa', 1), c = play(g, 0, 'milkmaid'); expect([c.mod, foe.mod]).toEqual([2, -2]); expect(play(g, 0, 'milkmaid').mod).toBe(0); expect(g.finished(0)).toBe(false);
    expect(play(g, 1, 'milkmaid').mod).toBe(2); expect(g.finished(0)).toBe(true);
  });
  it('The Enchanted Castle turns the first card of each side into one that costs 6', () => {
    for (let seed = 1; seed < 8; seed++) {
      const g = lab(2, 'enchanted-castle'); g.s.rng = seed;
      expect(g.clashes(g.make(0, 'milkmaid'), 0).map((c) => c.what)).toContain('change');
      const c = play(g, 0, 'milkmaid'), next = play(g, 0, 'milkmaid'); expect(CARDS[c.def].cost, c.def).toBe(6); expect(next.def).toBe('milkmaid'); expect(g.finished(0)).toBe(false);
      if (g.s.rooms[0].def !== 'enchanted-castle') continue; // Leviathan has just turned it into another room
      const foe = play(g, 1, 'milkmaid'); expect(CARDS[foe.def].cost).toBe(6); expect(g.finished(0)).toBe(true); expect(g.clashes(g.make(0, 'milkmaid'), 0)).toEqual([]);
    }
  });
  it('The Listening Stairs show you a card from their hand, and leave it there', () => {
    for (let seed = 1; seed < 8; seed++) {
      const g = opened('listening-stairs', seed), quiet = opened('quiet-town', seed);
      for (const s of both) { const [c, ...more] = g.at(0, s); expect(more, `seed ${seed}`).toEqual([]); expect(quiet.player(s === 0 ? 1 : 0).hand.map((x) => x.def)).toContain(c.def); }
      expect(problems(g.s)).toEqual([]);
    }
  });
  it('The Land of Plenty makes everything cheaper, down to 1', () => {
    const g = lab(3, 'land-of-plenty', 'quiet-town'), [cheap, dear] = ['milkmaid', 'red-dragon'].map((id) => g.give(0, id)!), free = g.give(0, 'medusa')!; free.costMod = -CARDS.medusa.cost;
    expect([cheap, dear, free].map((c) => g.costOf(c))).toEqual([1, CARDS['red-dragon'].cost - 1, 0]); g.s.rooms[0].open = false; expect(g.costOf(dear)).toBe(CARDS['red-dragon'].cost);
  });
  it('The Rising Sun counts in the other rooms, and two suns don’t feed each other', () => {
    const g = lab(3, 'rising-sun', 'quiet-town', 'lily-pond'), a = put(g, 0, 'medusa'), b = put(g, 1, 'milkmaid', 1), was = g.power(b);
    expect([0, 1, 2].map((r) => g.total(r, 0))).toEqual([g.power(a), g.power(a), g.power(a)]); expect([0, 1, 2].map((r) => g.total(r, 1))).toEqual([0, was, 0]);
    expect(g.bonuses(1, 0)).toContainEqual({ from: 'room0', n: g.power(a) }); a.mod = -20; expect(g.total(1, 0)).toBe(g.power(a));
  });
  it('The Drawbridge is up in hour 6, and says so an hour before', () => {
    const g = lab(4, 'drawbridge', 'quiet-town'), c = g.give(0, 'milkmaid')!; g.recording = true;
    rest(g); expect(g.closing(0)).toBe(true); expect(g.takeEvents().filter((e) => e.t === 'due')).toMatchObject([{ room: 0, snap: { hour: 5 } }]); g.player(0).candles = 20; expect(g.whyNotPlay(0, c, 0)).toBeNull();
    rest(g); expect([g.s.hour, g.closing(0)]).toEqual([6, false]); expect(g.whyNotPlay(0, c, 0)).toContain('hour 6'); expect(g.whyNotPlay(0, c, 1)).toBeNull();
    for (let seed = 1; seed < 40; seed++) { const h = lab(6, 'quiet-town'); h.s.rng = seed; h.redecorate(0); expect(ROOMS[h.s.rooms[0].def].shut).toBeUndefined(); }
  });
  it('The Arena leaves only the winners', () => {
    const g = lab(3, 'arena'), cs = [[0, 5], [0, 2], [1, 3], [1, 2]].map(([s, n]) => { const c = put(g, s as Side, 'milkmaid'); c.base = n; return c; });
    rest(g); expect(cs.map((c) => c.room >= 0), 'the tie spares both').toEqual([true, true, false, true]); expect(cs.map((c) => c.fights ?? 0)).toEqual([1, 1, 1, 1]);
    rest(g); expect(cs.map((c) => c.room >= 0)).toEqual([true, true, false, false]); rest(g); expect(g.at(0, 0)).toHaveLength(2);
  });
});

describe('the four from Japan', () => {
  const P = (id: string) => CARDS[id].power;
  it('The Snowbound Village freezes every card on both sides, from the moment it’s revealed', () => {
    const g = lab(3, 'snowbound-village', 'quiet-town'), a = play(g, 0, 'magpie'), b = put(g, 1, 'magpie'), away = put(g, 0, 'magpie', 1), was = g.power(a);
    for (const c of [a, b, away]) { g.buff(c, 3); g.buff(c, -1); }
    expect([g.power(a), g.power(b), g.power(away)]).toEqual([was, P('magpie'), P('magpie') + 2]); expect([g.move(a, 1), g.move(b, 1), a.room, b.room]).toEqual([false, false, 0, 0]);
    // One that moves in freezes with the Power it has by then.
    expect(g.move(away, 0)).toBe(true); g.buff(away, 5); expect(g.power(away)).toBe(P('magpie') + 2); g.destroy(b); expect(b.room).toBe(-1);
  });
  it('says so for each card when it opens, and lets go when the room is gone', () => {
    const g = lab(1, 'quiet-town'); g.s.rooms[1].def = 'snowbound-village'; const a = put(g, 0, 'magpie', 1), b = put(g, 1, 'magpie', 1); g.buff(a, 2); g.recording = true;
    rest(g); expect(g.s.rooms[1].open).toBe(true); expect(g.takeEvents().filter((e) => e.t === 'frost').map((e) => [e.uid, e.srcRoom, e.src])).toEqual([[a.uid, 1, undefined], [b.uid, 1, undefined]]);
    g.buff(a, 3); expect(g.power(a)).toBe(P('magpie') + 2); g.redecorate(1); g.s.rooms[1].def = 'quiet-town'; g.frost(); expect(a.ice).toBeUndefined(); expect(g.move(a, 2) || a.room === 1).toBe(true); g.buff(a, 3); expect(g.raw(a)).toBe(P('magpie') + 5);
  });
  it('The Power a frozen card is kept at comes from the room', () => {
    const g = lab(3, 'snowbound-village'), a = put(g, 0, 'magpie'); put(g, 0, 'magpie'); expect(g.parts(a)).toEqual([]);
    a.mod = 4; expect(g.parts(a)).toEqual([{ n: -4, from: 'room' }]); expect(g.power(a)).toBe(P('magpie'));
  });
  it('The Swaying Bridge only bears cards that cost 3 or less right now', () => {
    const g = lab(3, 'swaying-bridge', 'quiet-town'), [cheap, dear] = ['milkmaid', 'red-dragon'].map((id) => g.give(0, id)!);
    expect(g.whyNotPlay(0, cheap, 0)).toBeNull(); expect(g.whyNotPlay(0, dear, 0)).toContain('cost 4 or more'); expect(g.whyNotPlay(0, dear, 1)).toBeNull();
    dear.costMod = 3 - CARDS['red-dragon'].cost; expect(g.whyNotPlay(0, dear, 0)).toBeNull(); cheap.costMod = 4 - CARDS.milkmaid.cost; expect(g.whyNotPlay(0, cheap, 0)).toContain('cost 4 or more');
    // It’s only about playing them: they can still walk in.
    const m = put(g, 1, 'red-dragon', 1); expect(g.move(m, 0)).toBe(true); g.s.rooms[0].open = false; expect(g.whyNotPlay(0, cheap, 0)).toBeNull();
  });
  it('The Windy Road blows about one card in four to another room', () => {
    let gone = 0; const to = new Set<number>(), N = 400;
    for (let seed = 1; seed <= N; seed++) { const g = lab(3, 'windy-road', 'quiet-town'); g.s.rng = seed * 7919; const c = play(g, (seed % 2) as Side, 'magpie'); if (c.room) { gone++; to.add(c.room); expect(c.moves).toBe(1); } }
    expect(gone / N).toBeGreaterThan(0.18); expect(gone / N).toBeLessThan(0.32); expect([...to].sort()).toEqual([1, 2]);
  });
  it('but never one that’s only moved there, or that has nowhere to go', () => {
    for (let seed = 1; seed < 40; seed++) {
      const g = lab(3, 'windy-road', 'quiet-town'), m = put(g, 0, 'magpie', 1); g.s.rng = seed * 7919; g.move(m, 0); expect(m.room).toBe(0);
      for (const r of [1, 2]) while (g.hasSpace(r, 1)) put(g, 1, 'magpie', r); expect(play(g, 1, 'milkmaid').room).toBe(0);
    }
  });
  it('The Firefly River gives a candle every hour to whoever has no cards there', () => {
    const g = lab(2, 'firefly-river', 'quiet-town'); rest(g); expect(both.map((s) => g.player(s).candles)).toEqual([4, 4]);
    put(g, 0, 'magpie'); rest(g); expect(both.map((s) => g.player(s).candles)).toEqual([4, 5]);
    // A card that’s still face down is a card.
    const c = put(g, 1, 'magpie'); c.revealed = false; c.veiled = true; rest(g); expect(both.map((s) => g.player(s).candles)).toEqual([5, 5]);
  });
});

describe('the seaside, and a town that leans', () => {
  const move = (g: Game, c: Card, room: number) => expect(g.move(c, room)).toBe(true);
  it('The Crooked Town distorts a card after its own ability has happened', () => {
    const g = lab(3, 'crooked-town'), c = play(g, 0, 'golden-helmet'), e = play(g, 1, 'golden-helmet', 1);
    expect([c.distorts, e.distorts]).toEqual([1, 0]);
    const d = CARDS['golden-helmet'], fresh = lab(3, 'crooked-town'), x = play(fresh, 1, 'milkmaid');
    expect(d.cost + d.power).toBe(c.base + c.cost); expect(x.distorts).toBe(1);
    expect(play(fresh, 0, 'giant-crossbow').distorts, 'a Sketch has nothing to swap').toBe(0);
  });
  it('The Bathing Hut takes every card 1 Power closer to what’s printed on it, on both sides', () => {
    const g = lab(3, 'bathing-hut'), up = put(g, 0, 'golden-helmet'), down = put(g, 1, 'golden-helmet'), same = put(g, 0, 'magpie'), away = put(g, 0, 'magpie', 1), P = CARDS['golden-helmet'].power;
    g.buff(up, 3); g.buff(down, -2); g.buff(away, 2);
    rest(g); expect([g.raw(up), g.raw(down), g.raw(same), g.raw(away)]).toEqual([P + 2, P - 1, CARDS.magpie.power, CARDS.magpie.power + 2]);
    rest(g); expect([g.raw(up), g.raw(down)]).toEqual([P + 1, P]);
  });
  it('Sheringham Beach takes 3 Power from a card that moves there, but not from one that’s played or moves on', () => {
    const g = lab(3, 'sheringham-beach', 'quiet-town'), a = put(g, 0, 'golden-helmet', 1), b = put(g, 1, 'golden-helmet', 1), P = CARDS['golden-helmet'].power;
    move(g, a, 0); move(g, b, 0); expect([g.raw(a), g.raw(b)]).toEqual([P - 3, P - 3]);
    move(g, a, 1); expect(g.raw(a)).toBe(P - 3);
    expect(g.raw(play(g, 0, 'magpie'))).toBe(CARDS.magpie.power);
  });
  it('Sheringham Gap gives each player a candle for their first card that moves there each hour', () => {
    const g = lab(3, 'sheringham-gap', 'quiet-town'), [a, b] = ['golden-helmet', 'magpie'].map((id) => put(g, 0, id, 1)), e = put(g, 1, 'magpie', 1);
    move(g, a, 0); move(g, b, 0); move(g, e, 0); rest(g);
    // Hour 4 gives 4 candles, and 1 more for the first card that moved.
    expect(both.map((s) => g.player(s).candles)).toEqual([5, 5]);
    move(g, a, 1); move(g, a, 0); rest(g); expect(both.map((s) => g.player(s).candles)).toEqual([6, 5]);
  });
  it('Ramsgate Sands gives every card +1 Power for each other card on its side there', () => {
    const g = lab(3, 'ramsgate-sands'), a = put(g, 0, 'golden-helmet');
    expect(g.power(a)).toBe(g.raw(a));
    const b = put(g, 0, 'magpie'), e = put(g, 1, 'magpie'), away = put(g, 1, 'magpie', 1);
    expect([a, b, e].map((c) => g.power(c) - g.raw(c))).toEqual([1, 1, 0]); expect(g.power(away)).toBe(g.raw(away));
    // A card that’s still face down counts as well.
    const down = put(g, 0, 'magpie'); down.revealed = false; expect(g.power(a) - g.raw(a)).toBe(2);
    g.destroy(b); expect(g.power(a) - g.raw(a)).toBe(1);
  });
});

describe('the two who came along', () => {
  it('The Pier Gardener makes your odd cards even at the end of the hour', () => {
    const g = lab(3), c = put(g, 0, 'pier-gardener'), odd = put(g, 0, 'magpie'), even = put(g, 0, 'golden-helmet'), foe = put(g, 1, 'magpie'), away = put(g, 0, 'magpie', 1);
    g.setPower(odd, 5); g.setPower(even, 4); g.setPower(foe, 5); g.setPower(away, 5);
    expect(g.raw(c) % 2).toBe(1); const was = g.raw(c);
    rest(g); expect([c, odd, even, foe, away].map((x) => g.raw(x))).toEqual([was + 1, 6, 4, 5, 5]);
    g.setPower(odd, -3); rest(g); expect([g.raw(c), g.raw(odd)]).toEqual([was + 1, -2]);
  });
  it('The Regatta Dog has +4 Power for each room with more cards than its own', () => {
    const g = lab(3), dog = put(g, 0, 'regatta-dog');
    expect(g.power(dog)).toBe(0);
    put(g, 0, 'magpie', 1); expect(g.power(dog), 'as many isn’t more').toBe(0);
    put(g, 1, 'magpie', 1); expect(g.power(dog)).toBe(4);
    put(g, 1, 'magpie', 2); put(g, 1, 'fifer', 2); expect(g.power(dog)).toBe(8);
    put(g, 1, 'magpie', 0); expect(g.power(dog)).toBe(0);
  });
});
