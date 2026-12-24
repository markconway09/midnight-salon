// Balance check: every starter deck plays every other one. Usage: npm run sim -- [rounds] [all]
// "all" lists every card instead of the twelve strongest and weakest.
// Deck ids after that limit it to the matches those decks play, which is much quicker: npm run sim -- 6 all tide wardens
// Work is split over half the CPU cores; each worker plays its own fixed set of seeds.
import { execFile } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { COLLECTION } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { playOut } from './play';

type Tally = Record<string, [number, number]>;
interface Report { games: number; draws: number; decks: Tally; cards: Tally }

function run(rounds: number, shard: number, shards: number, only: string[]): Report {
  const out: Report = { games: 0, draws: 0, decks: {}, cards: {} };
  let n = 0;
  for (let k = 0; k < rounds; k++) for (const a of STARTER_DECKS) for (const b of STARTER_DECKS) {
    if (a.id === b.id || (only.length && !only.includes(a.id) && !only.includes(b.id)) || n++ % shards !== shard) continue;
    const g = playOut(1000 + n * 17, [a.cards, b.cards]);
    const w = g.s.result!.winner;
    out.games++;
    if (w === null) out.draws++;
    [a, b].forEach((d, s) => {
      if (only.length && !only.includes(d.id)) return;
      const add = (t: Tally, id: string) => { (t[id] ??= [0, 0])[1]++; if (w === s) t[id][0]++; };
      add(out.decks, d.id);
      const p = g.s.players[s as 0 | 1];
      const unplayed = new Set([...p.hand, ...p.deck].map((c) => c.def));
      for (const id of d.cards) if (!unplayed.has(id)) add(out.cards, id);
    });
  }
  return out;
}

const args = process.argv.slice(2);
if (args[0] === 'worker') {
  console.log(JSON.stringify(run(Number(args[1]), Number(args[2]), Number(args[3]), args.slice(4))));
} else {
  const rounds = Number(args[0] ?? 8), only = args.slice(1).filter((x) => x !== 'all');
  for (const id of only) if (!STARTER_DECKS.some((d) => d.id === id)) throw new Error(`No deck called ${id}`);
  const shards = Math.max(1, Math.floor(availableParallelism() / 2));
  const t0 = performance.now();
  const parts = await Promise.all(Array.from({ length: shards }, (_, i) => new Promise<Report>((ok, fail) => {
    execFile(process.execPath, ['node_modules/vite-node/dist/cli.mjs', 'tests/sim.ts', 'worker', String(rounds), String(i), String(shards), ...only],
      { maxBuffer: 1e8 }, (err, stdout) => (err ? fail(err) : ok(JSON.parse(stdout.trim().split('\n').at(-1)!))));
  })));
  const sum: Report = { games: 0, draws: 0, decks: {}, cards: {} };
  for (const p of parts) {
    sum.games += p.games; sum.draws += p.draws;
    for (const key of ['decks', 'cards'] as const) for (const [id, [w, n]] of Object.entries(p[key])) {
      const t = (sum[key][id] ??= [0, 0]); t[0] += w; t[1] += n;
    }
  }
  const rank = (t: Tally) => Object.entries(t).map(([id, [w, n]]) => [id, Math.round((100 * w) / n)] as const).sort((a, b) => b[1] - a[1]);
  console.log(`${sum.games} games, ${sum.draws} draws, ${((performance.now() - t0) / 1000).toFixed(1)} s on ${shards} workers`);
  console.log(rank(sum.decks).map(([id, p]) => `${id} ${p}%`).join('  '));
  const cards = rank(sum.cards).map(([id, p]) => `${id} ${p}%`);
  if (args.includes('all')) console.log('cards:', cards.join(', '));
  else { console.log('strongest:', cards.slice(0, 12).join(', ')); console.log('weakest:  ', cards.slice(-12).join(', ')); }
  console.log('in no starter deck:', COLLECTION.filter((c) => !STARTER_DECKS.some((d) => d.cards.includes(c.id))).map((c) => c.id).join(', '));
}
