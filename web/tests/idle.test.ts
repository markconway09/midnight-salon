import { describe, expect, it } from 'vitest';
import { CARDS, PAINTINGS } from '../src/engine/cards';
import { ARCHETYPES, STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import type { Archetype } from '../src/engine/types';
import { actsOf, addPlace, appraise, arrange, BASE, BEAT, big, BOX, burn, buy, CHEER, cheer, CITIES, cityDone, crowds, drawnBy, EACH, empty, FAMOUS, hangAt, isFull, lasting, type Lot, mend, MEND_COST, mendCost, move, offered, owned, type Painting, pass, perSecond, PLACE_COST, placeCost, played, price, RARE, rehang, repaint, sell, takeDown, touch, TRAITS, traitText, travel, useTrait, WAITING, wants, worth, took } from '../src/ui/idle';
import { MENDS } from '../src/ui/looks';
import { type Museum, newMuseum } from '../src/ui/meta';

const HOUR = 3_600_000, NOW = new Date(2026, 5, 10, 12).getTime();
/** Three paintings that never get in each other's way. */
const [A, B, C] = PAINTINGS.map((c) => c.id);
/** A painting that uses this ability, or none at all. */
const hung = (id: string, power: number, use?: Archetype, more: Partial<Painting> = {}): Painting => ({ id, power, use: use ? [use] : [], fixed: 0, since: NOW, hung: true, ...more });
const museum = (...up: (Painting | null)[]): Museum => ({ ...newMuseum(), up, at: NOW, emptied: NOW, knock: 0 });
const each = (m: Museum, away = false) => crowds(m, NOW, away).each.map((x) => x?.n ?? 0);

describe('the crowd', () => {
  it('comes for any painting, for its Power and for a room it won', () => {
    expect(each(museum(hung(A, 7)))).toEqual([BASE + 7 * EACH]);
    expect(each(museum(hung(A, 7, undefined, { beat: true })))).toEqual([BASE + 7 * EACH + BEAT]);
    expect(crowds(museum(null), NOW).all).toBe(0);
  });
  it('doubles with every restoration and every city', () => {
    expect(each(museum(hung(A, 10, undefined, { fixed: 3 })))).toEqual([30 * 8]);
    const m = museum(hung(A, 10)); m.city = 3; expect(each(m)).toEqual([30 * 8]);
  });
  it('adds up to what the label says', () => {
    const m = museum(hung(A, 2, 'Patrons', { fixed: 2 }), hung(B, 6, 'Still Lifes', { beat: true }), hung(C, 12, 'Duels')); m.beaten = ['embers']; m.double = NOW + HOUR;
    for (const x of crowds(m, NOW).each) expect(x!.why.reduce((n, [, v]) => n + v, 0)).toBeCloseTo(x!.n);
  });
  it('is always bigger with more Power, whatever the ability and the city, but the weakest still draws a third of a strong one', () => {
    // Exact numbers only counts at some totals, so there it can go down again.
    for (const tag of Object.keys(TRAITS) as Archetype[]) if (tag !== 'Golden Ratio') for (const [city] of CITIES.entries()) for (let power = 0; power < 20; power++) {
      const [weak, strong] = [power, power + 1].map((n) => { const m = museum(hung(B, 6), hung(A, n, tag), hung(C, 6)); m.city = city; return each(m)[1]; });
      if (city === 1 && power < 5) expect(strong, tag).toBeGreaterThanOrEqual(weak); else expect(strong, `${tag}, ${power}`).toBeGreaterThan(weak);
    }
    expect(each(museum(hung(A, 0)))[0] * 3).toBe(each(museum(hung(A, 10)))[0]);
    const m = museum(hung(A, 0), hung(B, 5)); m.city = 1; expect(each(m)).toEqual([40, 40]);
  });
  it('has an ability for every archetype, in words, and a stronger one', () => {
    expect(Object.keys(TRAITS).sort()).toEqual(Object.keys(ARCHETYPES).sort());
    for (const tag of Object.keys(TRAITS) as Archetype[]) {
      for (const s of [false, true]) expect(traitText(tag, s), tag).not.toMatch(/[{}]|undefined/);
      const [n, more] = TRAITS[tag].n; if (tag === 'Commissions') expect(more).toBeLessThan(n); else if (tag !== 'Caprichos') expect(more, tag).toBeGreaterThan(n);
    }
  });
});

describe('what paintings do for each other', () => {
  it('Boost hand helps its neighbours, and nobody else', () => { expect(each(museum(hung(A, 0, 'Patrons'), hung(B, 10), hung(C, 10)))).toEqual([10, 30 * 1.5, 30]); });
  it('Distort makes the abilities beside it stronger', () => { expect(each(museum(hung(A, 10, 'Caprichos'), hung(B, 10, 'Still Lifes'), null, hung(C, 10, 'Still Lifes')))).toEqual([30, 90, 0, 75]); });
  it('Copy, Drain and Duel take from the crowds beside them', () => {
    expect(each(museum(hung(A, 10), hung(B, 0, 'Forgers')))).toEqual([30, 10 + 22.5]);
    expect(each(museum(hung(A, 10), hung(B, 0, 'Sanguine')))).toEqual([24, 28]);
    expect(each(museum(hung(A, 0, 'Duels'), hung(B, 10)))).toEqual([10, 48]);
  });
  it('a lonely painting draws more until something hangs beside it', () => {
    expect(each(museum(hung(A, 0, 'Solitude'), null, hung(B, 0)))).toEqual([40, 0, 10]);
    expect(each(museum(hung(A, 0, 'Solitude'), hung(B, 0)))).toEqual([10, 10]);
  });
  it('some only work while the game is closed', () => { const m = museum(hung(A, 0, 'Nocturne')); expect(each(m)).toEqual([10]); expect(each(m, true)[0]).toBeCloseTo(13); });
  it('can be pressed, moved and rehung once a day', () => {
    const p = hung(A, 0, 'Meddlers'), m = museum(p, hung(B, 0)); expect(actsOf(m, p)).toEqual(['touch']);
    expect(touch(m, p, NOW)).toBe(2); expect(touch(m, p, NOW + HOUR)).toBe(0); expect(each(m)).toEqual([10, 20]); expect(touch(m, p, NOW + 24 * HOUR)).toBe(2);
    const w = museum(hung(A, 0, 'Wayfarers'), hung(B, 0)); expect(move(w, 0, 1, NOW)).toBe(20); expect(w.up.map((x) => x!.id)).toEqual([B, A]); expect(move(w, 1, 0, NOW)).toBe(0); expect(each(w)[0]).toBeCloseTo(12);
    const r = hung(A, 0, 'Encore'), e = museum(r); expect(rehang(e, r, NOW)).toBe(40); expect([e.soldi, e.visitors]).toEqual([40, 40]); expect(rehang(e, r, NOW)).toBe(0);
  });
  it('burn for a neighbour, sell with a crowd, and come back once', () => {
    const p = hung(A, 0, 'Embers'), q = hung(B, 0), m = museum(p, q); expect(burn(m, p, p, NOW)).toBeNull(); expect(burn(m, p, q, NOW)).toEqual({ n: 10, back: false }); expect(m.up).toEqual([null, q]); expect(q.fame).toBe(10);
    const v = hung(A, 0, 'Vanitas'), s = museum(v, hung(B, 0)); expect(sell(s, v, NOW)).toEqual({ florins: worth(v), soldi: 40, back: false });
    const x = hung(A, 0), y = museum(x, hung(B, 9, 'Revenants')); expect(sell(y, x, NOW).back).toBe(true); expect(y.depot).toEqual([x]); expect(sell(y, x, NOW).back, 'only once').toBe(false); expect(owned(y, A)).toBeUndefined();
  });
  it('can be repainted once, into something you don’t have', () => {
    const p = hung(A, 0, 'Pentimento', { fixed: 2 }), m = museum(p); expect(repaint(m, p, () => 0.5)).toBe(true); expect(p.id).not.toBe(A); expect(p.fixed).toBe(2); expect(CARDS[p.id].token).toBeFalsy(); expect(repaint(m, p)).toBe(false);
  });
});

describe('the collection box', () => {
  it('fills up for eight hours, also while the game is closed, and then nobody comes in', () => {
    const m = museum(hung(A, 0)); m.door = ['embers', 'echo', 'vanitas'];
    expect(pass(m, NOW + 2 * HOUR).visitors).toBeCloseTo(20); expect(isFull(m, NOW + 2 * HOUR)).toBe(false);
    pass(m, NOW + 100 * HOUR); expect(m.box).toBeCloseTo(10 * BOX); expect(m.visitors).toBeCloseTo(10 * BOX); expect(isFull(m, NOW + 100 * HOUR)).toBe(true);
    expect(empty(m, NOW + 100 * HOUR).paid).toBeGreaterThanOrEqual(10 * BOX - 1); expect(m.box).toBe(0); expect(isFull(m, NOW + 100 * HOUR)).toBe(false);
  });
  it('pays more when it was full and a Room types painting hangs', () => { const m = museum(hung(A, 0, 'Procession')); m.box = 100; expect(empty(m, NOW + HOUR)).toEqual({ paid: 100, extra: 0 }); m.box = 100; expect(empty(m, NOW + 20 * HOUR)).toEqual({ paid: 120, extra: 20 }); });
  it('doesn’t mind a clock that has been set back', () => { const m = museum(hung(A, 0)); expect(pass(m, NOW - 50 * HOUR).visitors).toBe(0); expect(pass(m, NOW - 49 * HOUR).visitors).toBeCloseTo(10); });
  it('says how long things take', () => { expect([lasting(1), lasting(59.5 * 60_000), lasting(HOUR), lasting(1.5 * HOUR)]).toEqual(['1 min', '1 h', '1 h', '1 h 30 min']); expect([big(1234.9), big(1_234_567)]).toEqual(['1,234', '1.23M']); });
});

describe('the auction', () => {
  const lot = (id: string, power: number, beat = false): Lot => ({ id, power, beat });
  it('sells one painting from every auction, for 5 florins and its Power', () => {
    const m = museum(null), [a, b] = m.lots = [lot(A, 7, true), lot(B, 0)]; expect(price(7)).toBe(12);
    expect(buy(m, a, 11, NOW)).toBe(0); expect(buy(m, lot(A, 0), 99, NOW), 'not in it').toBe(0); expect(buy(m, a, 12, NOW)).toBe(12);
    expect(m.up[0]).toMatchObject({ id: A, power: 7, beat: true, fixed: 0 }); expect(m.had).toEqual([A]); expect(wants(m, b)).toBe(false); expect(buy(m, b, 99, NOW)).toBe(0);
  });
  it('puts it in the storeroom when the wall is full, and swaps one you have for a stronger one', () => {
    const m = museum(hung(B, 0)); m.lots = [lot(A, 3)]; buy(m, m.lots[0], 99, NOW); expect(m.depot.map((p) => p.id)).toEqual([A]);
    m.depot[0].fixed = 2; m.sold = ''; m.lots = [lot(A, 3), lot(A, 8)]; expect(wants(m, m.lots[0])).toBe(false); expect(buy(m, m.lots[1], 99, NOW)).toBe(13); expect(m.depot).toHaveLength(1); expect(m.depot[0]).toMatchObject({ power: 8, fixed: 2 });
  });
  it('has a unique painting now and then, which is worth buying even with less Power', () => {
    const m = museum(hung(A, 9, undefined, { fixed: 2 })), rare = () => 1 - 0.5 / RARE; expect(appraise(m, [lot(A, 3), lot(B, 3)], () => 0.5)).toEqual([lot(A, 3), lot(B, 3)]);
    m.lots = appraise(m, [lot(A, 3), lot(B, 3)], rare); expect(m.lots.map((x) => x.unique)).toEqual([true, true]); expect(wants(m, m.lots[0])).toBe(true); expect(buy(m, m.lots[0], 99, NOW)).toBe(8);
    expect(m.plates).toEqual([A]); expect(m.up[0]).toMatchObject({ power: 9, fixed: 2 }); m.lots = []; expect(appraise(m, [lot(A, 3)], rare), 'only once').toEqual([lot(A, 3)]);
  });
  it('leaves you the look of a unique painting when you sell it or it goes away', () => {
    const v = hung(A, 0), m = museum(v, hung(B, 0)); m.plates = [A]; sell(m, v, NOW); expect(owned(m, A)).toBeUndefined(); expect(m.plates).toEqual([A]);
  });
  it('keeps a unique painting until you buy it', () => {
    const m = museum(null); m.lots = [{ ...lot(A, 3), unique: true }, lot(B, 2)]; const next = () => { m.lots = appraise(m, [lot(A, 8)], () => 1 - 0.5 / RARE); m.sold = ''; };
    next(); expect(m.lots).toEqual([{ ...lot(A, 3), unique: true, kept: true }, lot(A, 8)]); expect(buy(m, m.lots[1], 99, NOW)).toBe(13); expect(m.lots.map((x) => took(m, x))).toEqual([false, true]);
    next(); expect(m.lots[0]).toMatchObject({ unique: true, kept: true }); expect(buy(m, m.lots[0], 99, NOW)).toBe(8); expect(m.up[0]).toMatchObject({ power: 8 }); expect(m.lots.map((x) => took(m, x))).toEqual([true, false]);
    next(); expect(m.lots).toEqual([lot(A, 8)]);
  });
  it('has the paintings the other side played, and no cards made in the match', () => {
    const deck = STARTER_DECKS[0].cards, g = Game.create({ seed: 4, decks: [deck, deck] }); expect(played(g.s, 1)).toEqual([]);
    const c = g.s.players[1].hand[0], id = PAINTINGS.find((x) => x.id === c.def)?.id;
    g.s.players[1].hand.shift(); g.s.rooms[0].line[1].push(c.uid); g.s.rooms[0].cards[1].push(c); c.room = 0;
    expect(played(g.s, 1).map((x) => x.id)).toEqual(id ? [id] : []); expect(played(g.s, 0)).toEqual([]);
  });
  it('has the strongest painting you played too, once', () => {
    const own = (id: string, power: number) => ({ ...lot(id, power), own: true });
    expect(offered([lot(A, 3)], [lot(B, 2), lot(C, 9)])).toEqual([lot(A, 3), own(C, 9)]); expect(offered([lot(A, 3)], [])).toEqual([lot(A, 3)]); expect(offered([], [lot(B, 2)])).toEqual([own(B, 2)]);
    expect(offered([lot(A, 3), lot(B, 1)], [lot(A, 5)])).toEqual([lot(B, 1), own(A, 5)]); expect(offered([lot(A, 7)], [lot(A, 5)])).toEqual([lot(A, 7)]);
  });
});

describe('the wall', () => {
  it('sells places and restorations for soldi, up to what the city has', () => {
    const p = hung(A, 0), m = museum(p); expect(addPlace(m)).toBe(false); expect(PLACE_COST).toHaveLength(CITIES.at(-1)!.places); expect(MEND_COST).toHaveLength(MENDS.length);
    m.soldi = 1e9; while (addPlace(m)); expect(m.up).toHaveLength(CITIES[0].places); expect(placeCost(m)).toBe(0);
    const looks = []; for (let x = mend(m, p); x; x = mend(m, p)) looks.push(x.look.choice.id); expect(looks).toEqual(['sepia', 'bw', 'cracks']); expect(mendCost(m, p)).toBe(0);
  });
  it('asks less for restorations with Weaken paintings, but never less than half', () => { const p = hung(A, 0, 'Blight'); expect(mendCost(museum(p), p)).toBe(Math.ceil(50 * 0.9)); const many = museum(...Array.from({ length: 5 }, () => hung(A, 0, 'Blight'))); expect(mendCost(many, many.up[0]!)).toBe(25); });
  it('hangs, changes over and takes down', () => {
    const a = hung(A, 0), b: Painting = { ...hung(B, 0), hung: false }, m = museum(a, hung(C, 0, 'Echo')); m.depot = [b];
    expect(hangAt(m, b, 0, NOW), 'new, beside an Unveil painting').toBe(8); expect(m.up[0]).toBe(b); expect(m.depot).toEqual([a]); expect(b.until).toBe(NOW + 8 * HOUR);
    takeDown(m, b); expect(hangAt(m, b, 0, NOW), 'not new any more').toBe(0);
  });
  it('finds the arrangement that draws the most, and nothing more the second time', () => {
    const find = (m: Museum) => { const g = arrange(m, NOW); for (;;) { const x = g.next(); if (x.done) return x.value!; } }, by = (...tags: Archetype[]) => PAINTINGS.find((c) => c.tags.length === tags.length && tags.every((x) => c.tags.includes(x)))!.id;
    // One that draws four times its crowd while nothing hangs beside it is worth two empty places.
    const big = hung(by('Solitude'), 9, 'Solitude'), m = museum(hung(by('Blight'), 1, 'Blight'), big, hung(by('Embers'), 1, 'Embers')), was = crowds(m, NOW).all, got = find(m);
    expect(got.changed).toBe(true); expect(crowds(m, NOW).all).toBeCloseTo(was + got.more); expect([m.up[0], m.up[2]]).toContain(big); expect(m.up[1]).toBeNull(); expect([...m.up, ...m.depot].filter(Boolean)).toHaveLength(3);
    expect(find(m)).toEqual({ more: 0, changed: false });
    // It doesn't touch a wall you've changed in the meantime.
    const k = museum(null); k.depot = [hung(A, 5)]; const g = arrange(k, NOW); g.next(); hangAt(k, k.depot[0], 0, NOW); let x = g.next(); while (!x.done) x = g.next(); expect(x.value).toBeNull();
  });
  it('lets you choose one ability, and two in Rome', () => {
    const c = PAINTINGS.find((x) => x.tags.length > 1)!, p = hung(c.id, 0, c.tags[0]), m = museum(p); useTrait(m, p, c.tags[1]); expect(p.use).toEqual([c.tags[1]]);
    m.city = 5; useTrait(m, p, c.tags[0]); expect(p.use).toEqual([c.tags[0], c.tags[1]]);
  });
});

describe('rivals and cities', () => {
  it('there’s a painting that brings every one of the 79', () => { const all = new Set(PAINTINGS.flatMap((c) => drawnBy(c.id))); expect(STARTER_DECKS.filter((d) => !all.has(d.id)).map((d) => d.id)).toEqual([]); expect(CITIES.at(-1)!.rivals).toBe(STARTER_DECKS.length); });
  it('come about every four hours, three at most, the ones you haven’t beaten first', () => {
    const m = museum(hung(A, 0)); m.beaten = drawnBy(A).slice(1); expect(pass(m, NOW + 3 * HOUR).guests).toEqual([]); expect(pass(m, NOW + 5 * HOUR).guests).toEqual(drawnBy(A).slice(0, 1));
    pass(m, NOW + 500 * HOUR); expect(m.door.length).toBeLessThanOrEqual(WAITING); expect(new Set(m.door).size).toBe(m.door.length);
  });
  it('make the whole wall draw more the first time you beat them, and leave', () => {
    const m = museum(hung(A, 0)); m.door = ['echo']; expect(cheer(m, false, 'echo', NOW)).toEqual({ minutes: CHEER, gathered: 0, beaten: 'echo' }); expect(m.door).toEqual([]);
    expect(cheer(m, false, 'echo', NOW).beaten).toBe(''); expect(m.beaten).toEqual(['echo']); expect(each(m)[0]).toBeCloseTo(10 * (1 + FAMOUS / 100) * 2);
  });
  it('moves with one painting, sells all the others, and leaves the soldi behind', () => {
    const a = hung(A, 5, undefined, { fixed: 3, fame: 20 }), b = hung(B, 5), c = hung(C, 5, undefined, { fixed: 2 }), m = museum(a, b); m.depot = [c]; m.soldi = 99; expect(travel(m, a, NOW)).toBeNull();
    m.visitors = CITIES[0].visitors; m.beaten = STARTER_DECKS.slice(0, CITIES[0].rivals).map((d) => d.id); expect(cityDone(m)).toBe(true); expect(travel(m, a, NOW)).toEqual({ florins: worth(b) + worth(c) });
    // 99 soldi are good for 9 seconds in Berlin. Later cities ask for more, as much as more people come there.
    expect(CITIES.slice(0, -1).map(perSecond)).toEqual([10, 150, 1_200, 10_000, 70_000]);
    expect(m.triple).toBe(NOW + 9_000); expect(crowds(m, NOW).all).toBeCloseTo(3 * crowds(m, NOW + 9_000).all);
    expect(m).toMatchObject({ city: 1, soldi: 0, visitors: 0, past: [{ city: 0, ids: [B] }] }); expect(m.up).toEqual([a]); expect(a).toMatchObject({ fixed: 3 }); expect(a.fame).toBeUndefined(); expect(m.depot).toEqual([]); expect(m.beaten).toHaveLength(CITIES[0].rivals);
  });
});
