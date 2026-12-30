import { describe, expect, it } from 'vitest';
import { CARDS, printedOn } from '../src/engine/cards';
import { ARCHETYPES, STARTER_DECKS } from '../src/engine/decks';
import { boostOf, boostsOf, botDraft, botGifts, CHOICES, choose, chooseRule, costOf, COSTS, type Draft, drafted, enhance, enhanced, ENHANCEMENTS, enhancing, fit, GOAL, leanings, LIVES, missing, newDraft, numbersIn, offer, PER_CARD, record, restore, ROUNDS, ruling, takes } from '../src/engine/draft';
import { Game } from '../src/engine/game';
import { HOUSE } from '../src/engine/house';
import { existsSync } from 'node:fs';
import { DECK_SIZE } from '../src/engine/types';

const seeded = (n: number) => () => { n = (n * 1103515245 + 12345) & 0x7fffffff; return n / 0x7fffffff; };
function whole(seed: number, pick = (d: Draft) => d.offer[0]): Draft {
  const rnd = seeded(seed), d = newDraft(rnd);
  chooseRule(d, d.rules![0]);
  while (!drafted(d)) expect(choose(d, pick(d), rnd)).toBe(true);
  return d;
}

describe('draft', () => {
  it('has a round for every card in a deck', () => expect(ROUNDS).toBe(DECK_SIZE));
  it('always offers three different new cards, and never two Sketches', () => {
    for (let seed = 1; seed < 60; seed++) {
      const rnd = seeded(seed), picks: string[] = [];
      while (picks.length < ROUNDS) {
        const three = offer(picks, rnd);
        expect(new Set(three).size).toBe(CHOICES);
        for (const id of three) { expect(picks).not.toContain(id); expect(CARDS[id].token).toBeFalsy(); }
        expect(three.filter((id) => CARDS[id].sketch).length).toBeLessThan(2);
        picks.push(three[seed % 3]);
      }
    }
  });
  it('mixes the Costs, and always has a card for a Cost the deck is missing', () => {
    let offers = 0, mixed = 0, spare = 0, late = 0;
    const seen = new Map<number, number>();
    for (let seed = 1; seed < 200; seed++) {
      const rnd = seeded(seed), picks: string[] = [];
      while (picks.length < ROUNDS) {
        const three = offer(picks, rnd), costs = three.map((id) => costOf(CARDS[id])), gaps = missing(picks);
        offers++; if (new Set(costs).size > 1) mixed++;
        for (const c of costs) seen.set(c, (seen.get(c) ?? 0) + 1);
        if (picks.length && gaps.length) {
          expect(costs.some((c) => gaps.includes(c)), `${picks} then ${three}`).toBe(true);
          // Only one of the three is there for the gap. With few gaps left the other two hardly ever fill one.
          if (gaps.length === 1) { late++; spare += costs.filter((c) => gaps.includes(c)).length - 1; }
        }
        picks.push(three[seed % 3]);
      }
    }
    expect(mixed / offers).toBeGreaterThan(0.9); expect([...seen.keys()].sort()).toEqual(COSTS);
    expect(spare / late).toBeLessThan(0.5);
  });
  it('gives bots a deck they can play from the first hours on', () => {
    let cheap = 0, dear = 0; const n = 60;
    for (let seed = 1; seed <= n; seed++) { const costs = botDraft(seeded(seed)).map((id) => costOf(CARDS[id])); cheap += costs.filter((c) => c < 3).length; dear += costs.filter((c) => c > 4).length; }
    expect(cheap / n).toBeGreaterThan(3.5); expect(dear / n).toBeLessThan(3.5);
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
  it('has a card to enhance after every match that isn’t the last, however it went', () => {
    for (let seed = 1; seed < 60; seed++) for (const won of [true, false, null]) {
      const rnd = seeded(seed), d = whole(seed);
      expect(enhancing(d)).toBe(false); record(d, won, rnd); expect(enhancing(d)).toBe(true);
      const all = d.gifts!.map((id) => ENHANCEMENTS[id]);
      expect(new Set(all).size).toBe(CHOICES); expect(all.some((e) => e.cost < 0 || e.id === 'small-study')).toBe(true); expect(all.some((e) => e.power > 0 || e.id === 'altarpiece')).toBe(true);
      for (const e of all) expect(d.picks.some((id) => takes(d.boosts, id, e.id)), e.id).toBe(true);
    }
    const last = whole(3); for (let i = 0; i < LIVES; i++) record(last, false); expect(enhancing(last)).toBe(false);
  });
  it('gives one enhancement to one card, which has it in every match from then on', () => {
    const d = whole(12); record(d, true); d.gifts = ['varnish', 'light-frame', 'travel-case'];
    const [id] = d.picks.filter((x) => takes({}, x, 'varnish') && takes({}, x, 'light-frame')), other = Object.keys(ENHANCEMENTS).find((x) => !d.gifts!.includes(x))!;
    expect(enhance(d, other, id)).toBe(false); expect(enhance(d, 'varnish', 'nobody')).toBe(false);
    expect(enhance(d, 'varnish', id)).toBe(true); expect(enhancing(d)).toBe(false); expect(enhance(d, 'light-frame', id)).toBe(false);
    record(d, false); d.gifts = ['light-frame']; expect(enhance(d, 'light-frame', id)).toBe(true);
    expect(d.boosts).toEqual({ [id]: ['varnish', 'light-frame'] }); expect(boostOf(d.boosts, id)).toEqual({ cost: -1, power: 2 }); expect(enhanced(d.boosts)).toEqual([PER_CARD, 0]);
    // Twice is enough for one card.
    record(d, null); d.gifts = ['varnish']; expect(enhance(d, 'varnish', id)).toBe(false);
    expect(restore(JSON.parse(JSON.stringify(d)))).toEqual(d);
    expect(restore({ ...d, gifts: ['gone'], boosts: { [id]: ['gone'] } })).toMatchObject({ boosts: {} });
    const g = Game.create({ seed: 4, decks: [d.picks, STARTER_DECKS[0].cards], boosts: [boostsOf(d.boosts), {}] });
    const all = [...g.player(0).deck, ...g.player(0).hand], c = all.find((x) => x.def === id)!;
    expect([c.cost + c.costMod, g.raw(c)]).toEqual([CARDS[id].cost - 1, CARDS[id].power + 2]); expect(c.gift).toBe(2);
    for (const x of [...all, ...g.player(1).deck, ...g.player(1).hand]) if (x !== c) expect([x.costMod, x.mod], x.def).toEqual([0, 0]);
  });
  it('can paint over a card’s numbers, 2 and 2 or 6 and 12, and whatever comes later counts from there', () => {
    expect(ENHANCEMENTS['small-study'].sets).toEqual([2, 2]); expect(ENHANCEMENTS.altarpiece.sets).toEqual([6, 12]); expect(ENHANCEMENTS['gold-leaf']).toBeUndefined();
    const at = (...x: string[]) => numbersIn({ lacemaker: x }, 'lacemaker'), { cost, power } = CARDS.lacemaker;
    expect([at('varnish'), at('altarpiece'), at('small-study'), at('varnish', 'altarpiece'), at('altarpiece', 'varnish'), at('altarpiece', 'travel-case')]).toEqual([[cost, power + 2], [6, 12], [2, 2], [6, 12], [6, 14], [4, 10]]);
    // Not when it would change nothing, not for a Sketch, and not for a card that rolls its own numbers.
    expect(takes({ lacemaker: ['small-study'] }, 'lacemaker', 'small-study')).toBe(false); expect(takes({}, 'piece-of-turf', 'altarpiece')).toBe(false); expect(takes({}, 'chameleon', 'small-study')).toBe(false);
    const deck = ['lacemaker', ...STARTER_DECKS[0].cards.filter((x) => x !== 'lacemaker')].slice(0, 12), g = Game.create({ seed: 4, decks: [deck, deck], boosts: [boostsOf({ lacemaker: ['altarpiece', 'varnish'] }), {}], rooms: ['quiet-town', 'rainy-street', 'lily-pond'] });
    const c = [...g.player(0).deck, ...g.player(0).hand].find((x) => x.def === 'lacemaker')!; expect([g.costOf(c), g.raw(c)]).toEqual([6, 14]);
    // They're the card's own numbers, so whatever asks what's printed on it finds these. They go when it turns into another card.
    expect(printedOn(c)).toEqual([6, 12]); expect(printedOn(g.copyOf(c, 0))).toEqual([6, 12]); g.s.rooms[0].open = true; g.arrive(0, c, 0); g.transform(c, 'pig'); expect(printedOn(c)).toEqual([CARDS.pig.cost, CARDS.pig.power]);
  });
  it('keeps something of the Gold Leaf that older drafts gave', () => {
    const d = whole(12); record(d, true); const id = d.picks.find((x) => !CARDS[x].sketch)!;
    expect(restore({ ...d, boosts: { [id]: ['gold-leaf'] } })!.boosts).toEqual({ [id]: ['varnish'] });
  });
  it('never makes a card free, or gives Power to a Sketch', () => {
    for (const e of Object.values(ENHANCEMENTS)) {
      expect(existsSync(`public/art/${e.art}.webp`), e.art).toBe(true);
      for (const c of Object.values(CARDS).filter((x) => !x.token)) if (takes({}, c.id, e.id)) {
        expect(numbersIn({ [c.id]: [e.id] }, c.id)[0], `${e.id} on ${c.id}`).toBeGreaterThan(0); if (c.sketch) expect([e.power, e.sets]).toEqual([0, undefined]);
        for (const f of Object.values(ENHANCEMENTS)) if (takes({ [c.id]: [e.id] }, c.id, f.id)) expect(numbersIn({ [c.id]: [e.id, f.id] }, c.id)[0], `${e.id} and ${f.id} on ${c.id}`).toBeGreaterThan(0);
      }
    }
  });
  it('enhances a bot’s deck as often as yours', () => {
    for (let seed = 1; seed < 80; seed++) {
      const picks = botDraft(seeded(seed)), n = seed % (GOAL + LIVES - 1), given = botGifts(picks, [n, seed % 3], seeded(seed + 7));
      expect(enhanced(given), `seed ${seed}`).toEqual([n, seed % 3]);
      for (const [id, x] of Object.entries(given)) { expect(picks).toContain(id); expect(x.length).toBeLessThanOrEqual(PER_CARD + 1); }
    }
  });
  it('names real strategies', () => { for (const [t] of leanings(whole(8).picks)) expect(ARCHETYPES[t]).toBeDefined(); });
});
