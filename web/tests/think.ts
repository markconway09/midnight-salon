// How long each bot takes over one hour, in milliseconds.
import { decide, type Level } from '../src/engine/bot';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
for (const level of ['visitor', 'critic', 'curator'] as Level[]) {
  const ms: number[] = [];
  for (let k = 0; k < STARTER_DECKS.length; k++) {
    const g = Game.create({ seed: k, decks: [STARTER_DECKS[k].cards, STARTER_DECKS[(k + 5) % STARTER_DECKS.length].cards] });
    while (!g.s.result) {
      const t = performance.now();
      const a = decide(g.viewFor(0), 0, level, k); ms.push(performance.now() - t);
      g.resolve([a.intents, decide(g.viewFor(1), 1, 'visitor', k).intents]);
    }
  }
  ms.sort((a, b) => a - b);
  console.log(level, 'median', ms[ms.length >> 1].toFixed(0), 'worst', ms.at(-1)!.toFixed(0));
}
