import { describe, expect, it } from 'vitest';
import { COLLECTION } from '../src/engine/cards';
import { inOrder, ORDERS } from '../src/ui/order';

const power = (c: (typeof COLLECTION)[number]) => (c.sketch ? 0 : c.power);
/** Whether a list never goes down by these numbers, where the first one that differs decides. */
const climbs = (list: number[][]) => list.every((x, i) => { const y = list[i - 1] ?? x, k = x.findIndex((n, j) => n !== y[j]); return k < 0 || x[k] > y[k]; });

describe('the order of a list of cards', () => {
  it('starts with the lowest Cost, then the lowest Power, with a Sketch at 0', () => {
    const list = inOrder(COLLECTION); expect(list).toEqual(inOrder(COLLECTION, 'cheap'));
    expect(climbs(list.map((c) => [c.cost, power(c)]))).toBe(true);
    const ones = list.filter((c) => c.cost === 1), sketch = ones.findIndex((c) => c.sketch);
    expect(sketch).toBeGreaterThanOrEqual(0); expect(sketch).toBeLessThan(ones.findIndex((c) => power(c) > 0));
  });
  it('can go the other way, by Power or by name', () => {
    expect(climbs(inOrder(COLLECTION, 'dear').map((c) => [-c.cost, -power(c)]))).toBe(true);
    expect(climbs(inOrder(COLLECTION, 'weak').map((c) => [power(c), c.cost]))).toBe(true);
    expect(climbs(inOrder(COLLECTION, 'strong').map((c) => [-power(c), c.cost]))).toBe(true);
    const names = inOrder(COLLECTION, 'name').map((c) => c.name); expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });
  it('keeps every card and leaves the list it was given alone', () => {
    const before = [...COLLECTION];
    for (const [o] of ORDERS) expect(new Set(inOrder(COLLECTION, o))).toEqual(new Set(COLLECTION));
    expect(COLLECTION).toEqual(before);
  });
});
