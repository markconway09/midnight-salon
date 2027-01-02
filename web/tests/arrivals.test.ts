import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { problems } from '../src/engine/trace';
import type { Card, Intent, Side } from '../src/engine/types';
import { playOut } from './play';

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
const stock = (g: Game, side: Side, ...ids: string[]): Card[] => { const cs = ids.map((id) => g.make(side, id, false)); g.player(side).deck.push(...cs); return cs; };
function play(g: Game, side: Side, what: string | Card, room = 0): Card {
  const c = typeof what === 'string' ? g.give(side, what)! : what, plan: Intent[] = [{ type: 'play', uid: c.uid, room }];
  g.player(side).candles = 40;
  g.resolve(side === 0 ? [plan, []] : [[], plan]);
  expect(problems(g.s)).toEqual([]);
  return c;
}
const P = (id: string) => CARDS[id].power;

describe('An ability that has started always finishes', () => {
  it('the Anatomist goes on from the lost pile when a card he sets off destroys him', () => {
    const g = lab(), wraith = put(g, 0, 'flea-wraith'), urchin = put(g, 0, 'street-urchin'), rhino = put(g, 0, 'hanging-quince');
    g.buff(urchin, 20); g.buff(rhino, 20); // so the Anatomist is the weakest and the Wraith picks him
    g.recording = true;
    const a = play(g, 0, 'anatomist');
    const says = g.events.filter((e) => ['unveil', 'destroy'].includes(e.t)).map((e) => `${e.t} ${new Game(e.snap).find(e.uid!)!.def}`);
    expect(says).toEqual(['unveil anatomist', 'unveil flea-wraith', 'destroy anatomist', 'unveil street-urchin', 'destroy flea-wraith', 'destroy street-urchin']);
    // The Quince had no Unveil to repeat, so it stays.
    expect([a, wraith, urchin, rhino].map((c) => c.room)).toEqual([-1, -1, -1, 0]);
    // Everything he does after that still comes from him.
    expect(g.events.filter((e) => e.t === 'destroy').slice(1).every((e) => e.src === a.uid)).toBe(true);
  });
  it('an Unveil that happens twice happens twice, even if the card is gone after the first', () => {
    const g = lab('opera-stage'), scream = put(g, 0, 'milkmaid'), kept = put(g, 0, 'red-dragon'); g.buff(scream, 30);
    g.recording = true;
    const m = play(g, 0, 'anatomist'); // the first time through, the Red Dragon destroys him
    expect(m.room).toBe(-1); expect(kept.room).toBe(-1);
    expect(g.events.filter((e) => e.t === 'unveil' && e.uid === m.uid).length).toBe(2);
  });
  it('one that hasn’t started doesn’t', () => {
    const g = lab(), a = put(g, 0, 'red-dragon'), b = put(g, 0, 'milkmaid'), h = g.give(0, 'fifer')!;
    play(g, 0, 'anatomist'); // the Dragon burns the Milkmaid before her turn comes
    expect([a.room, b.room, g.raw(h)]).toEqual([-1, -1, P('fifer')]);
  });
});

