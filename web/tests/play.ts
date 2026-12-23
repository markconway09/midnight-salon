import { Game } from '../src/engine/game';
import { decide, type Level } from '../src/engine/bot';
import type { Side } from '../src/engine/types';

export function playOut(seed: number, decks: [string[], string[]], level: Level = 'critic', opts: { retreat?: boolean; rooms?: string[]; game?: Game; check?: (g: Game) => void } = {}) {
  const g = opts.game ?? Game.create({ seed, decks, rooms: opts.rooms });
  for (let guard = 0; !g.s.result && guard < 10; guard++) {
    const d = ([0, 1] as Side[]).map((s) => decide(g.viewFor(s), s, level, seed * 31 + g.s.hour * 7 + s));
    for (const s of [0, 1] as Side[]) if (d[s].raise) g.raise(s);
    if (opts.retreat) { const q = d.findIndex((x) => x.retreat); if (q >= 0) { g.retreat(q as Side); break; } }
    g.resolve([d[0].intents, d[1].intents]);
    opts.check?.(g);
  }
  return g;
}
