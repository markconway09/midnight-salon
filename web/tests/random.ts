// How often does someone playing legal cards at random beat each bot? Mirror matches with sides swapped.
import { decide, type Level } from '../src/engine/bot';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import type { Intent, Side } from '../src/engine/types';

function anything(g: Game, side: Side): Intent[] {
  const t = g.clone(), plan: Intent[] = [];
  for (;;) {
    const can: Intent[] = [];
    for (const c of t.player(side).hand) for (let room = 0; room < 3; room++) if (!t.whyNotPlay(side, c, room)) can.push({ type: 'play', uid: c.uid, room });
    for (const c of t.table(side)) if (!t.whyNotTouch(c)) can.push({ type: 'touch', uid: c.uid });
    const i = can[Math.floor(Math.random() * can.length)];
    if (!i || !t.stage(side, i)) return plan;
    plan.push(i);
  }
}
const level = process.argv[2] as Level, games = Number(process.argv[3] ?? 510);
let won = 0, n = 0;
for (let k = 0; k < games; k++) {
  const d = STARTER_DECKS[k % STARTER_DECKS.length].cards, seat = (k >> 1) % 2 as Side;
  const g = Game.create({ seed: 5000 + k, decks: [d, d] });
  while (!g.s.result) {
    const plan = (s: Side) => (s === seat ? anything(g, s) : decide(g.viewFor(s), s, level, k * 31 + g.s.hour).intents);
    g.resolve([plan(0), plan(1)]);
  }
  if (g.s.result.winner !== null) { n++; if (g.s.result.winner === seat) won++; }
}
console.log(`random play beats ${level} ${Math.round((100 * won) / n)}% of ${n}`);
