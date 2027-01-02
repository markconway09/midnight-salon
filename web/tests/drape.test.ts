import { describe, expect, it, vi } from 'vitest';

for (const n of ['ResizeObserver', 'IntersectionObserver']) vi.stubGlobal(n, class { observe() {} unobserve() {} disconnect() {} });
vi.stubGlobal('addEventListener', () => {});
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {} }));
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
vi.stubGlobal('document', { addEventListener: () => {}, documentElement: { classList: { toggle: () => {} } } });
const { half, hang } = await import('../src/ui/drape');

describe('the curtain', () => {
  const run = (away: boolean, until: number) => { const c = half(away), seen: number[][] = []; for (let i = 0; i < until / 0.004; i++) { hang(c, away, i * 0.004); seen.push(c.x.slice()); } return { c, seen }; };
  it('opens from the top, the hem comes after it, and nothing is left hanging', () => {
    const { c, seen } = run(true, 1.2), half = seen[125];
    expect(half[0]).toBeLessThan(half[6]); expect(half[6]).toBeLessThan(half[12]); expect(Math.max(...c.x)).toBeLessThan(0); expect(c.wall).toBeLessThan(-0.3);
  });
  it('closes without a gap, and stays closed', () => {
    const { c, seen } = run(false, 1.6), shut = seen.findIndex((x) => Math.min(...x) >= 1);
    expect(shut * 0.004).toBeLessThan(1.1); expect(seen.slice(shut).every((x) => Math.min(...x) >= 1 && Math.max(...x) < 1.25)).toBe(true); expect(Math.max(...c.x)).toBeLessThan(1.02);
  });
});
