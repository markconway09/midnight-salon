// Do the harder bots actually win more? Mirror matches with sides swapped, so decks and seats cancel out.
import { decide, type Level } from '../src/engine/bot';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import type { Side } from '../src/engine/types';
const duel = (a: Level, b: Level) => {
  let won = 0, n = 0, plays = 0;
  for (let k = 0; k < 510; k++) {
    const d = STARTER_DECKS[k % STARTER_DECKS.length].cards, seat = (k >> 1) % 2 as Side;
    const g = Game.create({ seed: 9000 + k, decks: [d, d] });
    while (!g.s.result) {
      const lv = (s: Side) => (s === seat ? a : b);
      const x = ([0, 1] as Side[]).map((s) => decide(g.viewFor(s), s, lv(s), k * 131 + g.s.hour * 7 + s).intents);
      plays += x[seat].length;
      g.resolve([x[0], x[1]]);
    }
    if (g.s.result.winner !== null) { n++; if (g.s.result.winner === seat) won++; }
  }
  console.log(`${a} beats ${b} in ${((100 * won) / n).toFixed(0)}% of ${n}, ${(plays / 510).toFixed(1)} actions a match`);
};
const [a, b] = process.argv.slice(2) as Level[];
duel(a, b);
