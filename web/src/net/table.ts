import { Game } from '../engine/game';
import type { Level } from '../engine/bot';
import { board, tag, Tracer } from '../engine/trace';
import { type GameEvent, type Intent, type Side, type State, other } from '../engine/types';
import { flush, log, matchLog, sessionLog } from './backend';

/** Everything a player sends for one hour. */
export interface Turn { intents: Intent[] }

/**
 * A seat at a match. The match screen only ever talks to this, and only ever receives what that seat may see.
 *
 * For Online VS, add a RemoteTable that implements it over a WebSocket. The server owns the Game (it runs as is in
 * Node or Deno), waits for both Turns, calls game.resolve(), and sends each seat its own redacted events.
 */
export interface Table {
  readonly side: Side;
  readonly opponent: string;
  /** Events from the start of the match, up to the first decision. */
  begin(): Promise<GameEvent[]>;
  submit(turn: Turn): Promise<GameEvent[]>;
  raise(): Promise<GameEvent[]>;
  retreat(): Promise<GameEvent[]>;
  /** Called when the other side does something while you are still planning, such as raising the stakes. */
  onAside: ((events: GameEvent[]) => void) | null;
  close(): void;
}

/** Strip anything the given side shouldn't know from a batch of events. */
export const redact = (events: GameEvent[], side: Side): GameEvent[] =>
  events.map((e) => ({ ...e, snap: new Game(e.snap).viewFor(side) }));

/** One line of a match's replay. */
export type Step = { start: { seed: number; decks: [string[], string[]]; level: Level } } | { turn: [Intent[], Intent[]] } | { raise: Side } | { retreat: Side };

export interface BotReply { intents: Intent[]; raise: boolean; retreat: boolean }

/** A match against a bot, played entirely on this computer. */
export class LocalTable implements Table {
  readonly side: Side = 0;
  readonly opponent: string;
  onAside: Table['onAside'] = null;
  private game: Game;
  private worker = new Worker(new URL('./bot.worker.ts', import.meta.url), { type: 'module' });
  private thinking: Promise<BotReply> = Promise.resolve({ intents: [], raise: false, retreat: false });
  private closed = false;
  private trace = new Tracer(this.side);

  constructor(deck: string[], botDeck: string[], private level: Level, seed: number) {
    this.opponent = { visitor: 'The Visitor', critic: 'The Critic', curator: 'The Curator' }[level];
    this.game = Game.create({ seed, decks: [deck, botDeck] }, true);
    matchLog();
    log('Midnight Salon match. p0 is the player, p1 is ' + this.opponent, `p0 deck ${deck.join(' ')}`, `p1 deck ${botDeck.join(' ')}`);
    this.act({ start: { seed, decks: [deck, botDeck], level } });
  }

  /** Everything that decides how a match goes, one step per line. `npm run replay` plays these lines back. */
  private act(step: Step): void { log(`replay ${JSON.stringify(step)}`); }
  private plan(who: string, intents: Intent[]): void {
    log(`${who} ${intents.map((i) => { const c = this.game.find(i.uid); return `${i.type} ${c ? tag(c) : `#${i.uid}`}${'room' in i ? ` in room ${i.room + 1}` : ''}`; }).join(', ') || 'nothing'}`);
  }

  async begin(): Promise<GameEvent[]> { this.think(); return this.flush(); }

  async submit(turn: Turn): Promise<GameEvent[]> {
    const reply = await this.thinking;
    if (this.game.s.result) return this.flush();
    log(`---- end of planning, hour ${this.game.s.hour}`);
    if (reply.retreat) { this.act({ retreat: other(this.side) }); this.game.retreat(other(this.side)); } else {
      this.plan('p0 plans', turn.intents); this.plan('p1 plans', reply.intents);
      this.act({ turn: [turn.intents, reply.intents] });
      this.game.resolve([turn.intents, reply.intents]);
    }
    if (!this.game.s.result) this.think();
    return this.flush();
  }
  async raise(): Promise<GameEvent[]> { this.act({ raise: this.side }); this.game.raise(this.side); return this.flush(); }
  async retreat(): Promise<GameEvent[]> { this.act({ retreat: this.side }); this.game.retreat(this.side); return this.flush(); }
  close(): void {
    if (this.closed) return;
    if (!this.game.s.result) log('The player left before the end.');
    this.closed = true; this.worker.terminate(); sessionLog();
  }

  private flush(): GameEvent[] {
    const events = this.game.takeEvents(), result = this.game.s.result;
    for (const e of events) log(...this.trace.lines(e));
    if (events.length) log(...board(this.game));
    if (result) { log(`result ${JSON.stringify(result)}`); flush(); }
    return redact(events, this.side);
  }

  private think(): void {
    const hour = this.game.s.hour;
    const foe = other(this.side);
    const ask: { view: State; side: Side; level: Level; seed: number } = {
      view: this.game.viewFor(foe), side: foe, level: this.level, seed: (Math.random() * 2 ** 32) >>> 0,
    };
    this.thinking = new Promise((resolve) => {
      const t0 = performance.now();
      this.worker.onerror = (e) => log(`ERROR in the bot: ${e.message}`);
      this.worker.onmessage = (e: MessageEvent<BotReply>) => {
        log(`p1 decided hour ${hour} in ${Math.round(performance.now() - t0)} ms (bot seed ${ask.seed})${e.data.raise ? ', wants to raise' : ''}${e.data.retreat ? ', wants to retreat' : ''}`);
        resolve(e.data);
        if (!e.data.raise) return;
        setTimeout(() => {
          if (this.closed || this.game.s.result || this.game.s.hour !== hour) return;
          this.act({ raise: foe });
          if (this.game.raise(foe)) this.onAside?.(this.flush());
        }, 1400);
      };
      this.worker.postMessage(ask);
    });
  }
}
