import { describe, expect, it } from 'vitest';
import { COLLECTION } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import type { Result } from '../src/engine/types';
import { CARDS } from '../src/engine/cards';
import { addPlace, asking, CHANGE_COST, changeLots, closeCollection, DOOR, giveBack, hang, KINDS, LOTS, newMuseum, PLACE_COST, price, restock, setPay, setsOf, settle, STAY, takeDown, takings, WALL, wallOf } from '../src/ui/meta';

const deck = STARTER_DECKS[0].cards;
const half = () => 0.5;
function payday(purse: number, result: Result, edit: (g: Game) => void = () => {}, requests = [{ kind: 'win', have: 0 }]) {
  const g = Game.create({ seed: 4, decks: [deck, deck] }), m = newMuseum();
  m.requests = requests;
  edit(g);
  return { m, pay: settle(m, purse, g.s, result, 0, deck, g.totals(), {}, half) };
}

describe('florins', () => {
  it('pays the stake and ticket sales for a win', () => {
    expect(payday(3, { winner: 0, florins: 4, reason: 'rooms' }).pay.after).toBe(3 + 4 + DOOR);
  });
  it('pays the winner double with the Carpet Bazaar open, and costs the loser nothing more', () => {
    const open = (g: Game) => { g.s.rooms[1].def = 'carpet-bazaar'; g.s.rooms[1].open = true; }, wins: Record<string, number> = {};
    const { pay } = payday(3, { winner: 0, florins: 4, reason: 'rooms' }, open);
    expect(pay.after).toBe(3 + 2 * pay.lines.slice(0, -1).reduce((n, [, v]) => n + v, 0)); expect(pay.lines.at(-1)![0]).toBe('The Carpet Bazaar'); expect(pay.market).toEqual({ name: 'The Carpet Bazaar', times: 2 });
    expect(payday(9, { winner: 1, florins: 4, reason: 'rooms' }, open).pay).toMatchObject({ after: 9 - 4 + DOOR, market: null });
    expect(payday(9, { winner: null, florins: 0, reason: 'draw' }, open).pay).toMatchObject({ after: 9 + DOOR, market: null });
    const g = Game.create({ seed: 4, decks: [deck, deck] }), m = newMuseum(); open(g); m.requests = []; m.show = [{ id: deck[0], left: 2 }];
    settle(m, 0, g.s, { winner: 0, florins: 1, reason: 'retreat' }, 0, deck, g.totals(), wins, half); expect([wins[deck[0]], wins[deck[1]]]).toEqual([4, 2]);
    g.s.rooms[1].open = false; expect(settle(m, 0, g.s, { winner: 0, florins: 1, reason: 'retreat' }, 0, deck, g.totals(), wins, half).market).toBe(null);
  });
  it('never takes the purse below zero', () => {
    const { pay } = payday(1, { winner: 1, florins: 8, reason: 'rooms' });
    expect(pay.lines[0]).toEqual(['Stake lost', -1]);
    expect(pay.after).toBe(DOOR);
  });
  it('sells no tickets when someone retreats', () => {
    expect(payday(5, { winner: 1, florins: 2, reason: 'retreat' }).pay.after).toBe(3);
  });
  it('pays a finished request once and replaces it', () => {
    const { m, pay } = payday(0, { winner: 1, florins: 1, reason: 'rooms' }, (g) => { g.s.players[0].stats.touches = 9; }, [{ kind: 'touch', have: 2 }]);
    expect(pay.after).toBe(DOOR + KINDS.touch.pay);
    expect(pay.requests[0]).toMatchObject({ from: 2, to: 5, goal: 5 });
    expect(m.requests.length).toBe(3);
    expect(m.requests.every((r) => r.have === 0)).toBe(true);
  });
  it('only counts your own stats', () => {
    const { m } = payday(0, { winner: 0, florins: 1, reason: 'rooms' }, (g) => { g.s.players[1].stats.moved = 9; }, [{ kind: 'move', have: 0 }]);
    expect(m.requests[0]).toEqual({ kind: 'move', have: 0 });
  });
});