describe('Late arrivals', () => {
  it('Stonebreaker, Sisyphus and Samson leave Rubble in the deck and the rooms, and the Ruin Gazer counts it', () => {
    const g = lab(), z = put(g, 0, 'ruin-gazer', 2);
    play(g, 0, 'stonebreaker'); play(g, 0, 'sisyphus');
    const drawn = g.player(1).hand.length;
    expect(g.player(1).deck.length + drawn).toBe(3);
    expect([...g.player(1).deck, ...g.player(1).hand].every((c) => c.def === 'rubble' && c.created && c.owner === 1)).toBe(true);
    expect(g.power(z)).toBe(P('ruin-gazer') + 2 * g.player(1).deck.length);
    play(g, 0, 'samson', 1);
    expect(g.s.rooms.map((r) => r.cards.map((cs) => cs.filter((c) => c.def === 'rubble').length))).toEqual([[1, 1], [0, 0], [1, 1]]);
  });
  it('Koschei doubles every time', () => {
    const g = lab(), k = put(g, 0, 'koschei');
    for (const n of [2, 4, 8].map((x) => x * P('koschei'))) { g.destroy(k); expect([k.room, g.raw(k), g.player(0).hand.includes(k)]).toEqual([-1, n, true]); g.summon(0, k, 0); }
  });
  it('Polyphemus eats the room, except what can’t be destroyed', () => {
    const g = lab(); put(g, 0, 'milkmaid'); put(g, 0, 'fifer'); const whale = put(g, 0, 'leviathan');
    expect(g.raw(play(g, 0, 'polyphemus'))).toBe(P('polyphemus') + 4); expect(whale.room).toBe(0);
  });
  it('the Picture Dealer fills their hand', () => {
    const g = lab(); play(g, 0, 'picture-dealer');
    expect(g.player(1).hand.map((c) => c.def)).toEqual(['unsold-canvas', 'unsold-canvas']);
  });
  it('Morgan le Fay changes the room for one that isn’t in the match, and opens a dark one', () => {
    for (const r of [0, 2]) {
      const g = lab('hall-of-embers'), was = g.s.rooms.map((x) => x.def); g.recording = true;
      play(g, 0, 'morgan-le-fay', r);
      expect(was).not.toContain(g.s.rooms[r].def); expect(g.s.rooms[r].open).toBe(true);
      expect(g.events.filter((e) => e.t === 'open' && e.room === r).length).toBe(1);
    }
    const h = Game.create({ seed: 3, decks: [blank, blank] }); h.recording = true; h.redecorate(2); // its own hour doesn’t open it again
    while (h.s.hour < 4) h.resolve([[], []]);
    expect(h.events.filter((e) => e.t === 'open' && e.room === 2).length).toBe(1);
  });
  it('the Unknown Woman and the Standard-Bearer bring something big', () => {
    const g = lab(); play(g, 0, 'unknown-woman');
    const [x] = g.player(0).hand; expect([x.cost, g.costOf(x), g.raw(x) - P(x.def)]).toEqual([6, 4, 0]);
    const h = lab(), s = play(h, 0, 'standard-bearer'), [y] = h.player(0).hand;
    expect(y.cost).toBeGreaterThanOrEqual(4); expect(y.cost).toBeLessThanOrEqual(6); expect(s.progress).toBe(1);
    h.s.players[0].deck = []; h.resolve([[], []]);
    expect([s.done, h.player(0).hand[0], y.costMod]).toEqual([true, y, -4]);
  });
  it('the Merchant and Hope make hands cheaper, never below 1', () => {
    const g = lab(), own = g.make(0, 'milkmaid', false), big = g.make(0, 'medusa', false), made = g.make(0, 'medusa');
    g.player(0).hand.push(own, big, made);
    put(g, 0, 'merchant', 1); expect([own, big, made].map((c) => g.costOf(c))).toEqual([1, 4, 3]);
    const hope = put(g, 0, 'hope'); expect([own, big, made].map((c) => g.costOf(c))).toEqual([1, 3, 2]);
    put(g, 0, 'grand-gallery'); expect([own, big, made].map((c) => g.costOf(c))).toEqual([1, 2, 1]);
    // The Cost a card shows before it has been seen getting cheaper.
    expect([own, big, made].map((c) => g.costOf(c, undefined, false))).toEqual([1, 4, 4]);
    hope.snuffed = true; expect(g.costOf(big)).toBe(4);
  });
  it('the Three Fates reach your other 3-Cost cards everywhere', () => {
    const g = lab(), a = put(g, 0, 'castaway'), b = put(g, 0, 'castaway', 2), c = put(g, 0, 'medusa'), e = put(g, 1, 'castaway');
    const f = play(g, 0, 'three-fates');
    expect([a, b, c, e, f].map((x) => g.raw(x) - P(x.def))).toEqual([2, 2, 0, 0, 0]);
  });
  it('the Lightning Catcher lights two more candles and allows one card', () => {
    const g = lab(), a = play(g, 0, 'lightning-catcher');
    expect(g.player(0).candles).toBe(4 + 2);
    const x = g.give(0, 'milkmaid')!, y = g.give(0, 'milkmaid')!;
    expect(g.whyNotPlay(0, x, 1)).toBe(null); expect(g.stage(0, { type: 'play', uid: x.uid, room: 1 })).toBe(true);
    expect(g.whyNotPlay(0, y, 1)).toContain('Lightning Catcher');
    a.snuffed = true; expect(g.whyNotPlay(0, y, 1)).toBe(null);
  });
  it('the Tax Gatherers set every Cost to 4 for one hour', () => {
    const g = lab(), a = g.give(0, 'milkmaid')!, b = g.give(1, 'red-dragon')!;
    play(g, 0, 'tax-gatherers'); expect([a, b].map((c) => g.costOf(c))).toEqual([4, 4]);
    g.resolve([[], []]); expect([a, b].map((c) => g.costOf(c))).toEqual([1, CARDS['red-dragon'].cost]);
  });
  it('Anubis puts everyone back to their printed Power', () => {
    const g = lab(), a = put(g, 0, 'milkmaid'), e = put(g, 1, 'medusa'), far = put(g, 1, 'medusa', 1);
    g.buff(a, -3); for (const c of [e, far]) g.buff(c, 5);
    play(g, 0, 'anubis');
    expect([a, e, far].map((c) => g.raw(c) - P(c.def))).toEqual([0, 0, 5]);
    const w = lab('white-church'), safe = put(w, 1, 'medusa'); w.buff(safe, 5); play(w, 0, 'anubis'); expect(w.raw(safe)).toBe(P('medusa') + 5); // nothing loses Power there
  });
  it('the Tanuki copies a card in their hand and uses it', () => {
    const g = lab(), ally = put(g, 0, 'milkmaid'); g.give(1, 'sorceress'); const e = put(g, 1, 'medusa');
    const t = g.give(0, 'tanuki')!; g.buff(t, 2); play(g, 0, t);
    expect([t.def, g.raw(t), e.def, ally.def]).toEqual(['sorceress', P('sorceress') + 2, 'pig', 'milkmaid']);
  });
  it('Long-Arms reach the next room, and the middle one reaches both', () => {
    const g = lab(), a = put(g, 0, 'rokurokubi');
    expect([0, 1, 2].map((r) => g.total(r, 0))).toEqual([P('rokurokubi'), 3, 0]);
    g.move(a, 1); expect([0, 1, 2].map((r) => g.total(r, 0))).toEqual([3, P('rokurokubi'), 3]);
  });
  it('the Prizefighter calls out a card and beats a weaker one', () => {
    const g = lab(); const [m] = stock(g, 1, 'milkmaid'); play(g, 0, 'prizefighter');
    expect([m.room, g.player(1).destroyed]).toEqual([-1, [m]]);
    const h = lab(); const [d] = stock(h, 1, 'great-bouquet'); play(h, 0, 'prizefighter'); expect(d.room).toBe(0);
  });
  it('the Piper, Neptune and Noah bring cards that use their Unveil', () => {
    const g = lab(), h = g.give(0, 'fifer')!; const [m] = stock(g, 0, 'milkmaid'); play(g, 0, 'pied-piper');
    expect([m.room, g.raw(h)]).toEqual([0, P('fifer') + 3]);
    const n = lab(), x = n.give(0, 'sorceress')!, e = put(n, 1, 'medusa'); play(n, 0, 'neptune'); expect([x.room, e.def]).toEqual([0, 'pig']);
    const a = lab(), own = a.make(0, 'medusa', false), made = a.make(0, 'medusa'); a.player(0).hand.push(own, made);
    put(a, 0, 'noah'); a.resolve([[], []]); expect([own.room, made.room]).toEqual([-1, 0]);
  });
  it('Arthur wakes once two cards stand in every room, and counts back when one leaves', () => {
    const g = lab(), cs = [0, 0, 1, 1, 2].map((r) => put(g, 0, 'milkmaid', r));
    const a = play(g, 0, 'sleeping-king', 1); expect(a.progress).toBe(5);
    g.destroy(cs[0]); expect(a.progress).toBe(4);
    const [dragon] = stock(g, 0, 'great-bouquet'); g.player(0).hand = []; g.player(0).deck = [dragon]; g.s.hour = 6; // nothing is drawn after the last hour
    put(g, 0, 'milkmaid', 0); play(g, 0, 'fifer', 2);
    expect(a.def).toBe('king-arthur'); expect(dragon.room).toBeGreaterThanOrEqual(0); expect(g.player(0).deck.length).toBe(1);
  });
  it('the Fairy Godmother swaps the last card for a dearer one, in the same place', () => {
    const g = lab(); g.s.hour = 5; const last = play(g, 0, 'milkmaid', 2); const [low, high] = stock(g, 0, 'old-shoes', 'medusa'); low.cost = 1;
    play(g, 0, 'fairy-godmother', 0);
    expect([last.room, high.room, low.room]).toEqual([-1, 2, -1]); expect(g.player(0).deck).toContain(last);
  });
  it('the Monkey Painter does what the enemy’s On Display cards do, from his own side', () => {
    const g = lab(), a = put(g, 0, 'milkmaid'), e = put(g, 1, 'milkmaid'); put(g, 1, 'lacemaker'); put(g, 1, 'vacuum-philosopher', 2);
    expect(g.power(a)).toBe(1); const m = put(g, 0, 'monkey-painter');
    expect([g.power(a), g.power(e), g.active('vacuum-philosopher', 0, 0)]).toEqual([2, 2, m]);
    put(g, 1, 'monkey-painter', 1); expect(g.power(a)).toBe(2); // two apes don’t copy each other for ever
  });
  it('the Sun King doubles, the Grand Gallery counts twice', () => {
    const g = lab(); put(g, 0, 'medusa'); put(g, 0, 'sun-king');
    expect(g.total(0, 0)).toBe(2 * (P('medusa') + P('sun-king'))); expect(g.total(1, 0)).toBe(0);
    put(g, 0, 'grand-gallery'); expect(g.total(0, 0)).toBe(4 * (P('medusa') + P('sun-king') + P('grand-gallery')));
    const h = lab(), a = put(h, 0, 'milkmaid'); put(h, 0, 'lacemaker'); put(h, 0, 'rokurokubi'); put(h, 0, 'grand-gallery');
    expect([h.power(a), h.total(1, 0)]).toEqual([1 + 2, 6]);
  });
  it('the Apprentice learns from the deck, King Solomon shares, Death gets cheaper', () => {
    const g = lab(), h = g.give(0, 'fifer')!; stock(g, 0, 'old-shoes', 'milkmaid', 'medusa'); const a = play(g, 0, 'apprentice');
    expect([a.def, g.acts(a), g.raw(a), g.raw(h)]).toEqual(['apprentice', 'milkmaid', P('apprentice'), P('fifer') + 3]);
    const s = lab(), big = put(s, 0, 'medusa'); s.buff(big, 3); play(s, 0, 'king-solomon');
    expect(big.room).toBe(-1); expect([1, 2].map((r) => s.at(r, 0).map((c) => [c.def, s.raw(c)]))).toEqual([[['medusa', P('medusa') + 3]], [['medusa', P('medusa') + 3]]]);
    const fates = new Set<string>(); // any of your others, never one of theirs
    for (let seed = 1; seed <= 20; seed++) { const k = lab(); k.s.rng = seed * 7919; const own = ['medusa', 'milkmaid'].map((id) => put(k, 0, id)), foe = put(k, 1, 'fifer'); play(k, 0, 'king-solomon'); const gone = own.filter((c) => c.room < 0); expect([gone.length, foe.room]).toEqual([1, 0]); fates.add(gone[0].def); }
    expect([...fates].sort()).toEqual(['medusa', 'milkmaid']);
    const d = s.give(0, 'angel-of-death')!; s.destroy(put(s, 1, 'milkmaid')); expect(s.costOf(d)).toBe(CARDS['angel-of-death'].cost - 2);
  });
  it('a King Solomon that copies another one sets it off, and never goes on for ever', () => {
    const s = lab('quiet-town', 'field-of-crows', 'lily-pond'), twin = put(s, 0, 'king-solomon'); s.buff(twin, 20);
    const one = put(s, 0, 'medusa', 1); put(s, 0, 'medusa', 2); play(s, 0, 'king-solomon');
    // Both copies use their Unveil, and each destroys the Medusa it finds and sends copies of her on.
    expect([twin.room, one.room]).toEqual([-1, -1]); expect(s.player(0).stats.unveils).toBeGreaterThanOrEqual(3); expect(s.player(0).destroyed.filter((c) => c.def === 'medusa')).toHaveLength(2);
    // One that made itself in an earlier hour counts as another card too.
    const h = lab('quiet-town', 'field-of-crows', 'lily-pond'), first = put(h, 0, 'king-solomon'), copy = h.copyOf(first, 0); h.give(0, copy); put(h, 0, 'milkmaid', 1); play(h, 0, copy);
    expect(first.room).toBe(-1); expect(h.at(1, 0).some((c) => c.def === 'milkmaid' && c.uid === first.uid)).toBe(false); expect(h.player(0).stats.unveils).toBeGreaterThanOrEqual(3);
    for (let seed = 1; seed < 40; seed++) {
      const g = lab('quiet-town', 'field-of-crows', 'lily-pond'); g.s.rng = seed * 7919; for (let i = 0; i < 9; i++) put(g, 0, 'king-solomon', i % 3);
      play(g, 0, 'king-solomon', seed % 3); expect(g.player(0).stats.unveils).toBeLessThanOrEqual(7);
    }
  });
  it('a copy a card makes of itself still doesn’t bring another', () => {
    const g = lab('quiet-town', 'field-of-crows', 'lily-pond'); play(g, 0, 'twin-ladies'); expect(g.table(0).filter((c) => c.def === 'twin-ladies')).toHaveLength(2); expect(g.player(0).stats.unveils).toBe(1);
  });
  it.each([0, 1, 2])('play whole matches without breaking anything, part %i', (part) => {
    const fresh = STARTER_DECKS.slice(46, 61); expect(fresh.length).toBe(15);
    fresh.forEach((a, i) => fresh.forEach((b, k) => k % 3 === part && playOut(500 + i * 10 + k, [a.cards, b.cards], 'visitor', { check: (g) => expect(problems(g.s), `${a.id} ${b.id}`).toEqual([]) })));
  }, 60_000);
});
