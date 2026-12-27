import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/engine/cards';
import { ARCHETYPES, STARTER_DECKS } from '../src/engine/decks';
import { botDraft, CHOICES, choose, chooseRule, type Draft, drafted, fit, GOAL, leanings, LIVES, newDraft, offer, record, restore, ROUNDS, ruling, TOP } from '../src/engine/draft';
import { Game } from '../src/engine/game';
import { HOUSE } from '../src/engine/house';
import { DECK_SIZE } from '../src/engine/types';

const seeded = (n: number) => () => { n = (n * 1103515245 + 12345) & 0x7fffffff; return n / 0x7fffffff; };
const suits = (id: string, cost: number) => (cost === TOP ? CARDS[id].cost >= cost : CARDS[id].cost === cost);
function whole(seed: number, pick = (d: Draft) => d.offer[0]): Draft {
  const rnd = seeded(seed), d = newDraft(rnd);
  chooseRule(d, d.rules![0]);
  while (!drafted(d)) expect(choose(d, pick(d), rnd)).toBe(true);
  return d;
}

describe('draft', () => {
  it('has a round for every card in a deck', () => expect(ROUNDS.length).toBe(DECK_SIZE));
  it('always offers three different new cards of the round’s cost, and never two Sketches', () => {
    for (let seed = 1; seed < 60; seed++) {
      const rnd = seeded(seed), picks: string[] = [];
      for (const cost of ROUNDS) {
        const three = offer(picks, rnd);
        expect(new Set(three).size).toBe(CHOICES);
        for (const id of three) { expect(suits(id, cost), `${id} for ${cost}`).toBe(true); expect(picks).not.toContain(id); expect(CARDS[id].token).toBeFalsy(); }
        expect(three.filter((id) => CARDS[id].sketch).length).toBeLessThan(2);
        picks.push(three[seed % 3]);
      }
    }
  });
  it('ends in a legal deck', () => {
    for (let seed = 1; seed < 30; seed++) for (const cards of [whole(seed).picks, botDraft(seeded(seed))]) {
      expect(new Set(cards).size).toBe(DECK_SIZE);
      expect(() => Game.create({ seed, decks: [cards, STARTER_DECKS[0].cards] })).not.toThrow();
    }
  });
  it('leans towards what you pick, so a strategy can come together', () => {
    let drafts = 0, focused = 0;
    for (let seed = 1; seed < 80; seed++) {
      const d = whole(seed, (x) => x.offer.reduce((a, b) => (fit(CARDS[b], x.picks) > fit(CARDS[a], x.picks) ? b : a)));
      drafts++; if (leanings(d.picks)[0][1] >= 5) focused++;
    }
    expect(focused / drafts).toBeGreaterThan(0.85);
  });
  it('can’t take a card that isn’t offered, or a thirteenth one', () => {
    const d = newDraft(seeded(3)); chooseRule(d, d.rules![1]);
    const other = Object.keys(CARDS).find((id) => !d.offer.includes(id))!;
    expect(choose(d, other)).toBe(false); expect(d.picks).toEqual([]);
    const done = whole(4); expect(done.offer).toEqual([]); expect(choose(done, 'milkmaid')).toBe(false);
  });
  it('counts wins and losses, and closes on the last candle', () => {
    const d = whole(5);
    expect(record(d, true)).toBe(false); expect(record(d, null)).toBe(false);
    for (let i = 1; i <= LIVES; i++) expect(record(d, false)).toBe(i === LIVES);
    expect([d.wins, d.losses]).toEqual([1, LIVES]);
  });
  it('ends with a prize after enough wins', () => {
    const d = whole(9); record(d, false);
    for (let i = 1; i <= GOAL; i++) expect(record(d, true)).toBe(i === GOAL);
    expect([d.wins, d.losses]).toEqual([GOAL, 1]);
  });
  it('wants a house rule before the first pick, and only one of the three on offer', () => {
    for (let seed = 1; seed < 40; seed++) {
      const d = newDraft(seeded(seed));
      expect(new Set(d.rules).size).toBe(CHOICES); expect(d.rules!.every((id) => HOUSE[id])).toBe(true); expect(ruling(d)).toBe(true);
      expect(choose(d, d.offer[0])).toBe(false);
      expect(chooseRule(d, Object.keys(HOUSE).find((id) => !d.rules!.includes(id))!)).toBe(false);
      expect(chooseRule(d, d.rules![2])).toBe(true); expect(chooseRule(d, d.rules![0])).toBe(false);
      expect(d.house).toBe(d.rules![2]); expect(choose(d, d.offer[0])).toBe(true);
    }
  });
  it('carries on with a draft from before house rules, without one', () => {
    const { rules: _, house: __, ...old } = whole(10), back = restore(JSON.parse(JSON.stringify({ ...old, wins: 2 })))!;
    expect(ruling(back)).toBe(false); expect(back.house).toBeUndefined(); expect(back.wins).toBe(2); expect(record(back, true)).toBe(false);
    // One that was only looked at was never entered, so nothing is owed for it.
    const { rules: ___, house: ____, ...idle } = newDraft(seeded(2));
    expect(restore(idle)).toBeNull(); expect(restore(newDraft(seeded(2)))).not.toBeNull();
  });
  it('comes back from a save with the same offer, and drops one with cards that no longer exist', () => {
    const d = newDraft(seeded(6)); chooseRule(d, d.rules![2]); choose(d, d.offer[1], seeded(7));
    const back = restore(JSON.parse(JSON.stringify(d)))!;
    expect(back).toEqual(d);
    expect(restore({ ...d, picks: ['gone-card'] })).toBeNull(); expect(restore(null)).toBeNull();
    expect(restore({ ...d, offer: ['gone-card', 'milkmaid', 'fifer'] })!.offer.every((id) => CARDS[id])).toBe(true);
  });
  it('names real strategies', () => { for (const [t] of leanings(whole(8).picks)) expect(ARCHETYPES[t]).toBeDefined(); });
});
