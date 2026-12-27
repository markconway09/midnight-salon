// Plays against a match server that's really running, to see whether it does its job. Two players meet, one loses the connection halfway and comes back,
// and they play a second match in which one stays away until it counts as a forfeit. Usage: npm run server:check -- [address], for about a minute and a half.
import { decide } from '../src/engine/bot';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import type { State } from '../src/engine/types';
import { Link, newKey, type Heard } from '../src/net/link';

const server = process.argv[2] ?? 'ws://127.0.0.1:8787', t0 = Date.now();
const say = (...x: unknown[]) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(5)} s`, ...x);
const fail = (why: string): never => { console.error(`FAILED: ${why}`); process.exit(1); };

class Player {
  link: Link;
  view: State | null = null;
  turns = 0;
  away = false;
  clock: Extract<Heard, { t: 'clock' }> | null = null;
  /** How often a turn was given back, and how often it's asked for. */
  backs = 0;
  asked = 0;
  heard: Heard[] = [];
  constructor(readonly name: string, deck: string[], code = '') {
    this.link = new Link(server, { key: newKey(), name, deck }, code);
    this.link.hear = (m) => {
      this.heard.push(m);
      if (m.t === 'no') say(name, 'was told no:', m.why);
      if (m.t === 'line') say(name, m.up ? `is connected, code ${this.link.code}` : 'lost the connection');
      if (m.t === 'clock') this.clock = m;
      if (m.t === 'back') { this.backs++; this.link.turn(decide(this.view!, this.link.side, 'visitor', this.turns).intents); }
      if (m.t !== 'turn' && m.t !== 'sync') return;
      this.view = m.events.at(-1)!.snap; this.turns++;
      if (this.view.result) { say(name, 'sees the result', JSON.stringify(this.view.result)); return; }
      this.link.seen();
      const { intents } = decide(this.view, this.link.side, 'visitor', this.turns);
      // Everybody changes their mind once an hour, sometimes when it's just too late.
      setTimeout(() => { if (!this.away) { this.link.turn(intents); setTimeout(() => { if (this.link.undo()) this.asked++; }, this.turns * 9); } }, this.name === 'Ada' ? 60 : 100);
    };
    setInterval(() => { if (!this.away) this.link.beat(); }, 1000).unref();
  }
  /** Pull the plug without telling anyone. `back` is when to plug it in again. */
  cut(): void { (this.link as unknown as { ws: WebSocket }).ws.close(); }
}
const until = async (what: string, ok: () => unknown, ms = 15_000) => { for (const end = Date.now() + ms; !ok();) { if (Date.now() > end) fail(`no ${what} within ${ms / 1000} s`); await new Promise((r) => setTimeout(r, 25)); } };

const wrong = new Player('Nobody', STARTER_DECKS[0].cards, 'ZZZZZ');
await until('refusal', () => wrong.heard.some((m) => m.t === 'no'));
const a = new Player('Ada', STARTER_DECKS[0].cards);
await until('code', () => a.link.code);
const b = new Player('Ben', STARTER_DECKS[3].cards, a.link.code);
await until('second hour', () => a.turns >= 2 && b.turns >= 2);
say('Ben’s plug is pulled'); b.cut();
await until('result', () => a.view?.result && b.view?.result, 30_000);
if (JSON.stringify(a.view!.result) !== JSON.stringify(b.view!.result)) fail('they disagree about who won');
// The server also calls it a draw when the rules crash, so see whether the table agrees.
const end = a.view!, totals = new Game(end).totals(), lead = new Game(end).leader();
say('The rooms stand at', totals.map((t) => t.join(' to ')).join(', '));
if (end.result!.winner !== lead) fail(`the table says ${lead} won`);
if (a.turns !== 7 || b.turns !== 7) fail(`they saw ${a.turns} and ${b.turns} hours`);

say(`They asked for ${a.asked + b.asked} turns back and got ${a.backs + b.backs}`);
if (!(a.backs + b.backs)) fail('nobody ever got a turn back');

say('They play again. Ada changes her mind about her deck first.');
a.turns = b.turns = 0; a.view = b.view = null;
a.link.ready(STARTER_DECKS[4].cards); await until('word that Ada is ready', () => b.link.foe?.ready);
a.link.wait(); await until('word that Ada isn’t ready', () => b.link.foe && !b.link.foe.ready);
b.link.ready(STARTER_DECKS[7].cards); await until('word that Ben is ready', () => a.link.foe?.ready);
if (a.turns || b.turns) fail('the match began without Ada');
a.link.ready(STARTER_DECKS[5].cards);
await until('second match', () => a.turns >= 1 && b.turns >= 1);
b.away = true; clearTimeout((b.link as unknown as { retry: undefined }).retry);
const left = Date.now();
(b.link as unknown as { call(): void }).call = () => {}; b.cut();
await until('word that Ben is gone', () => a.clock?.foe === 'away');
say('Ada is told Ben is gone. The clock says', a.clock!.left);
await until('forfeit', () => a.view?.result, 80_000);
const took = (Date.now() - left) / 1000;
if ((a.view as unknown as State).result!.reason !== 'forfeit' || took < 58 || took > 66) fail(`it ended after ${took} s by ${(a.view as unknown as State).result!.reason}`);
say('All good.');
a.link.leave();
process.exit(0);
