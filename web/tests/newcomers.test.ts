import { describe, expect, it } from 'vitest';
import { CARDS, COLLECTION, SKETCHES, WISHES } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { problems } from '../src/engine/trace';
import { type Card, type Intent, type Side } from '../src/engine/types';
import { newMuseum, settle } from '../src/ui/meta';

// The round of 30 December 2026: seven reworked cards, the Genie's wishes and 26 new cards.
const blank = STARTER_DECKS.find((d) => d.id === 'still-lifes')!.cards, QUIET = ['quiet-town', 'field-of-crows', 'lily-pond'];
function lab(room = 'quiet-town', hour = 3): Game {
  const g = Game.create({ seed: 11, decks: [blank, blank], rooms: [room, ...QUIET.filter((r) => r !== room)].slice(0, 3) });
  g.s.rooms.forEach((r) => { r.open = true; }); g.s.hour = hour;
  for (const p of g.s.players) { p.hand = []; p.deck = []; p.candles = 40; p.purse = 3; }
  return g;
}
const put = (g: Game, side: Side, id: string, room = 0, power?: number): Card => { const c = g.summon(side, id, room)!; if (power !== undefined) g.setPower(c, power); return c; };
const hold = (g: Game, side: Side, id: string): Card => g.give(side, id)!;
const lose = (g: Game, side: Side, id: string, power?: number): Card => { const c = put(g, side, id, 0, power); g.destroy(c); return c; };
function hour(g: Game, mine: Intent[] = [], theirs: Intent[] = []): void { for (const p of g.s.players) p.candles = 40; g.resolve([mine, theirs]); expect(problems(g.s)).toEqual([]); }
function play(g: Game, side: Side, id: string | Card, room = 0, wish?: string): Card {
  const c = typeof id === 'string' ? hold(g, side, id) : id, i: Intent[] = [{ type: 'play', uid: c.uid, room, ...(wish && { wish }) }];
  hour(g, side ? [] : i, side ? i : []); return c;
}
const P = (id: string) => CARDS[id].power;

describe('the reworked cards', () => {
  it('Koheiji drinks from the lost pile, and is stronger when he comes back', () => {
    const g = lab(), foe = put(g, 1, 'pig', 1, 9), k = lose(g, 0, 'koheiji'); hour(g); hour(g); expect([g.raw(foe), g.raw(k)]).toEqual([7, P('koheiji') + 2]);
    g.exhume(k, 1); hour(g); expect([g.raw(foe), g.raw(k), k.room]).toEqual([7, P('koheiji') + 2, 1]);
  });
  it('the Midsummer Court turns your hand into different cards from their list, for 1 less', () => {
    const g = lab(), cs = ['pig', 'ogre', 'fifer'].map((id) => hold(g, 0, id)); play(g, 0, 'fairy-court');
    expect(new Set(cs.map((c) => c.def)).size).toBe(3); for (const c of cs) { expect(blank).toContain(c.def); expect(g.costOf(c)).toBe(Math.max(0, CARDS[c.def].cost - 1)); }
    // The other player's list isn't in what you're allowed to know.
    expect(g.viewFor(0).players[1].list).toEqual([]); expect(CARDS.fairy).toBeUndefined();
  });
  it('the Carnival Crowd fills both other rooms, and not its own', () => {
    const g = lab(), c = put(g, 0, 'pig', 2); play(g, 0, 'carnival-crowd', 1); expect([0, 1, 2].map((r) => g.count(r, 0))).toEqual([4, 1, 4]);
    expect(g.table(0).filter((x) => x.def === 'reveller').map((x) => g.raw(x))).toEqual(Array(7).fill(2)); expect(c.room).toBe(2);
  });
  it('the Wanderer goes wherever you use a Sketch, if there’s space', () => {
    const g = lab(), w = put(g, 0, 'wanderer'), sketch = SKETCHES.find((d) => d.id === 'strike-a-light')!.id; play(g, 0, sketch, 1); expect([w.room, g.raw(w)]).toEqual([1, P('wanderer') + 1]);
    play(g, 0, sketch, 1); expect([w.room, g.raw(w)]).toEqual([1, P('wanderer') + 1]); for (let i = 0; i < 4; i++) put(g, 0, 'pig', 2); play(g, 0, sketch, 2); expect([w.room, g.raw(w)]).toEqual([1, P('wanderer') + 1]);
    play(g, 1, sketch, 0); expect(w.room).toBe(1);
  });
  it('Carmilla moves once, and drinks from what they play in her room', () => {
    const g = lab(), c = put(g, 0, 'carmilla'); hour(g, [{ type: 'move', uid: c.uid, room: 1 }]); expect(c.room).toBe(1); expect(g.whyNotMove(c, 2)).toBeTruthy();
    const a = play(g, 1, 'pig', 1), b = play(g, 1, 'pig', 0); expect([g.raw(a), g.raw(b), g.raw(c)]).toEqual([P('pig') - 1, P('pig'), P('carmilla') + 1]);
  });
  it('Dante and Virgil make a card cheaper for every drink that takes something', () => {
    const g = lab(), h = hold(g, 0, 'great-bouquet'), was = g.costOf(h), a = put(g, 0, 'pig'); put(g, 0, 'dante-and-virgil'); g.drink(a, 1); expect(g.costOf(h)).toBe(was);
    put(g, 1, 'pig', 0, 9); g.drink(a, 1); g.drink(a, 2); expect(g.costOf(h)).toBe(was - 2); g.drink(put(g, 1, 'pig'), 1); expect(g.costOf(h)).toBe(was - 2);
  });
});

