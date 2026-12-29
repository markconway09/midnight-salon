import { describe, expect, it } from 'vitest';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import type { Result } from '../src/engine/types';
import { CARDS } from '../src/engine/cards';
import { FAMOUS, type Lot } from '../src/ui/idle';
import { closeCollection, DOOR, FLORENTINE, type Foe, KINDS, newMuseum, openWalls, restock, settle, tidyMuseum } from '../src/ui/meta';

const deck = STARTER_DECKS[0].cards;
const half = () => 0.5, foe = (more: Partial<Foe> = {}): Foe => ({ name: 'Edvard Munch', lots: [], ...more });
function payday(purse: number, result: Result, edit: (g: Game) => void = () => {}, requests = [{ kind: 'win', have: 0 }]) {
  const g = Game.create({ seed: 4, decks: [deck, deck] }), m = newMuseum();
  m.requests = requests;
  edit(g);
  return { m, pay: settle(m, purse, g.s, result, 0, deck, g.totals(), foe(), {}, Date.now(), half) };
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
    const g = Game.create({ seed: 4, decks: [deck, deck] }), m = newMuseum(); open(g); m.requests = [];
    settle(m, 0, g.s, { winner: 0, florins: 1, reason: 'retreat' }, 0, deck, g.totals(), foe(), wins, Date.now(), half); expect(wins[deck[0]]).toBe(2);
    g.s.rooms[1].open = false; expect(settle(m, 0, g.s, { winner: 0, florins: 1, reason: 'retreat' }, 0, deck, g.totals(), foe(), wins, Date.now(), half).market).toBe(null);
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
  const won = { winner: 0, florins: 1, reason: 'rooms' } as Result, lots: Lot[] = [{ id: 'milkmaid', power: 3, beat: true }];
  /** Play a match to the end, without anything else that pays. */
  function match(m: ReturnType<typeof newMuseum>, result = won, more: Partial<Foe> = {}) {
    const g = Game.create({ seed: 4, decks: [deck, deck] });
    m.requests = [];
    return settle(m, 0, g.s, result, 0, deck, g.totals(), foe(more), {}, Date.now(), half);
  }
  it('auctions what your last opponent played, and only that', () => {
    const m = newMuseum(); match(m, won, { lots }); expect(m).toMatchObject({ lots, from: 'Edvard Munch', sold: '' });
    m.sold = 'milkmaid'; match(m, { ...won, winner: 1 }); expect(m).toMatchObject({ lots: [], sold: '' });
  });
  it('hears about a win, and ticks a rival off once', () => {
    const m = newMuseum(); expect(match(m, { ...won, winner: 1 }, { rival: 'echo' }).cheer).toBeNull(); expect(m.beaten).toEqual([]);
    expect(match(m, won, { rival: 'echo' }).cheer).toMatchObject({ beaten: 'echo' }); expect(match(m, won, { rival: 'echo' }).cheer).toMatchObject({ beaten: '' }); expect(m.beaten).toEqual(['echo']); expect(m.double).toBeGreaterThan(Date.now()); expect(FAMOUS).toBe(2);
  });
  it('pays more for a win in Florence, and visitors never pay florins', () => { const m = newMuseum(); expect(match(m).after).toBe(1 + DOOR); m.city = 3; expect(match(m).after).toBe(1 + DOOR + FLORENTINE); });
  it('always has three different requests', () => { const m = newMuseum(); for (let i = 0; i < 40; i++) { m.requests = []; restock(m); expect(new Set(m.requests.map((r) => r.kind)).size).toBe(3); } });
  it('brings over a wall from before, and pays back the extra places', () => {
    const m = { ...newMuseum(), show: [{ id: 'sunflowers', left: 2 }, { id: 'milkmaid', left: 1 }, { id: 'nobody', left: 1 }], lots: ['reaper'] as unknown as Lot[], sale: 'reaper', extra: 2, changed: true };
    expect(openWalls(m)).toBe(150); expect('show' in m || 'sale' in m || 'extra' in m || 'changed' in m).toBe(false); expect(m.lots).toEqual([]);
    expect(m.up).toMatchObject([{ id: 'sunflowers', power: CARDS.sunflowers.power, fixed: 0 }]); expect(m.depot).toMatchObject([{ id: 'milkmaid' }]); expect(openWalls(m), 'only once').toBe(0);
  });
  it('leaves out what this version doesn’t know', () => {
    const m = newMuseum(), p = { id: 'milkmaid', power: 3, use: [], fixed: 2, since: 0 }, opened = {}; m.up = [{ ...p }, { ...p, id: 'gone' }, { ...p }]; m.door = ['gone', 'echo']; m.beaten = ['echo', 'echo'];
    tidyMuseum(m, opened); expect(m.up).toMatchObject([{ id: 'milkmaid', use: [CARDS.milkmaid.tags[0]] }, null, null]); expect(m.door).toEqual(['echo']); expect(m.beaten).toEqual(['echo']); expect(opened).toEqual({ milkmaid: ['sepia', 'bw'] });
  });
  it('gives back what old collections cost, varnish too, and keeps their frames open', () => {
    const old = { ...newMuseum(), lots: ['reaper'] as unknown as Lot[], owned: { milkmaid: { varnish: true }, saturn: {}, magpie: { frame: 'ebony' }, nobody: {} } }, wins: Record<string, number> = { milkmaid: 15, saturn: 4 }, looks = {}, opened = {};
    const paid = (id: string) => 2 + CARDS[id].cost;
    expect(closeCollection(old, looks, wins, opened)).toBe(3 * paid('milkmaid') + paid('saturn') + paid('magpie'));
    expect('owned' in old).toBe(false); expect(old.lots).toEqual([]); expect(wins).toEqual({ milkmaid: 15, saturn: 4, magpie: 1 });
    expect(looks).toEqual({ magpie: { border: 'ebony' } }); expect(opened).toEqual({ milkmaid: ['varnish'] });
    expect(closeCollection(old, looks, wins, opened), 'only once').toBe(0);
  });
});
