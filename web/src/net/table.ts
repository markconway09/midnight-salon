import { type Boosts, Game } from '../engine/game';
import type { Level } from '../engine/bot';
import { tr } from '../lang';
import { board, tag, Tracer } from '../engine/trace';
import { type GameEvent, type Intent, type Side, type State, other } from '../engine/types';
import { flush, log, matchLog, sessionLog } from './backend';
import { redact } from './pack';

/** Everything a player sends for one hour. */
export interface Turn { intents: Intent[] }

/**
 * A seat at a match. The match screen only ever talks to this, and only ever receives what that seat may see.
 * A LocalTable plays against a bot on this computer, a RemoteTable against another person through the match server.
 */
export interface Table {
  readonly side: Side;
  readonly opponent: string;
  /** Events from the start of the match, up to the first decision. */
  begin(): Promise<GameEvent[]>;
  /** The hour as it was played out, or null if you've taken your turn back before it could be. */
  submit(turn: Turn): Promise<GameEvent[] | null>;
  raise(): Promise<GameEvent[]>;
  retreat(): Promise<GameEvent[]>;
  /** Called when the other side does something while you are still planning, such as raising the stakes. */
  onAside: ((events: GameEvent[]) => void) | null;
  close(): void;

  // The rest is only there against another person, who may be quicker than you, slower, or suddenly gone.
  /** How the hour stands. Bots have all the time in the world, and so do you against them. */
  readonly live?: Live;
  /** Called once a second, and whenever something about it changes. */
  onLive?: ((live: Live) => void) | null;
  /** Called when an hour is played out that you haven't sent a turn for: your time was up, or the match has ended. */
  onTurn?: ((events: GameEvent[]) => void) | null;
  /** Ask for the turn you've sent back. It's only yours again once `submit` gives null: it may be too late. Returns false if it can't even be asked. */
  undo?(): boolean;
  /** The screen has finished showing the last hour, so your time may start. */
  seen?(): void;
}

export interface Live {
  /** Milliseconds until the hour ends, or null while the clock stands still. */
  left: number | null;
  foe: 'thinking' | 'away';
  /** Your own connection is gone. */
  cut: boolean;
}

/** One line of a match's replay. */
export type Step = { start: { seed: number; decks: [string[], string[]]; level: Level; house?: string; boosts?: [Boosts, Boosts] } } | { turn: [Intent[], Intent[]] } | { raise: Side } | { retreat: Side };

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
  /** The bot wants to raise this hour, and the screen has finished showing the last one. Only then does it raise, like somebody who was watching too. */
  private bold = false;
  private shown = false;
  private raising = 0;

  constructor(deck: string[], botDeck: string[], private level: Level, seed: number, house = '', name = '', boosts?: [Boosts, Boosts]) {
    this.opponent = name || tr('Your opponent');
    this.game = Game.create({ seed, decks: [deck, botDeck], house, boosts }, true);
    matchLog();
    log(`Midnight Salon match. p0 is the player, p1 is ${this.opponent}, a bot at level ${level}`, `p0 deck ${deck.join(' ')}`, `p1 deck ${botDeck.join(' ')}`, `house rule ${house || 'none'}`);
    this.act({ start: { seed, decks: [deck, botDeck], level, ...(house ? { house } : {}), ...(boosts ? { boosts } : {}) } });
  }

  /** Everything that decides how a match goes, one step per line. `npm run replay` plays these lines back. */
  private act(step: Step): void { log(`replay ${JSON.stringify(step)}`); }
  private plan(who: string, intents: Intent[]): void {
    log(`${who} ${intents.map((i) => { const c = this.game.find(i.uid); return `${i.type} ${c ? tag(c) : `#${i.uid}`}${'room' in i ? ` in room ${i.room + 1}` : ''}${'wish' in i ? ` wishing for ${i.wish}` : ''}`; }).join(', ') || 'nothing'}`);
  }

  async begin(): Promise<GameEvent[]> { this.think(); return this.flush(); }

  async submit(turn: Turn): Promise<GameEvent[]> {
    // Too late to raise now: you couldn't answer it any more. It may think of it again next hour.
    clearTimeout(this.raising); this.shown = false;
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
  seen(): void { this.shown = true; this.consider(); }
  private consider(): void {
    if (!this.bold || !this.shown || this.closed) return;
    this.bold = false;
    this.raising = window.setTimeout(() => {
      const foe = other(this.side);
      if (this.closed || this.game.s.result || this.game.player(foe).raised) return;
      this.act({ raise: foe });
      if (this.game.raise(foe)) this.onAside?.(this.flush());
    }, 1300 + Math.random() * 1700);
  }
  close(): void {
    if (this.closed) return;
    clearTimeout(this.raising);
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
    this.bold = false;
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
        this.bold = e.data.raise; this.consider();
      };
      this.worker.postMessage(ask);
    });
  }
}