describe('the Genie', () => {
  it('grants the wish he was asked for', () => {
    const f = lab(), [a, b, near] = [put(f, 0, 'pig', 1), put(f, 0, 'pig', 2), put(f, 0, 'pig', 0)], free = play(f, 0, 'genie', 0, 'freedom'); expect([a, b, near].map((x) => f.raw(x))).toEqual([P('pig') + 3, P('pig') + 3, P('pig')]); expect(f.player(0).destroyed).toContain(free);
    const m = lab(), c = put(m, 0, 'pig', 1), him = play(m, 0, 'genie', 0, 'might'); expect([m.raw(him), m.raw(c)]).toEqual([3 * P('genie'), P('pig') - 1]);
    const w = lab(), g = play(w, 0, 'genie', 0, 'fortune'); expect([w.player(0).fortune, w.player(1).fortune, w.raw(g)]).toEqual([true, false, P('genie')]);
  });
  it('leaves it to chance when nobody has asked, and grants the last wish again', () => {
    const seen = new Set<string>(); for (let seed = 1; seed < 40; seed++) { const g = lab(); g.s.rng = seed * 7919; play(g, 0, 'genie'); seen.add(g.player(0).wished); } expect([...seen].sort()).toEqual(Object.keys(WISHES).sort());
    const g = lab(), c = put(g, 0, 'pig', 1); play(g, 0, 'genie', 0, 'might'); play(g, 0, 'crystal-gazer', 2); expect([g.player(0).wished, g.raw(c)]).toEqual(['might', P('pig') - 2]);
  });
  it('keeps the wish from the other side until he’s revealed, and takes no wish for another card', () => {
    const g = lab(), c = hold(g, 0, 'genie'); c.wish = 'might'; expect(JSON.stringify(g.viewFor(1).players[0])).not.toContain('might');
    expect(play(g, 0, 'pig', 0, 'might').wish).toBeUndefined();
  });
  it('doubles every florin of a win, and costs nothing when you lose', () => {
    const half = () => 0.5, pay = (winner: Side, fortune: boolean) => { const g = Game.create({ seed: 4, decks: [blank, blank] }), m = newMuseum(); m.requests = []; g.player(0).fortune = fortune; return settle(m, 9, g.s, { winner, florins: 4, reason: 'rooms' }, 0, blank, g.totals(), { name: 'Edvard Munch', lots: [] }, {}, Date.now(), half).after - 9; };
    expect(pay(0, true)).toBe(2 * pay(0, false)); expect(pay(1, true)).toBe(pay(1, false) + 4);
  });
});

