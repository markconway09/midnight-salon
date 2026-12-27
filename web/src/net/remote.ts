import { Game } from '../engine/game';
import { type GameEvent, type Side, type State } from '../engine/types';
import { board, Tracer } from '../engine/trace';
import { flush, log, matchLog, sessionLog } from './backend';
import type { Heard, Link } from './link';
import { TURN } from './protocol';
import type { Live, Table, Turn } from './table';

/** How long you may be cut off before it counts as gone for good. By then the server has given the match to the other player. */
const LOST = TURN + 15_000;

/** A match against another person. The server has the real game, and only ever tells this what you may know. */
export class RemoteTable implements Table {
  readonly side: Side;
  onAside: Table['onAside'] = null;
  onTurn: Table['onTurn'] = null;
  onLive: Table['onLive'] = null;
  readonly live: Live = { left: null, foe: 'thinking', cut: false };
  over = false;
  /** Called once, when the match has ended or you've walked out of it. */
  done = () => {};
  private view!: State;
  /** Hours that arrived before anybody asked for them. */
  private early: GameEvent[][] = [];
  private asking: ((events: GameEvent[] | null) => void) | null = null;
  /** When the hour ends, or 0 while the clock stands still. */
  private ends = 0;
  private cutAt = 0;
  private closed = false;
  private trace: Tracer;

  constructor(private link: Link, readonly opponent: string, deck: string[]) {
    this.side = link.side;
    this.trace = new Tracer(this.side);
    matchLog();
    log(`Midnight Salon online match. You are p${this.side}`, `your deck ${deck.join(' ')}`);
  }

  begin(): Promise<GameEvent[]> { return this.next() as Promise<GameEvent[]>; }
  submit({ intents }: Turn): Promise<GameEvent[] | null> {
    log(`---- your turn is in, hour ${this.view.hour}: ${JSON.stringify(intents)}`);
    this.link.turn(intents);
    return this.next();
  }
  undo(): boolean { log('you ask for your turn back'); return !!this.asking && this.link.undo(); }
  /** Both players hear about a raise from the server, so there's nothing to give back here. */
  async raise(): Promise<GameEvent[]> { this.link.raise(); return []; }
  async retreat(): Promise<GameEvent[]> {
    // Whoever is already waiting for the hour hears how it ended.
    const end = this.asking ? Promise.resolve([]) : this.next() as Promise<GameEvent[]>;
    if (!this.link.retreat()) this.give('retreat');
    return end;
  }
  seen(): void { if (!this.over) this.link.seen(); }
  close(): void {
    if (this.closed) return;
    this.closed = true;
    if (!this.over) { log('The player left before the end.'); this.link.leave(); this.done(); }
    sessionLog();
  }

  /** What the link hears, once the match has begun. */
  hear(m: Heard): void {
    if (this.over || this.closed) return;
    switch (m.t) {
      case 'turn': case 'sync': this.arrived(m.events); return;
      case 'aside': this.caughtUp(m.events); return;
      case 'back': { log('---- your turn is yours again'); const { asking } = this; this.asking = null; asking?.(null); return; }
      case 'clock': this.ends = m.left === null ? 0 : performance.now() + m.left; this.live.foe = m.foe; this.beat(); return;
      case 'line':
        this.live.cut = !m.up; this.cutAt = m.up ? 0 : performance.now();
        // The server starts the clock again for whoever drops out. When you're back it says what's left.
        if (this.ends && !m.up) this.ends = performance.now() + TURN;
        log(m.up ? 'connected again' : 'the connection is gone');
        this.beat(); return;
      case 'no': log(`the server says no: ${m.why}`); this.give('forfeit');
    }
  }
  /** Once a second: move the clock. */
  beat(): void {
    if (this.over || this.closed) return;
    if (this.cutAt && performance.now() - this.cutAt > LOST) { this.give('forfeit'); return; }
    this.live.left = this.ends ? Math.max(0, this.ends - performance.now()) : null;
    this.onLive?.(this.live);
  }

  private next(): Promise<GameEvent[] | null> {
    const first = this.early.shift();
    return first ? Promise.resolve(first) : new Promise((resolve) => { this.asking = resolve; });
  }
  private arrived(events: GameEvent[]): void {
    for (const e of events) log(...this.trace.lines(e));
    this.view = events.at(-1)!.snap;
    log(...board(new Game(this.view)));
    this.ends = 0;
    if (this.view.result) { this.over = true; this.live.left = null; log(`result ${JSON.stringify(this.view.result)}`); flush(); this.done(); }
    const { asking } = this;
    this.asking = null;
    if (asking) asking(events); else if (this.onTurn) this.onTurn(events); else this.early.push(events);
  }
  /** Raises, or how things stand after being away. Anything raised in the meantime is new to you. */
  private caughtUp(events: GameEvent[]): void {
    const was = this.view, now = events.at(-1)!.snap;
    this.view = now;
    const news = events.filter((e) => e.t === 'stake');
    if (!news.length) for (const side of [0, 1] as Side[]) if (now.players[side].raised && !was.players[side].raised) news.push({ t: 'stake', beat: 0, side, snap: now });
    for (const e of news) log(...this.trace.lines(e));
    if (news.length) this.onAside?.(news);
  }
  /** The end of a match the server can't tell us about any more. */
  private give(reason: 'retreat' | 'forfeit'): void {
    const g = new Game(this.view, true);
    g.retreat(this.side, reason);
    this.link.leave();
    this.arrived(g.takeEvents());
  }
}
