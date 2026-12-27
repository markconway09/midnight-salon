import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { type Archetype } from '../src/engine/types';
import { isOpen, keyTo, leadOf, LESSONS, meet, newOnboarding, PATH, readOnboarding, SHOWN, winWith } from '../src/ui/path';
import { TAGS } from '../src/ui/tags';

const deck = (id: string) => STARTER_DECKS.find((d) => d.id === id)!;
const open = (o: ReturnType<typeof newOnboarding>) => STARTER_DECKS.filter((d) => isOpen(o, d)).map((d) => d.id);

describe('opening the decks', () => {
  it('knows every archetype once, each with a deck of its own that has no other', () => {
    expect(PATH.map(([t]) => t).sort()).toEqual([...TAGS].sort());
    for (const [tag, id] of PATH) expect(deck(id).tags, id).toEqual([tag]);
  });
  it('starts with one deck, and a win with it opens the rest of its archetype and one of the next', () => {
    const o = newOnboarding(); expect(open(o)).toEqual(['crowd']); expect(leadOf(o).id).toBe('crowd');
    const got = winWith(o, 'crowd')!;
    expect(got.tag).toBe('Crowd'); expect(got.next).toEqual({ deck: deck('fixtures'), tag: 'Fixtures' });
    expect(got.decks.map((d) => d.id).sort()).toEqual(STARTER_DECKS.filter((d) => d.tags.includes('Crowd') && d.id !== 'crowd').map((d) => d.id).sort());
    expect(open(o).sort()).toEqual(['crowd', 'fixtures', ...got.decks.map((d) => d.id)].sort());
  });
  it('doesn’t move on for a win with any other deck', () => {
    const o = newOnboarding(); winWith(o, 'crowd');
    for (const id of ['crowd', 'standing-room', 'embers', 'my-own']) expect(winWith(o, id)).toBeNull();
    expect(o.step).toBe(1);
  });
  it('ends with every deck open, having named each of them exactly once', () => {
    const o = newOnboarding(), named = ['crowd'];
    for (let i = 0; i < PATH.length; i++) {
      if (i) expect(STARTER_DECKS.some((d) => !isOpen(o, d)) || i === PATH.length - 1).toBe(true);
      const got = winWith(o, leadOf(o).id)!;
      named.push(...got.decks.map((d) => d.id), ...(got.next && !named.includes(got.next.deck.id) ? [got.next.deck.id] : []));
      expect(!got.next).toBe(i === PATH.length - 1);
    }
    expect(named.slice().sort()).toEqual(STARTER_DECKS.map((d) => d.id).sort());
    for (const d of STARTER_DECKS) expect(isOpen(null, d)).toBe(true);
  });
  it('says truthfully which win opens a deck', () => {
    for (const d of STARTER_DECKS) {
      if (d.id === 'crowd') continue;
      const o = newOnboarding(), { deck: key, tag } = keyTo(d);
      while (leadOf(o).id !== key.id) { expect(isOpen(o, d), d.id).toBe(false); winWith(o, leadOf(o).id); }
      expect(isOpen(o, d), d.id).toBe(false); expect(winWith(o, key.id)!.tag).toBe(tag); expect(isOpen(o, d), d.id).toBe(true);
    }
  });
  it('explains each archetype once, and both of a deck that has two', () => {
    const o = newOnboarding(), two = STARTER_DECKS.find((d) => d.tags.length === 2)!;
    expect(meet(o, two)).toEqual(two.tags); expect(meet(o, two)).toEqual([]); expect(meet(o, { ...two, tags: [two.tags[1], 'Echo' as Archetype] })).toEqual(two.tags[1] === 'Echo' ? [] : ['Echo']);
  });
  it('has something to say and four real cards to show for every archetype', () => {
    for (const tag of TAGS) {
      expect(LESSONS()[tag].length, tag).toBeGreaterThan(100); expect(new Set(SHOWN[tag]).size, tag).toBe(4);
      for (const id of SHOWN[tag]) { expect(CARDS[id], id).toBeTruthy(); expect(STARTER_DECKS.some((d) => d.tags.includes(tag) && d.cards.includes(id)), `${tag}: ${id}`).toBe(true); }
    }
  });
  it('reads a saved state, and mends a broken one', () => {
    expect(readOnboarding(null)).toBeNull(); expect(readOnboarding(undefined)).toBeNull();
    expect(readOnboarding({ tutorial: false, step: 3, met: ['Crowd', 'Nonsense'] })).toEqual({ tutorial: false, step: 3, next: 'Echo', met: ['Crowd'] });
    expect(readOnboarding({ tutorial: false, step: -2 })).toEqual({ ...newOnboarding(), tutorial: false });
    expect(readOnboarding({ tutorial: false, step: PATH.length, met: [] })).toBeNull();
    expect(readOnboarding({ tutorial: false, step: 4, next: 'Nonsense', met: [] })).toEqual({ ...newOnboarding(), tutorial: false });
  });
  it('comes back to the same archetype after any number of wins', () => {
    const o = newOnboarding();
    while (winWith(o, leadOf(o).id)?.next) expect(readOnboarding(JSON.parse(JSON.stringify(o)))).toEqual(o);
    expect(o.step).toBe(PATH.length);
  });
  it('keeps everybody’s place now that Revenants and Sanguine have joined the path', () => {
    // Saved before they were there, when only the number was kept.
    const before = PATH.filter(([t]) => t !== 'Revenants' && t !== 'Sanguine');
    expect(PATH.length - before.length).toBe(2);
    before.forEach(([tag, id], step) => {
      const o = readOnboarding({ tutorial: false, step, met: [] })!, was = [...before.slice(0, step + 1).map(([, d]) => d), ...STARTER_DECKS.filter((d) => before.slice(0, step).some(([t]) => d.tags.includes(t))).map((d) => d.id)];
      expect(o.next).toBe(tag); expect(leadOf(o).id).toBe(id);
      expect(was.filter((d) => !open(o).includes(d)), tag).toEqual([]);
    });
    expect(readOnboarding({ tutorial: false, step: before.length, met: [] })).toBeNull();
    // Whoever hadn't got that far yet meets them after Vanitas.
    const o = readOnboarding({ tutorial: false, step: 9, met: [] })!;
    expect(winWith(o, 'vanitas')!.next).toEqual({ deck: deck('unquiet-graves'), tag: 'Revenants' });
    expect(winWith(o, 'unquiet-graves')!.next).toEqual({ deck: deck('red-chalk'), tag: 'Sanguine' });
    expect(winWith(o, 'red-chalk')!.next!.tag).toBe('Wayfarers');
  });
});
