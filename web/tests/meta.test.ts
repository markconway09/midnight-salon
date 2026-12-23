import { describe, expect, it } from 'vitest';
import { COLLECTION } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import type { Result } from '../src/engine/types';
import { DOOR, KINDS, newMuseum, price, RANKS, rankOf, restock, settle } from '../src/ui/meta';

const deck = STARTER_DECKS[0].cards;
const half = () => 0.5;
function payday(purse: number, result: Result, edit: (g: Game) => void = () => {}, requests = [{ kind: 'win', have: 0 }]) {
  const g = Game.create({ seed: 4, decks: [deck, deck] }), m = newMuseum();
  m.requests = requests;
  edit(g);
  return { m, pay: settle(m, purse, g.s, result, 0, deck, g.totals(), half) };
}

describe('florins', () => {
  it('pays the stake and ticket sales for a win', () => {
    expect(payday(3, { winner: 0, florins: 4, reason: 'rooms' }).pay.after).toBe(3 + 4 + DOOR);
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
  it('offers four different paintings you don’t own, until you own them all', () => {
    const m = newMuseum();
    restock(m, true);
    expect(new Set(m.lots).size).toBe(4);
    for (const c of COLLECTION.slice(2)) m.owned[c.id] = { frame: 'silver', varnish: false };
    restock(m, true);
    expect(m.lots.slice().sort()).toEqual(COLLECTION.slice(0, 2).map((c) => c.id).sort());
  });
  it('ranks up with the number of paintings', () => {
    const m = newMuseum();
    expect(rankOf(m)).toBe(0);
    for (const c of COLLECTION.slice(0, RANKS[1].at)) m.owned[c.id] = { frame: 'silver', varnish: false };
    expect(rankOf(m)).toBe(1);
  });
  it('prices paintings between 3 and 10 florins', () => {
    for (const c of COLLECTION) { expect(price(c.id)).toBeGreaterThanOrEqual(3); expect(price(c.id)).toBeLessThanOrEqual(10); }
  });
});