describe('the new cards', () => {
  it('Joshua makes the next hour the same hour again, also the last one', () => {
    const g = lab('quiet-town', 3); play(g, 0, 'joshua'); expect([g.s.hour, g.player(0).purse, g.player(1).purse]).toEqual([3, 3, 3]); const t = g.turn; hour(g); expect([g.s.hour, g.turn]).toEqual([4, t + 1]);
    const f = lab('quiet-town', 6); play(f, 0, 'joshua'); expect([f.s.result, f.s.hour]).toEqual([null, 6]); play(f, 0, 'joshua'); expect(f.s.result).not.toBeNull();
  });
  it('the Trojan Horse goes over, if there’s space', () => {
    const g = lab(), c = play(g, 0, 'trojan-horse'); expect([c.owner, c.room, g.total(0, 1)]).toEqual([1, 0, -6]);
    const f = lab(); for (let i = 0; i < 4; i++) put(f, 1, 'pig'); expect(play(f, 0, 'trojan-horse').owner).toBe(0);
  });
  it('Arachne drinks from the first enemy card that moves each hour', () => {
    const g = lab(), c = put(g, 0, 'arachne', 2), [a, b] = [put(g, 1, 'pig', 0, 9), put(g, 1, 'pig', 0, 9)]; g.move(a, 1); g.move(b, 1); expect([a, b, c].map((x) => g.raw(x))).toEqual([7, 9, 4]); hour(g); g.move(b, 0); expect([g.raw(b), g.raw(c)]).toEqual([7, 6]);
  });
  it('the Last Drop takes the Power of a card you’re still holding', () => {
    const g = lab('quiet-town', 6), c = put(g, 0, 'last-drop'), h = hold(g, 0, 'great-bouquet'); hour(g); expect([g.raw(c), g.player(0).discard.includes(h)]).toEqual([P('great-bouquet'), true]);
    const f = lab('quiet-town', 6), d = put(f, 0, 'last-drop'); hour(f); expect(f.raw(d)).toBe(0);
  });
  it('the Accomplice counts their hand', () => { const g = lab(), c = put(g, 0, 'accomplice'); expect(g.power(c)).toBe(1); for (let i = 0; i < 3; i++) hold(g, 1, 'pig'); hold(g, 0, 'pig'); expect(g.power(c)).toBe(7); });
  it('the Witch of Endor raises their strongest lost card for you', () => {
    const g = lab(), [small, big] = [lose(g, 1, 'pig'), lose(g, 1, 'great-bouquet')]; lose(g, 0, 'sun-chariot'); play(g, 0, 'witch-of-endor', 1); expect([big.owner, big.room, big.risen, small.room]).toEqual([0, 1, true, -1]);
  });
  it('Umibōzu needs an hour of rest first', () => {
    const g = lab(); play(g, 0, 'pig'); const c = hold(g, 0, 'umibozu'); g.player(0).candles = 40; expect(g.whyNotPlay(0, c, 0)).toMatch(/last hour/); hour(g); g.player(0).candles = 40; expect(g.whyNotPlay(0, c, 0)).toBeNull(); expect(play(g, 0, c).room).toBe(0);
  });
  it('Prudence shares out your Power, the same whole number in every room', () => {
    const g = lab(); put(g, 0, 'pig', 0, 6); put(g, 0, 'prudence', 1); put(g, 1, 'pig', 2, 5); expect([0, 1, 2].map((r) => g.total(r, 0))).toEqual([4, 4, 4]); expect([0, 1, 2].map((r) => g.total(r, 1))).toEqual([0, 0, 5]);
    const f = lab(); put(f, 0, 'pig', 0, -10); put(f, 0, 'prudence', 1); expect([0, 1, 2].map((r) => f.total(r, 0))).toEqual([-1, -1, -1]);
  });
  it('Mariana waits', () => { const g = lab(), c = put(g, 0, 'mariana'); hour(g); expect(g.raw(c)).toBe(3); play(g, 1, 'pig', 0); expect(g.raw(c)).toBe(3); play(g, 1, 'pig', 1); expect(g.raw(c)).toBe(5); });
  it('Kiyohime follows one card an hour', () => {
    const g = lab(), k = put(g, 0, 'kiyohime'), [a, b] = [put(g, 1, 'pig'), put(g, 1, 'pig')]; g.move(a, 2); expect([k.room, g.raw(k)]).toEqual([2, 4]); g.move(b, 1); expect(k.room).toBe(2); hour(g); g.move(b, 0); expect([k.room, g.raw(k)]).toEqual([0, 6]);
  });
  it('the Nue borrows On Display from cheap cards beside it', () => {
    const g = lab(), n = put(g, 0, 'nue'), p = put(g, 0, 'pig'); put(g, 0, 'lacemaker'); expect([g.power(p) - g.raw(p), g.power(n) - g.raw(n)]).toEqual([2, 1]);
    const f = lab(), q = put(f, 0, 'pig', 1); put(f, 0, 'golden-helmet'); put(f, 0, 'nue'); expect(f.power(q) - f.raw(q)).toBe(1);
  });
  it('the Fox Priest uses the Unveil of what you lose, not of what they lose', () => {
    const g = lab(), f = put(g, 0, 'fox-priest'), a = put(g, 0, 'milkmaid', 2), h = hold(g, 0, 'pig'); g.destroy(put(g, 1, 'milkmaid', 2)); expect(g.raw(h)).toBe(P('pig')); g.destroy(a); expect([g.raw(h), g.raw(f)]).toEqual([P('pig') + 3, P('fox-priest')]); g.destroy(put(g, 0, 'pig')); expect(g.raw(h)).toBe(P('pig') + 3);
  });
  it('the Hell Courtesan feeds your lost pile', () => { const g = lab(), a = lose(g, 0, 'pig'), b = lose(g, 1, 'pig'); put(g, 0, 'hell-courtesan'); hour(g); expect([g.raw(a), g.raw(b)]).toEqual([P('pig') + 2, P('pig')]); });
  it('the Heavy Basket leaves them a choice', () => {
    for (const [room, left, gain] of [[1, 'basket-monsters', 10], [0, 'basket-light', 0], [2, 'basket-light', 0]] as const) {
      const g = lab(); play(g, 0, 'heavy-basket', 1); expect([0, 1, 2].map((r) => g.total(r, 1))).toEqual([-4, -20, -4]);
      play(g, 1, 'old-shoes', room); expect(g.table(1).filter((x) => x.def.startsWith('basket')).map((x) => [x.def, x.room])).toEqual([[left, room]]);
      expect(g.raw(play(g, 1, 'old-shoes', 1))).toBe(P('old-shoes') + gain); expect(g.raw(play(g, 1, 'old-shoes', 1))).toBe(P('old-shoes'));
    }
  });
  it('the Cherry Spirit helps your weakest other card, anywhere', () => { const g = lab(), s = put(g, 0, 'cherry-spirit'), a = put(g, 0, 'pig', 2, 4), b = put(g, 0, 'pig', 0, 6); hour(g); expect([s, a, b].map((x) => g.raw(x))).toEqual([0, 5, 6]); });
  it('Tomomori’s Ghost changes sides when he loses, and haunts everyone he fought', () => {
    const g = lab(), [a, b] = [put(g, 1, 'pig', 0, 2), put(g, 1, 'pig', 0, 9)], t = play(g, 0, 'tomomori'); expect([t.owner, g.raw(a), g.raw(b)]).toEqual([1, 1, 8]); const late = put(g, 1, 'pig', 0, 5); hour(g); expect([a, b, late].map((x) => g.raw(x))).toEqual([0, 7, 5]);
    const f = lab(), c = put(f, 1, 'pig', 0, 1), w = play(f, 0, 'tomomori'); hour(f); expect([w.owner, f.raw(c)]).toEqual([0, 1]);
  });
  it('the Woman on His Back takes your weakest card next door and turns it into a Lamp Demon', () => {
    const g = lab(), [a, b] = [put(g, 0, 'pig', 0, 2), put(g, 0, 'pig', 0, 9)], c = play(g, 0, 'woman-on-his-back'); expect([c.room, a.room, a.def, b.room]).toEqual([1, 1, 'lamp-demon', 0]);
    expect(play(lab(), 0, 'woman-on-his-back', 2).room).toBe(1);
  });
  it('Fūjin weakens their strongest card here and blows it away', () => { const g = lab(), [a, b] = [put(g, 1, 'pig', 0, 9), put(g, 1, 'pig', 0, 2)]; play(g, 0, 'fujin'); expect(a.room).toBeGreaterThan(0); expect([g.raw(a), b.room]).toEqual([4, 0]); });
  it('the Tengu’s Pupil becomes Yoshitsune, who stands in for weaker cards', () => {
    const g = lab(), t = put(g, 0, 'tengu-pupil'), [a, e] = [put(g, 0, 'pig', 0, 1), put(g, 1, 'pig', 0, 5)]; for (let i = 0; i < 3; i++) g.duel(a, e); hour(g); expect([t.def, g.raw(t)]).toEqual(['yoshitsune', 12]);
    const weak = put(g, 0, 'pig', 1, 1), foe = put(g, 1, 'pig', 1, 11), [f0, y0] = [weak.fights, t.fights]; expect(g.duel(weak, foe)).toBe(1); expect([weak.fights - f0, t.fights - y0]).toEqual([1, 1]); expect(g.duel(foe, weak)).toBe(-1);
    const strong = put(g, 0, 'pig', 2, 13); g.duel(strong, foe); expect(t.fights - y0).toBe(2);
  });
  it('Kidōmaru doubles while he’s losing', () => { const g = lab(), k = put(g, 0, 'kidomaru'); put(g, 1, 'pig', 0, 7); hour(g); hour(g); expect(g.raw(k)).toBe(8); hour(g); expect(g.raw(k)).toBe(8); });
  it('Susanoo makes your hand cheaper, once for each different Power', () => { const g = lab(), h = hold(g, 0, 'sun-chariot'); for (const n of [2, 2, 5]) put(g, 0, 'pig', 1, n); play(g, 0, 'susanoo'); expect(g.costOf(h)).toBe(7 - 3); });
  it('Izanami and Izanagi trade the other two rooms, and every card stays where it is', () => {
    const g = lab(), was = g.s.rooms.map((r) => r.def), [a, b] = [put(g, 0, 'pig', 1), put(g, 1, 'pig', 2)]; play(g, 0, 'izanami-izanagi'); expect([g.s.rooms.map((r) => r.def), a.room, b.room]).toEqual([[was[0], was[2], was[1]], 1, 2]);
    const f = lab(); f.s.rooms[2].def = 'smoking-summit'; f.s.rooms[2].mark = [3, 4]; const [c, d] = [put(f, 0, 'milkmaid', 1), put(f, 0, 'milkmaid', 2)]; expect([f.power(c), f.power(d)]).toEqual([P('milkmaid'), P('milkmaid') + 2]);
    play(f, 0, 'izanami-izanagi'); expect([f.power(c), f.power(d), f.s.rooms[1].mark, f.s.rooms[1].cards[0].length]).toEqual([P('milkmaid') + 2, P('milkmaid'), [3, 4], 1]);
  });
  it('a dark room keeps its own hour when it’s traded', () => {
    const g = lab('quiet-town', 1); g.s.rooms[1].open = g.s.rooms[2].open = false; const [, x, y] = g.s.rooms.map((r) => r.def); play(g, 0, 'izanami-izanagi'); expect([g.s.hour, g.s.rooms[2].open, g.s.rooms[2].def, g.s.rooms[1].open]).toEqual([2, true, x, false]); hour(g); expect([g.s.rooms[1].open, g.s.rooms[1].def]).toEqual([true, y]);
  });
  it('Amaterasu passes her Power on, once she has 5', () => {
    const g = lab(), c = put(g, 0, 'amaterasu'), [a, b, e] = [put(g, 0, 'pig', 1), put(g, 0, 'pig', 2), put(g, 1, 'pig', 1)]; hour(g); expect(c.done).toBe(false); g.buff(c, 4); hour(g); expect([a, b, e].map((x) => g.raw(x))).toEqual([P('pig') + 6, P('pig') + 6, P('pig')]); hour(g); expect(g.raw(a)).toBe(P('pig') + 6);
  });
  it('the Giant Centipede hides nine more in your deck and pulls them all together', () => {
    const deck = ['giant-centipede', ...blank.slice(0, 11)], g = Game.create({ seed: 5, decks: [deck, blank] }), all = [...g.player(0).hand, ...g.player(0).deck].filter((c) => c.def === 'giant-centipede'); expect(all).toHaveLength(10); expect(problems(g.s)).toEqual([]);
    const extra = all.filter((c) => g.costOf(c) !== 10); expect(extra).toHaveLength(9); for (const c of extra) { expect(g.costOf(c)).toBeGreaterThanOrEqual(4); expect(g.costOf(c)).toBeLessThanOrEqual(8); expect(g.raw(c)).toBeLessThanOrEqual(3); expect(g.raw(c)).toBeGreaterThanOrEqual(0); }
    const p = g.player(0), copies = () => [...p.hand, ...p.deck].filter((x) => x.def === 'giant-centipede'), c = all.find((x) => g.costOf(x) === 10)!; for (const pile of [p.hand, p.deck]) if (pile.includes(c)) pile.splice(pile.indexOf(c), 1);
    p.hand = [c, ...p.hand.slice(0, 5)]; g.s.rooms.forEach((r) => { r.open = true; }); g.s.hour = 5; const sum = copies().reduce((n, x) => n + g.raw(x), 0); play(g, 0, c); expect(g.raw(c)).toBe(sum); expect(sum).toBeGreaterThan(0);
    expect(copies()).toEqual([]);
  });
  it('Yuki-onna freezes their cards in her room at the Power they show', () => {
    const g = lab(), a = put(g, 1, 'pig', 0, 5); put(g, 1, 'lacemaker'); expect(g.power(a)).toBe(6); const y = put(g, 0, 'yuki-onna'); g.buff(a, 4); g.buff(a, -4); put(g, 1, 'lacemaker'); expect(g.power(a)).toBe(6); expect(g.move(a, 1)).toBe(false); expect(a.room).toBe(0);
    const mine = put(g, 0, 'pig', 0, 5); g.buff(mine, 1); expect(g.raw(mine)).toBe(6); g.destroy(y); g.buff(a, 1); expect(g.raw(a)).toBe(6); expect(g.power(a)).toBe(8); expect(g.move(a, 1)).toBe(true);
  });
  it('Kaguya turns the first one away each hour', () => {
    const g = lab(), k = put(g, 0, 'kaguya'), [a, b] = [hold(g, 1, 'pig'), hold(g, 1, 'pig')]; hour(g, [], [{ type: 'play', uid: a.uid, room: 0 }, { type: 'play', uid: b.uid, room: 0 }]); expect(a.room).toBeGreaterThan(0); expect([b.room, k.room]).toEqual([0, 0]); g.move(a, 0); expect(a.room).toBeGreaterThan(0);
  });
  it('each has its place in the collection', () => { for (const id of ['joshua', 'umibozu', 'kaguya', 'giant-centipede']) expect(COLLECTION.some((c) => c.id === id), id).toBe(true); expect(COLLECTION.some((c) => ['yoshitsune', 'basket-light', 'basket-monsters'].includes(c.id))).toBe(false); });
});
