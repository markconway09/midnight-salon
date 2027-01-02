import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/engine/cards';
import { Game } from '../src/engine/game';
import { problems } from '../src/engine/trace';
import { type Card, type Intent, type Side } from '../src/engine/types';

// The round of 31 December 2026: seven gods, and thirteen cards with new rules.
const blank = 'old-shoes stone-hercules drowning-dog hanging-quince liberty minotaur morning-star young-bacchus drinking-horn great-bouquet sunflowers goose-girl'.split(' '), QUIET = ['quiet-town', 'field-of-crows', 'lily-pond'];
function lab(room = 'quiet-town', hour = 3, mine = blank): Game {
  const g = Game.create({ seed: 11, decks: [mine, blank], rooms: [room, ...QUIET.filter((r) => r !== room)].slice(0, 3) });
  g.s.rooms.forEach((r) => { r.open = true; }); g.s.hour = hour;
  for (const p of g.s.players) { p.hand = []; p.deck = []; p.candles = 40; p.purse = 3; }
  return g;
}
const put = (g: Game, side: Side, id: string, room = 0, power?: number): Card => { const c = g.summon(side, id, room)!; if (power !== undefined) g.setPower(c, power); return c; };
const hold = (g: Game, side: Side, id: string): Card => g.give(side, id)!;
function hour(g: Game, mine: Intent[] = [], theirs: Intent[] = []): void { for (const p of g.s.players) p.candles = 40; g.resolve([mine, theirs]); expect(problems(g.s)).toEqual([]); }
function play(g: Game, side: Side, id: string | Card, room = 0): Card {
  const c = typeof id === 'string' ? hold(g, side, id) : id, i: Intent[] = [{ type: 'play', uid: c.uid, room }];
  hour(g, side ? [] : i, side ? i : []); return c;
}
const P = (id: string) => CARDS[id].power;

describe('the gods', () => {
  it('Artemis copies the cheapest card in their hand, with 3 more Power', () => {
    const g = lab(); hold(g, 1, 'great-bouquet'); hold(g, 1, 'old-shoes'); play(g, 0, 'artemis');
    const [c] = g.player(0).hand; expect([c.def, g.raw(c)]).toEqual(['old-shoes', P('old-shoes') + 3]); expect(g.player(1).hand.some((x) => x.def === 'old-shoes')).toBe(true);
  });
  it('Demeter feeds the room a card is exhumed in', () => {
    const g = lab(), d = put(g, 0, 'demeter', 1), a = put(g, 0, 'pig', 2), far = put(g, 0, 'pig', 0), x = put(g, 0, 'pig', 0); g.destroy(x); g.exhume(x, 2);
    expect([a, far, x, d].map((c) => g.raw(c))).toEqual([P('pig') + 2, P('pig'), P('pig'), P('demeter')]);
    const y = put(g, 0, 'pig', 0); g.destroy(y); g.exhume(y, 1); expect(g.raw(d)).toBe(P('demeter') + 2);
  });
  it('Hecate plays the next Sketch in all three rooms, once', () => {
    const g = lab(), cs = [0, 1, 2].map((r) => put(g, 0, 'pig', r)); play(g, 0, 'hecate', 0); g.player(0).hand = [];
    play(g, 0, 'lone-shell', 1); expect(cs.map((c) => g.raw(c))).toEqual([P('pig'), P('pig') + 5, P('pig') + 5]);
    play(g, 0, 'lone-shell', 1); expect(cs.map((c) => g.raw(c))).toEqual([P('pig'), P('pig') + 10, P('pig') + 5]); expect(g.player(0).banished.length).toBe(2);
  });
  it('Hecate’s Sketch goes on in the other rooms when it has just destroyed the Draughtsman', () => {
    const g = lab(); put(g, 0, 'draughtsman', 0, 20); play(g, 0, 'hecate', 1); const xs = [0, 1, 2].map((r) => put(g, 1, 'pig', r, 30)); play(g, 0, 'last-sword', 0);
    expect(g.table(0).some((c) => c.def === 'draughtsman')).toBe(false); expect(g.raw(xs[0])).toBeLessThan(30); expect(g.raw(xs[1])).toBeLessThan(30);
  });
  it('Selene has the Power of your strongest card elsewhere', () => {
    const g = lab(), s = put(g, 0, 'selene', 0); put(g, 0, 'pig', 0, 30); expect(g.power(s)).toBe(0); const a = put(g, 0, 'pig', 1, 9); expect(g.power(s)).toBe(9); g.buff(a, 2); expect(g.power(s)).toBe(11);
  });
  it('Night lets the hour strike twice in her room', () => {
    const g = lab(), a = put(g, 0, 'idle-philosopher', 0), b = put(g, 0, 'idle-philosopher', 1); put(g, 0, 'night', 0); hour(g); expect([g.raw(a), g.raw(b)]).toEqual([P('idle-philosopher') + 4, P('idle-philosopher') + 2]);
  });
  it('Loki fades to nothing and comes back once with double', () => {
    const g = lab('quiet-town', 1), c = put(g, 0, 'loki'); hour(g); expect(g.raw(c)).toBe(4); hour(g); expect(g.raw(c)).toBe(2); hour(g); expect(g.raw(c)).toBe(12); hour(g); expect(g.raw(c)).toBe(12);
    const k = lab(), d = put(k, 0, 'loki'); k.buff(d, -8, put(k, 1, 'pig')); expect(k.raw(d)).toBe(P('loki') - 8 + 16);
  });
  it('the World Serpent counts everywhere', () => {
    const g = lab(), c = put(g, 0, 'world-serpent', 0); expect([0, 1, 2].map((r) => g.total(r, 0))).toEqual([4, 4, 4]); g.buff(c, 3); expect([0, 1, 2].map((r) => g.total(r, 0))).toEqual([7, 7, 7]);
  });
});

