import { describe, expect, it } from 'vitest';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import type { Side } from '../src/engine/types';
import { playOut } from './play';

const deck = STARTER_DECKS[0].cards;
/** A match in rooms that do nothing, with these Powers hung on each side. The cards have no abilities. */
function wall(seed: number, powers: [number, number][]): Game {
  const g = Game.create({ seed, decks: [deck, deck], rooms: ['quiet-town', 'quiet-town', 'quiet-town'] });
  powers.forEach((both, room) => both.forEach((n, side) => { if (n) g.summon(side as Side, 'goose', room)!.base = n; }));
  return g;
}
const next = (g: Game): Side => { g.resolve([[], []]); return g.s.first; };
const seeds = Array.from({ length: 60 }, (_, i) => 100 + i);

describe('who reveals first', () => {
  it('is whoever is winning more rooms, however much Power the other one has', () => {
    for (const s of seeds) { expect(next(wall(s, [[1, 0], [1, 0], [0, 50]]))).toBe(0); expect(next(wall(s, [[0, 1], [0, 1], [50, 0]]))).toBe(1); }
  });
  it('is whoever has more Power in total when the rooms are level', () => {
    for (const s of seeds) { expect(next(wall(s, [[9, 0], [0, 4], [2, 2]]))).toBe(0); expect(next(wall(s, [[3, 0], [0, 4], [0, 0]]))).toBe(1); }
  });
  it('is up to chance when that’s level too, whoever it was the hour before', () => {
    for (const was of [0, 1] as Side[]) {
      const zeros = seeds.filter((s) => { const g = wall(s, [[4, 0], [0, 4]]); g.s.first = was; return next(g) === 0; }).length;
      expect(zeros).toBeGreaterThan(15); expect(zeros).toBeLessThan(45);
    }
  });
  it('goes by the table you see while you plan, with everything the start of the hour did to it', () => {
    let hours = 0;
    const check = (g: Game) => { if (g.s.result) return; const lead = g.leader(); if (lead !== null) { hours++; expect(g.s.first, `hour ${g.s.hour}`).toBe(lead); } };
    // Scheherazade, the Golden Castle, rooms that change Power: whatever happens before you plan counts.
    for (const [i, room] of ['snowy-pass', 'northern-lights', 'moonlit-river', 'sunday-island', 'smoking-summit', 'titans-goblet', 'field-of-crows'].entries())
      playOut(40 + i, [STARTER_DECKS[i * 3].cards, STARTER_DECKS[i * 5 + 1].cards], 'visitor', { rooms: ['quiet-town', room, 'architects-dream'], check });
    expect(hours).toBeGreaterThan(20);
    // Two cards wait in a room that is still dark. When it opens, whoever has just one there takes the lead.
    const g = Game.create({ seed: 5, decks: [deck, deck], rooms: ['quiet-town', 'moonlit-river', 'quiet-town'] });
    g.summon(0, 'goose', 1)!.base = 2; g.summon(0, 'goose', 1)!.base = 2; g.summon(1, 'goose', 1)!.base = 1;
    expect(g.leader()).toBe(0); expect(next(g)).toBe(1);
  });
  it('is told to the screen before you plan', () => {
    for (const s of seeds.slice(0, 20)) for (const powers of [[[3, 3]], [[1, 5]], []] as [number, number][][]) {
      const g = wall(s, powers); g.recording = true; next(g);
      expect(g.takeEvents().at(-1)!.snap.first).toBe(g.s.first);
    }
  });
});
