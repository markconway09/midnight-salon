import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Load the game's memory afresh, with this in the browser's storage. */
async function load(saved: object | null) {
  const listen = { addEventListener: () => {}, removeEventListener: () => {} }, kept = new Map(saved ? [['midnight-salon', JSON.stringify(saved)]] : []);
  Object.assign(globalThis, listen, { localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } } });
  vi.resetModules();
  const m = await import('../src/ui/store');
  return { ...m, kept: () => JSON.parse(kept.get('midnight-salon')!) };
}
beforeEach(() => { vi.restoreAllMocks(); });

describe('what the game remembers', () => {
  it('begins with the tutorial and one deck', async () => {
    const { store, dealDeck, openDecks } = await load(null);
    expect(store.onboarding).toEqual({ tutorial: true, step: 0, next: 'Crowd', met: [] }); expect(store.decks).toEqual([]);
    expect(openDecks().map((d) => d.id)).toEqual(['crowd']); expect(dealDeck().id).toBe('crowd');
    // Even a random deck is one that’s open.
    store.deck = 'random'; expect([dealDeck().id, dealDeck().id]).toEqual(['crowd', 'crowd']);
    store.deck = 'gamblers'; expect(dealDeck().id).toBe('crowd');
  });
  it('leaves everything open for whoever played before there was an onboarding', async () => {
    const { store, openDecks, dealDeck, save, kept } = await load({ decks: [], deck: 'embers', fancy: true, record: { won: 3, lost: 1, drawn: 0, florins: 20 } });
    expect(store.onboarding).toBeNull(); expect(openDecks().length).toBeGreaterThan(60); expect(dealDeck().id).toBe('embers'); expect(store.record.won).toBe(3);
    // Archetypes used to have other names too. The option is gone, and so is what was saved for it.
    expect('fancy' in store).toBe(false); save(); const later = await load(kept()); expect(later.store.onboarding).toBeNull();
  });
  it('brings over a museum from before it was a place of its own, once', async () => {
    const show = [{ id: 'sunflowers', left: 2 }, { id: 'milkmaid', left: 1 }], { store, save, kept } = await load({ record: { won: 30, lost: 1, drawn: 0, florins: 70 }, museum: { show, lots: ['reaper'], sale: '', extra: 2 }, wins: { saturn: 16, magpie: 16 }, looks: { saturn: { border: 'serpent' }, magpie: { border: 'shining', finish: 'varnish' } } });
    expect(store.museum.up).toMatchObject([{ id: 'sunflowers' }]); expect(store.museum.depot).toMatchObject([{ id: 'milkmaid' }]); expect(store.museum.lots).toEqual([]); expect(store.record.florins).toBe(70 + 50 + 100);
    expect(store.looks).toEqual({ saturn: { border: 'serpent' }, magpie: { border: 'shining', finish: 'varnish' } }); expect(store.bought).toEqual({ saturn: ['serpent'] }); expect(store.opened.magpie).toEqual(['sepia', 'bw', 'moonlit', 'varnish']);
    // Only the first time: after that, what hasn't been bought isn't kept, and nothing is paid back again.
    store.looks.magpie = { border: 'fire' }; save(); const later = await load(kept()); expect(later.store.looks).toEqual({ saturn: { border: 'serpent' } }); expect(later.store.record.florins).toBe(220); expect(later.store.museum.depot).toHaveLength(1);
  });
  it('pays back the Cosmos border for each card that had bought it, once, and leaves every other look', async () => {
    const wins = { saturn: 15, magpie: 15, milkmaid: 15 }, { store, save, kept } = await load({ record: { won: 30, lost: 1, drawn: 0, florins: 7 }, museum: {}, wins, bought: { saturn: ['cosmos', 'fire'], magpie: ['cosmos'], milkmaid: ['dragon'] }, looks: { saturn: { border: 'cosmos', effect: 'petals' }, magpie: { border: 'cosmos' }, milkmaid: { border: 'dragon' } } });
    expect(store.record.florins).toBe(47); expect(store.bought).toEqual({ saturn: ['fire'], milkmaid: ['dragon'] }); expect(store.looks).toEqual({ saturn: { effect: 'petals' }, milkmaid: { border: 'dragon' } });
    save(); expect((await load(kept())).store.record.florins).toBe(47);
  });
  it('goes on where a new player left off', async () => {
    const { store, openDecks, dealDeck } = await load({ deck: 'nocturne', onboarding: { tutorial: false, step: 2, met: ['Crowd', 'Fixtures'] } });
    expect(store.onboarding).toEqual({ tutorial: false, step: 2, next: 'Nocturne', met: ['Crowd', 'Fixtures'] }); expect(dealDeck().id).toBe('nocturne');
    const ids = openDecks().map((d) => d.id); expect(ids).toEqual(expect.arrayContaining(['crowd', 'fixtures', 'nocturne', 'standing-room'])); expect(ids).not.toContain('echo');
    store.deck = 'random'; for (let i = 0; i < 40; i++) expect(ids).toContain(dealDeck().id);
  });
});