describe('museum', () => {
  const won = { winner: 0, florins: 1, reason: 'rooms' } as Result;
  /** Play a match to the end, without anything else that pays. */
  function match(m: ReturnType<typeof newMuseum>, wins = {}) {
    const g = Game.create({ seed: 4, decks: [deck, deck] });
    m.requests = [];
    return settle(m, 0, g.s, won, 0, deck, g.totals(), wins, half);
  }
  it('auctions eight different paintings that aren’t on your walls', () => {
    const m = newMuseum(); m.show = COLLECTION.slice(0, 3).map((c) => ({ id: c.id, left: 2 }));
    for (let i = 0; i < 40; i++) { restock(m, true); expect(new Set(m.lots).size).toBe(LOTS); expect(m.lots.some((id) => m.show.some((x) => x.id === id))).toBe(false); }
  });
  it('sells the painting you’ve won with least at half price, and only that one', () => {
    const m = newMuseum(), wins = Object.fromEntries(COLLECTION.map((c, i) => [c.id, 1 + (i % 7)]));
    for (let i = 0; i < 40; i++) {
      restock(m, true, wins);
      expect(wins[m.sale]).toBe(Math.min(...m.lots.map((id) => wins[id])));
      for (const id of m.lots) expect(asking(m, id)).toBe(id === m.sale ? Math.ceil(price(id) / 2) : price(id));
    }
    hang(m, m.sale, 99); expect(m.sale, 'one bargain a night').toBe(''); restock(m, false, wins); expect(m.sale).toBe(''); expect(m.lots).toHaveLength(LOTS - 1);
  });
  it('hangs what you can pay for, while there’s a place', () => {
    const m = newMuseum(); restock(m, true); const [a] = m.lots.filter((id) => id !== m.sale);
    expect(hang(m, a, price(a) - 1)).toBe(0); expect(hang(m, 'nobody', 99)).toBe(0); expect(m.show).toEqual([]);
    expect(hang(m, a, price(a))).toBe(price(a)); expect(m.show).toMatchObject([{ id: a, left: STAY }]); expect(m.lots).not.toContain(a);
    while (m.show.length < WALL) hang(m, m.lots[0], 99);
    expect(hang(m, m.lots[0], 99), 'the walls are full').toBe(0);
  });
  it('takes a painting back for what it cost, until a match has been played', () => {
    const m = newMuseum(); restock(m, true); const lots = [...m.lots], sale = m.sale, dear = lots.find((id) => id !== sale)!;
    expect(giveBack(m, dear), 'never bought').toBe(0);
    const paid = [sale, dear].map((id) => hang(m, id, 99)); expect(paid).toEqual([Math.ceil(price(sale) / 2), price(dear)]);
    expect(giveBack(m, dear)).toBe(paid[1]); expect(giveBack(m, dear), 'only once').toBe(0); expect(m.sale).toBe('');
    // The bargain is a bargain again, in the place it had.
    expect(giveBack(m, sale)).toBe(paid[0]); expect(m.lots).toEqual(lots); expect(m.sale).toBe(sale); expect(m.show).toEqual([]);
    hang(m, dear, 99); const saved = JSON.parse(JSON.stringify(m)); restock(saved, false); expect(giveBack(saved, dear), 'after closing the game').toBe(price(dear));
    match(m); expect(m.show).toEqual([{ id: dear, left: STAY - 1 }]); expect(giveBack(m, dear), 'too late').toBe(0); expect(m.show).toHaveLength(1);
  });
  it('takes a painting down whenever you like, for nothing', () => {
    const m = newMuseum(); restock(m, true); const [a, b] = m.lots; hang(m, a, 99); hang(m, b, 99); match(m);
    const lots = [...m.lots]; takeDown(m, a); expect(m.show.map((x) => x.id)).toEqual([b]); expect(m.lots, 'it’s gone for good').toEqual(lots); expect(giveBack(m, a)).toBe(0);
    expect(match(m).after, 'nobody pays to see it any more').toBe(1 + DOOR + 1);
  });
  it('sells four more places, each dearer than the last, and they stay', () => {
    const m = newMuseum(); expect(PLACE_COST).toEqual([50, 100, 150, 200]);
    PLACE_COST.forEach((cost, i) => { expect(addPlace(m, cost - 1), 'not enough').toBe(0); expect(wallOf(m)).toBe(WALL + i); expect(addPlace(m, cost)).toBe(cost); expect(wallOf(m)).toBe(WALL + i + 1); });
    expect(addPlace(m, 9999), 'no more to add').toBe(0); expect(wallOf(m)).toBe(10);
    while (m.show.length < 10) { if (!m.lots.length) restock(m, true); hang(m, m.lots[0], 99); }
    restock(m, true); expect(hang(m, m.lots[0], 99), 'full').toBe(0); restock(m, false); expect(m.show).toHaveLength(10); match(m); expect(wallOf(m)).toBe(10); expect(m.show).toHaveLength(10);
  });
  it('changes the auction once after every match, for eight others', () => {
    for (let i = 0; i < 40; i++) {
      const m = newMuseum(); restock(m, true); const before = [...m.lots], mine = before[2], paid = hang(m, mine, 99);
      expect(changeLots(m, CHANGE_COST - 1), 'not enough').toBe(0); expect(changeLots(m, CHANGE_COST)).toBe(CHANGE_COST);
      expect(new Set(m.lots).size).toBe(LOTS); expect(m.lots.some((id) => before.includes(id))).toBe(false); expect(m.lots).toContain(m.sale);
      const now = [...m.lots]; expect(changeLots(m, 99), 'once').toBe(0); restock(m, false); expect(m.lots, 'also after closing the game').toEqual(now);
      expect(giveBack(m, mine), 'still refunded').toBe(paid); expect(m.lots).toEqual(now); expect(m.show).toEqual([]);
      match(m); expect(changeLots(m, 99)).toBe(CHANGE_COST);
    }
  });
  it('doesn’t deal a free auction to someone who has bought every painting in this one', () => {
    const m = newMuseum(); m.extra = 4; restock(m, true); for (const id of [...m.lots]) hang(m, id, 99);
    restock(m, false); expect(m.lots).toEqual([]); expect(changeLots(m, 99)).toBe(CHANGE_COST); expect(m.lots).toHaveLength(LOTS);
    for (const id of m.lots.slice(0, 2)) hang(m, id, 99); match(m); expect(m.lots).toHaveLength(LOTS);
  });
  it('gives cards you played with more mastery from a win, and some from a loss', () => {
    for (const [result, points, rest] of [[won, 2, 1], [{ ...won, winner: 1 }, 1, undefined], [{ ...won, winner: null }, 1, undefined]] as [Result, number, number | undefined][]) {
      const m = newMuseum(), wins: Record<string, number> = {}, g = Game.create({ seed: 4, decks: [deck, deck] }); m.show = [{ id: deck[0], left: 2 }];
      const pay = settle(m, 9, g.s, result, 0, deck, g.totals(), wins, () => 0);
      expect(pay.shown).toEqual([deck[0]]); expect(pay.farewell).toEqual([]); expect(wins[deck[0]]).toBe(points); expect(wins[deck[1]]).toBe(rest);
    }
  });
  it('gives a painting you didn’t play with one point, always, when it leaves', () => {
    const away = COLLECTION.find((c) => !deck.includes(c.id))!.id;
    for (const rnd of [() => 0, () => 0.999]) for (const result of [won, { ...won, winner: 1, florins: 0 }] as Result[]) {
      const m = newMuseum(), wins: Record<string, number> = {}, g = Game.create({ seed: 4, decks: [deck, deck] }); m.requests = []; m.show = [{ id: away, left: STAY }];
      const night = () => settle(m, 0, g.s, result, 0, deck, g.totals(), wins, rnd);
      for (let i = 1; i < STAY; i++) { expect(night().farewell).toEqual([]); expect(wins[away]).toBeUndefined(); }
      const last = night(); expect(last.farewell).toEqual([away]); expect(last.gone).toEqual([away]); expect(wins[away]).toBe(1); expect(last.promoted).toContainEqual({ id: away, level: 1 });
      expect(night().farewell).toEqual([]); expect(wins[away]).toBe(1);
    }
  });
  it('gives nothing extra to a painting you played with as it leaves, or to one you took down', () => {
    const m = newMuseum(), wins: Record<string, number> = {}, g = Game.create({ seed: 4, decks: [deck, deck] }), away = COLLECTION.find((c) => !deck.includes(c.id))!.id; m.show = [{ id: deck[0], left: 1 }, { id: away, left: 1 }];
    takeDown(m, away); const pay = settle(m, 9, g.s, won, 0, deck, g.totals(), wins); expect(pay.gone).toEqual([deck[0]]); expect(pay.farewell).toEqual([]); expect([wins[deck[0]], wins[away]]).toEqual([2, undefined]);
  });
  it('pays for every match a painting hangs through, the last one too, and then it leaves', () => {
    const m = newMuseum(); m.show = [{ id: 'sunflowers', left: STAY }, { id: 'old-shoes', left: STAY }, { id: 'milkmaid', left: 1 }];
    const sets = setPay(m.show.map((x) => x.id)); expect(sets).toBeGreaterThan(0); expect(takings(m)).toBe(3 + sets);
    const first = match(m); expect(first.after).toBe(1 + DOOR + 3 + sets); expect(first.gone).toEqual(['milkmaid']); expect(first.lines).toContainEqual(['Museum visitors', 3]);
    expect(match(m).gone).toEqual([]);
    const last = match(m); expect(last.gone).toEqual(['sunflowers', 'old-shoes']); expect(last.after, 'one painter and one archetype').toBe(1 + DOOR + 2 + 2 + 1); expect(m.show).toEqual([]);
    expect(match(m).after).toBe(1 + DOOR);
  });
  it('counts two by one painter or two of one archetype as a set', () => {
    expect(setsOf(['sunflowers', 'old-shoes']).map((x) => [x.name, x.pay])).toContainEqual(['2 by Vincent van Gogh', 2]);
    expect(setsOf(['sunflowers', 'old-shoes', 'postman']).map((x) => [x.name, x.pay])).toContainEqual(['3 by Vincent van Gogh', 4]);
    const embers = COLLECTION.filter((c) => c.tags.includes('Embers')).map((c) => c.id);
    expect(setsOf(embers.slice(0, 1))).toEqual([]); expect(setsOf(embers.slice(0, 2)).map((x) => [x.name, x.pay])).toContainEqual(['Destroy (2)', 1]); expect(setsOf(embers.slice(0, 3)).map((x) => [x.name, x.pay])).toContainEqual(['Destroy (3)', 2]);
  });
  it('never earns back even half its price by itself', () => { for (const c of COLLECTION) { expect(price(c.id)).toBe(6 + c.cost); expect(Math.ceil(price(c.id) / 2)).toBeGreaterThanOrEqual(STAY); } });
  it('costs florins to keep full, even for someone who never plays with what they hang', () => {
    // They fill every place with whatever pays best, for 600 matches, with six places or ten, and with or without a second auction.
    for (const [extra, again] of [[0, false], [0, true], [4, false], [4, true]] as const) {
    let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, m = newMuseum(); let spent = 0, earned = 0; m.extra = extra;
    for (let t = 0; t < 600; t++) {
      restock(m, true, {}, rnd); m.changed = false;
      while (m.show.length < wallOf(m) && m.lots.length) {
        const now = m.show.map((x) => x.id), worth = (id: string) => STAY * (1 + setPay([...now, id]) - setPay(now)) - asking(m, id);
        spent += hang(m, m.lots.reduce((a, b) => (worth(b) > worth(a) ? b : a)), 99);
        if (again) spent += changeLots(m, 99, {}, rnd);
      }
      earned += takings(m);
      for (const x of m.show) x.left--;
    }
    expect(earned, `${extra} more places`).toBeLessThan(spent * 0.8); expect(earned).toBeGreaterThan(spent * 0.4);
    }
  }, 20_000);
  it('gives back what old collections cost, varnish too, and keeps their frames open', () => {
    const old = { ...newMuseum(), lots: ['reaper'], owned: { milkmaid: { varnish: true }, saturn: {}, magpie: { frame: 'ebony' }, nobody: {} } }, wins: Record<string, number> = { milkmaid: 15, saturn: 4 }, looks = {};
    const paid = (id: string) => 2 + CARDS[id].cost;
    expect(closeCollection(old, looks, wins)).toBe(3 * paid('milkmaid') + paid('saturn') + paid('magpie'));
    expect('owned' in old).toBe(false); expect(old.lots).toEqual([]); expect(wins).toEqual({ milkmaid: 15, saturn: 4, magpie: 1 });
    expect(looks).toEqual({ milkmaid: { finish: 'varnish' }, magpie: { border: 'ebony' } });
    expect(closeCollection(old, looks, wins), 'only once').toBe(0);
  });
});