describe('the cards with new rules', () => {
  it('Tomomori goes over once, with his Power turned round', () => {
    const g = lab(); put(g, 1, 'pig', 0, 9); const c = play(g, 0, 'tomomori'); expect([c.owner, g.raw(c)]).toEqual([1, -P('tomomori')]);
    const h = lab(); put(h, 1, 'pig', 0, 1); const d = play(h, 0, 'tomomori'); expect([d.owner, h.raw(d)]).toEqual([0, P('tomomori')]);
    const f = lab(); put(f, 1, 'pig', 0, 9); for (let i = 0; i < 3; i++) put(f, 1, 'pig', 0, 9); const e = play(f, 0, 'tomomori'); expect([e.owner, f.raw(e)]).toEqual([0, P('tomomori')]);
  });
  it('the Flying Carpet lands by itself', () => {
    const g = lab(), c = hold(g, 0, 'flying-carpet'); hour(g); expect(c.room).toBeGreaterThanOrEqual(0); expect(g.player(0).hand).not.toContain(c); expect(c.revealed).toBe(true);
  });
  it('nothing keeps the Strategist’s cards out of a room', () => {
    for (const [room, id] of [['swaying-bridge', 'great-bouquet'], ['venice', 'pig'], ['quiet-town', 'umibozu'], ['quiet-town', 'fafner']] as const) {
      const g = lab(room), c = hold(g, 0, id);
      expect(g.whyNotPlay(0, c, 0), `${id} in ${room}`).toBeTruthy(); put(g, 0, 'grey-eyed-strategist', 1); expect(g.whyNotPlay(0, c, 0), `${id} in ${room}`).toBeFalsy();
    }
    const g = lab(); put(g, 0, 'grey-eyed-strategist', 1); put(g, 0, 'lightning-catcher', 1); const [a, b] = [hold(g, 0, 'pig'), hold(g, 0, 'pig')]; hour(g, [{ type: 'play', uid: a.uid, room: 0 }, { type: 'play', uid: b.uid, room: 0 }]); expect([a.room, b.room]).toEqual([0, 0]);
    // Candles and space still count.
    const f = lab(); put(f, 0, 'grey-eyed-strategist', 1); const big = hold(f, 0, 'great-bouquet'); f.player(0).candles = 1; expect(f.whyNotPlay(0, big, 0)).toBeTruthy();
    f.player(0).candles = 40; for (let i = 0; i < 4; i++) put(f, 0, 'pig', 0); expect(f.whyNotPlay(0, big, 0)).toBeTruthy();
  });
  it('the Knight-Errant goes wherever he likes', () => {
    const g = lab('venice', 3), c = hold(g, 0, 'knight-errant'); expect(g.whyNotPlay(0, c, 0)).toBeFalsy(); expect(g.whyNotPlay(0, hold(g, 0, 'postman'), 0)).toBeTruthy();
    const h = lab('prison-of-stairs'), k = put(h, 0, 'knight-errant'); expect(h.whyNotMove(k, 1)).toBeFalsy(); hour(h, [{ type: 'move', uid: k.uid, room: 1 }]); expect(k.room).toBe(1); expect(h.whyNotMove(k, 2)).toBeTruthy();
  });
  it('Venice only lets in cards that cost the hour', () => {
    const g = lab('venice', 3); expect(g.whyNotPlay(0, hold(g, 0, 'hanging-quince'), 0)).toBeFalsy(); expect(g.whyNotPlay(0, hold(g, 0, 'old-shoes'), 0)).toBeTruthy(); expect(g.whyNotPlay(0, hold(g, 0, 'old-shoes'), 1)).toBeFalsy();
  });
  it('Point of View gives one card the text of another', () => {
    const g = lab(), d = put(g, 0, 'hooded-friar'), a = put(g, 0, 'milkmaid', 0, 9); hold(g, 0, 'pig'); play(g, 0, 'point-of-view'); expect(g.def(a).display).toBe(CARDS['hooded-friar'].display); expect([g.raw(a), a.def, g.raw(d)]).toEqual([9, 'milkmaid', P('hooded-friar')]);
    const h = lab(), x = put(h, 0, 'pig'); play(h, 0, 'point-of-view'); expect(h.def(x).display).toBeUndefined();
  });
  it('Penelope brings a card for 2, and the Dance of the Dead takes the one at the right', () => {
    const g = lab(); play(g, 0, 'penelope'); expect(g.player(0).hand.map((c) => CARDS[c.def].cost)).toEqual([2]);
    const h = lab(), c = hold(h, 0, 'danse-macabre'); hold(h, 0, 'pig'); const last = hold(h, 0, 'old-shoes'); play(h, 0, c); expect(h.player(0).discard).toEqual([last]);
  });
  it('the Keepers of the Apples feed every smaller card in hand', () => {
    const g = lab(), a = hold(g, 0, 'old-shoes'), b = hold(g, 0, 'great-bouquet'); put(g, 0, 'hesperides'); hour(g); expect([g.raw(a), g.raw(b)]).toEqual([P('old-shoes') + 1, P('great-bouquet')]);
  });
  it('the Ferryman fetches your strongest cards', () => {
    const g = lab(), a = put(g, 0, 'pig', 1, 9), b = put(g, 0, 'pig', 2, 9), c = put(g, 0, 'pig', 2, 4), f = play(g, 0, 'ferryman', 0); expect([a.room, b.room, c.room, f.room]).toEqual([0, 0, 2, 0]);
    const h = lab(); for (let i = 0; i < 2; i++) put(h, 0, 'pig', 0); const xs = [1, 1, 2].map((r) => put(h, 0, 'pig', r, 9)); play(h, 0, 'ferryman', 0); expect(xs.filter((x) => x.room === 0).length).toBe(1);
  });
  it('the Map-Maker lets only you see the dark rooms', () => {
    const g = Game.create({ seed: 3, decks: [['map-maker', ...blank.slice(1)], blank] }), dark = g.s.rooms.findIndex((r) => !r.open); expect(g.viewFor(0).rooms[dark].def).toBe(g.s.rooms[dark].def); expect(g.viewFor(1).rooms[dark].def).not.toBe(g.s.rooms[dark].def);
  });
  it('raised stakes only count when somebody has raised', () => {
    const g = lab(), a = put(g, 0, 'insolent-letter'), b = put(g, 0, 'cardsharp', 1), m = put(g, 0, 'medal-man', 2); put(g, 0, 'ace-up-sleeve', 2); const now = () => [a, b, m].map((c) => g.power(c));
    expect(now()).toEqual([5, 2, 2]); g.s.players[1].raised = true; expect(now()).toEqual([5, 6, 4]); g.s.players[0].raised = true; expect(now()).toEqual([10, 6, 6]);
  });
  it('the Ace up the Sleeve wins ties', () => {
    const g = lab(); put(g, 0, 'ace-up-sleeve', 1); const a = put(g, 0, 'antaeus', 0, 5), b = put(g, 1, 'pig', 0, 5); expect(g.duel(a, b)).toBeGreaterThan(0); expect(g.trump()?.owner).toBe(0);
  });
});
