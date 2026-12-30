import { readdirSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { ROOMS } from '../src/engine/rooms';

// The sounds wait for a first click before they start, so they need something to listen to.
vi.stubGlobal('addEventListener', () => {}); vi.stubGlobal('document', { addEventListener: () => {} });
const { HALL, OUTSIDE, VOICES } = await import('../src/ui/sound');

describe('what the locations sound like', () => {
  it('gives every location a sound of its own', () => { expect(Object.keys(VOICES).sort()).toEqual(Object.keys(ROOMS).sort()); });
  it('has every recording it uses, and none it doesn’t', () => { expect(readdirSync('public/audio/rooms').sort()).toEqual(Object.keys(OUTSIDE).map((n) => `${n}.ogg`).sort()); });
  it('has every recording of the visitors, and none it doesn’t use', () => { expect(readdirSync('public/audio/hall').sort()).toEqual(Object.entries(HALL).flatMap(([n, takes]) => (takes ? Array.from({ length: takes }, (_, i) => `${n}-${i + 1}.ogg`) : [`${n}.ogg`])).sort()); });
  it('never shares a name with the sounds indoors', () => {
    const indoors = new Set(readdirSync('public/audio/sfx').flatMap((f) => { const n = f.replace(/\.\w+$/, ''); return [n, n.replace(/-\d+$/, '')]; }));
    expect([...Object.keys(OUTSIDE), ...Object.keys(HALL)].filter((n) => indoors.has(n))).toEqual([]);
  });
});
