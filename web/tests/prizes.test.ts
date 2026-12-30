import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Draft, DRAFT_PAY, GOAL, newDraft } from '../src/engine/draft';
import { HOUSE } from '../src/engine/house';
import { CITIES } from '../src/ui/idle';
import { newMuseum } from '../src/ui/meta';
import { award, BRUSHES, closeLevels, HALLS, hallOf, hasHall, isBrush, PLACES, pictureOf, pointerOf, PRIZES, settleDraft, SPARE, thingsFor, tidyTable, wallOf, wonAll } from '../src/ui/prizes';

const ended = (wins: number, losses: number): Draft => ({ ...newDraft(() => 0.4), wins, losses });

describe('draft prizes', () => {
  it('pays for each win, and only a full run earns a prize', () => {
    const m = newMuseum(), short = ended(3, 3), full = ended(GOAL, 1);
    expect(settleDraft(short, m)).toBe(3 * DRAFT_PAY); expect(short).toMatchObject({ over: true, due: false });
    expect(settleDraft(full, m)).toBe(GOAL * DRAFT_PAY); expect(full).toMatchObject({ over: true, due: true });
    expect(settleDraft(full, m), 'a closed draft pays once').toBe(0);
  });
  it('draws a prize you don’t have yet, by chance, and puts it to use at once', () => {
    const m = newMuseum(), seen: string[] = [];
    for (let i = 0; i < PRIZES.length; i++) { const p = award(m)!; expect(seen).not.toContain(p.id); seen.push(p.id); expect(m.table[p.place]).toBe(p.id); }
    expect(m.prizes).toEqual(seen); expect(award(m)).toBeUndefined();
    expect(new Set(Array.from({ length: 60 }, () => award(newMuseum())!.id)).size, 'not always the same one').toBeGreaterThan(5);
  });
  it('pays extra once there is nothing left to win', () => {
    const m = newMuseum(); while (award(m));
    const d = ended(GOAL, 0); expect(wonAll(m)).toBe(true);
    expect(settleDraft(d, m)).toBe(GOAL * DRAFT_PAY + SPARE); expect(d.due).toBe(false);
  });
  it('has a hall for every city, which you get by moving there', () => {
    expect(HALLS).toHaveLength(CITIES.length); expect(PRIZES.some((p) => p.place === 'hall')).toBe(false);
    const m = newMuseum(); expect(hallOf(m)).toBe('/ui/rooms/hall-0.webp'); m.city = 2; m.prizes = ['hall-5']; expect(hallOf(m)).toBe('/ui/rooms/hall-2.webp'); expect(HALLS.filter((h) => hasHall(m, h.id)).map((h) => h.id)).toEqual(['hall-0', 'hall-1', 'hall-2', 'hall-5']);
  });
  it('clears a table set with things that were never won', () => {
    const m = newMuseum(); m.prizes = ['garden', 'garden', 'gone']; m.table = { ...m.table, candle: 'rococo', watch: 'garden', cloth: 'garden', hall: 'hall-4' };
    tidyTable(m); expect(m.prizes).toEqual(['garden']); expect(m.table).toEqual({ ...newMuseum().table, cloth: 'garden' });
  });
  it('keeps the halls and card backs that museum levels had opened', () => {
    const owned = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`p${i}`, {}]));
    const old = { ...newMuseum(), owned: owned(12), hall: 1, back: 2 };
    closeLevels(old); expect(old.prizes).toEqual(['hall-1', 'back-1', 'hall-2', 'back-2']); expect(old.table).toMatchObject({ hall: 'hall-1', back: 'back-2' });
    expect('hall' in old || 'back' in old).toBe(false); closeLevels(old); expect(old.prizes).toHaveLength(4);
    // One from before there were halls moves into the best it has, and nobody keeps what they never earned.
    const older = { ...newMuseum(), owned: owned(80), wall: 1 }; closeLevels(older); expect(older.table.hall).toBe('hall-5'); expect(older.prizes).toHaveLength(10);
    const cheat = { ...newMuseum(), owned: {}, hall: 5, back: 5 }; closeLevels(cheat); expect(cheat.table).toMatchObject({ hall: '', back: '' }); expect(cheat.prizes).toEqual([]);
  });
  it('gives each paintbrush a third as often as any other prize', () => {
    // Walk evenly through every possible roll, instead of trusting luck.
    const n = 6600, got: Record<string, number> = {};
    for (let i = 0; i < n; i++) { const p = award(newMuseum(), () => (i + 0.5) / n)!; got[p.id] = (got[p.id] ?? 0) + 1; }
    expect(PRIZES.filter((p) => p.rare).map((p) => p.id)).toEqual(['brush', 'moran']);
    for (const p of PRIZES) expect(got[p.id] / got.rococo, p.id).toBeCloseTo(p.rare ? 1 / 3 : 1, 1);
  });
  it('paints with every pointer that says so, and with no other', () => {
    for (const { id, does } of thingsFor('pointer')) expect(isBrush(id), id || 'watch hand').toBe(!!does);
    for (const { jars } of Object.values(BRUSHES)) for (const id of jars) expect(existsSync(`public/art/${id}.webp`), id).toBe(true);
  });
  it('has all four files of every pointer, small enough for a browser, with the tip inside', async () => {
    for (const { id } of thingsFor('pointer')) for (const lit of [false, true]) {
      const css = pointerOf(id, lit), files = [...css.matchAll(/url\('(.+?)'\) (\d)x/g)], [, x, y] = css.match(/\) (\d+) (\d+), /)!;
      expect(files).toHaveLength(2);
      for (const [, file, k] of files) {
        expect(existsSync(`public${file}`), file).toBe(true);
        const png = readFileSync(`public${file}`), w = png.readUInt32BE(16) / +k, tall = png.readUInt32BE(20) / +k;
        // Browsers ignore a pointer over 128 across, and one whose tip is outside its picture.
        expect(Math.max(w, tall)).toBeLessThanOrEqual(128); expect(+x).toBeLessThan(w / 4); expect(+y).toBeLessThan(tall / 4);
      }
    }
  });
  it('has a picture for every piece and every house rule', () => {
    for (const [place] of PLACES) for (const t of thingsFor(place)) expect(existsSync(`public${pictureOf(place, t.id)}`), pictureOf(place, t.id)).toBe(true);
    for (const { id } of thingsFor('wall')) { const m = newMuseum(); m.table.wall = id; expect(existsSync(`public${wallOf(m)}`), wallOf(m)).toBe(true); }
    for (const r of Object.values(HOUSE)) expect(existsSync(`public/art/${r.art}.webp`), r.art).toBe(true);
    for (const f of ['gallery', 'far-wall', 'curtain-big', 'florin', 'oak', 'velvet', 'frame-plain', 'flame', 'live/fire-sparks', ...['play', 'library', 'draft', 'studio', 'compendium', ...thingsFor('hall').map((t) => t.id || 'hall-0')].map((n) => `rooms/${n}`)]) expect(existsSync(`public/ui/${f}.webp`), f).toBe(true);
  });
});
