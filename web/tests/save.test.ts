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
  it('begins with the tutorial, one deck and plain archetype names', async () => {
    const { store, dealDeck, openDecks } = await load(null);
    expect(store.onboarding).toEqual({ tutorial: true, step: 0, next: 'Crowd', met: [] }); expect(store.fancy).toBe(false); expect(store.decks).toEqual([]);
    expect(openDecks().map((d) => d.id)).toEqual(['crowd']); expect(dealDeck().id).toBe('crowd');
    // Even a random deck is one that’s open.
    store.deck = 'random'; expect([dealDeck().id, dealDeck().id]).toEqual(['crowd', 'crowd']);
    store.deck = 'gamblers'; expect(dealDeck().id).toBe('crowd');
  });
  it('leaves everything open for whoever played before there was an onboarding', async () => {
    const { store, openDecks, dealDeck, save, kept } = await load({ decks: [], deck: 'embers', fancy: true, record: { won: 3, lost: 1, drawn: 0, florins: 20 } });
    expect(store.onboarding).toBeNull(); expect(store.fancy).toBe(false); expect(openDecks().length).toBeGreaterThan(60); expect(dealDeck().id).toBe('embers'); expect(store.record.won).toBe(3);
    // It's only the first time that the names are switched.
    store.fancy = true; save(); const later = await load(kept()); expect(later.store.fancy).toBe(true); expect(later.store.onboarding).toBeNull();
  });
  it('adds the new places and paid borders to a museum from before they existed', async () => {
    const show = [{ id: 'sunflowers', left: 2 }], { store, save, kept } = await load({ record: { won: 30, lost: 1, drawn: 0, florins: 70 }, museum: { show, lots: ['milkmaid'], sale: '' }, wins: { saturn: 16, magpie: 16 }, looks: { saturn: { border: 'serpent' }, magpie: { border: 'shining' } } });
    expect(store.museum).toMatchObject({ show, lots: ['milkmaid'], extra: 0, changed: false }); expect(store.looks).toEqual({ saturn: { border: 'serpent' }, magpie: { border: 'shining' } }); expect(store.bought).toEqual({ saturn: ['serpent'] }); expect(store.record.florins).toBe(70);
    // Only the first time: after that, what hasn't been bought isn't kept.
    store.museum.extra = 2; store.looks.magpie = { border: 'fire' }; save(); const later = await load(kept()); expect(later.store.looks).toEqual({ saturn: { border: 'serpent' } }); expect(later.store.bought).toEqual({ saturn: ['serpent'] }); expect(later.store.museum.extra).toBe(2);
  });
  it('goes on where a new player left off', async () => {
    const { store, openDecks, dealDeck } = await load({ deck: 'nocturne', fancy: false, onboarding: { tutorial: false, step: 2, met: ['Crowd', 'Fixtures'] } });
    expect(store.onboarding).toEqual({ tutorial: false, step: 2, next: 'Nocturne', met: ['Crowd', 'Fixtures'] }); expect(dealDeck().id).toBe('nocturne');
    const ids = openDecks().map((d) => d.id); expect(ids).toEqual(expect.arrayContaining(['crowd', 'fixtures', 'nocturne', 'standing-room'])); expect(ids).not.toContain('echo');
    store.deck = 'random'; for (let i = 0; i < 40; i++) expect(ids).toContain(dealDeck().id);
  });
});
