import { cloneState, Game } from '../engine/game';
import { type GameEvent, type Intent, type Side, type State, other } from '../engine/types';
import { type Packed, pack, redact } from './pack';
import { type FoeIs, type Guest, isDeck, type Refusal, RULES, type ToPlayer, type ToServer, TURN } from './protocol';

/** A turn sent at the last moment still counts if it's here this soon after. */
export const GRACE = 1_500;
/** During a match the server looks this often for players who have gone quiet. */
export const WATCH = 10_000;
const MINUTE = 60_000;
/** The clock waits for both players to see an hour played out, but not forever. */
const showing = (events: number) => Math.min(120_000, 10_000 + events * 2_500);

interface Seat extends Guest { key: string; deck: string[]; /** When the connection was lost. */ left: number }

/** All there is to know about two people with the same code. It's plain data, so it can be put away and picked up again between any two messages. */
export interface Room {
  code: string;
  seats: [Seat | null, Seat | null];
  playing: boolean;
  /** The match, or the last one that was played here. */
  state: State | null;
  /** Counts up with every batch of events and is never reset, so a player who comes back can say what they have. */
  turn: number;
  last: [Packed, Packed] | null;
  opening: boolean;
  plans: [Intent[] | null, Intent[] | null];
  /** Turns that were taken back this hour. If the time runs out before a new one arrives, the old one still counts. */
  spare: [Intent[] | null, Intent[] | null];
  seen: [boolean, boolean];
  /** When the hour ends, or 0 while it's still waiting for both players to have seen the last one. */
  deadline: number;
  /** When the clock starts even if somebody is still watching. */
  starts: number;
  /** Whose lost connection has already set the clock back this hour. It only does that once, or a player could make an hour last all night. */
  wound: [boolean, boolean];
  /** When a room that nobody plays in is forgotten. */
  idle: number;
}

/**
 * Runs a match between two people: who sits where, whose turn is in, and what the clock says. It knows nothing about sockets
 * or timers. Whoever uses it passes on messages, saves `room` after each one, and calls `tick` at the time `next` gives.
 */
export class Referee {
  /** Nobody needs this room any more. */
  closed = false;
  constructor(readonly room: Room, private tell: (side: Side, m: ToPlayer) => void, private now: () => number = Date.now, private seed = () => (Math.random() * 2 ** 32) >>> 0) {
    // A match that was put away by an older server.
    room.spare ??= [null, null];
  }

  static open(code: string, now: number): Room {
    return {
      code, seats: [null, null], playing: false, state: null, turn: 0, last: null, opening: false, plans: [null, null], spare: [null, null], seen: [false, false],
      deadline: 0, starts: 0, wound: [false, false], idle: now + 2 * MINUTE,
    };
  }

  /** Find a seat for whoever says hello: their own if they had one, or an empty one. Call `arrive` once messages can reach them. */
  seat(m: Extract<ToServer, { t: 'hello' }>): Side | Refusal {
    const { seats } = this.room, own = seats.findIndex((s) => s?.key === m.key);
    if (m.rules !== RULES) return 'version';
    if (own >= 0) return own as Side;
    // Somebody who comes back to a match that's gone hasn't come for a new one.
    if (m.have < 0) return 'unknown';
    if (!isDeck(m.deck)) return 'deck';
    const free: Side | undefined = !seats[0] ? 0 : !seats[1] ? 1 : undefined;
    if (free === undefined) return 'full';
    seats[free] = { key: m.key, name: m.name.replace(/[\p{C}*]/gu, '').trim().slice(0, 24), deck: m.deck, ready: true, here: true, left: 0 };
    return free;
  }

  arrive(side: Side, have: number): void {
    const r = this.room;
    r.seats[side]!.here = true;
    this.news();
    // They may have missed the end of an hour, and anything since. Or they've started the game again and remember nothing.
    if (r.last && have === r.turn - 1) this.tell(side, { t: 'turn', n: r.turn, opening: r.opening, events: r.last[side] });
    if (r.state && (r.playing || have < 0)) this.tell(side, { t: 'sync', n: r.turn, events: pack(redact([{ t: r.state.result ? 'end' : 'hour', beat: 0, n: r.state.hour, snap: r.state }], side)) });
    this.clock();
    this.settle();
    this.begin();
  }

  /** The connection to a player is gone. The hour starts over, so they have a full minute to come back. */
  gone(side: Side): void {
    const r = this.room, s = r.seats[side];
    if (!s?.here) return;
    s.here = false; s.left = this.now();
    if (r.playing) {
      if (!r.deadline) this.start(false);
      else if (!r.wound[side]) { r.wound[side] = true; r.deadline = this.now() + TURN + GRACE; }
    }
    this.news();
    this.clock();
  }

  hear(side: Side, m: ToServer): void {
    const r = this.room, s = r.seats[side];
    if (!s) return;
    switch (m.t) {
      case 'ready':
        if (r.playing) return;
        if (!isDeck(m.deck)) { this.tell(side, { t: 'no', why: 'deck' }); return; }
        s.deck = m.deck; s.ready = true;
        this.news(); this.begin(); return;
      case 'wait':
        if (r.playing || !s.ready) return;
        s.ready = false; this.news(); return;
      case 'turn':
        if (!r.playing || m.n !== r.turn || r.plans[side]) return;
        r.plans[side] = m.intents; r.seen[side] = true;
        this.start(); this.settle(); return;
      // As soon as both turns are in the hour is played out, so a turn that's still here can always be taken back.
      case 'undo':
        if (!r.playing || m.n !== r.turn || !r.plans[side]) return;
        r.spare[side] = r.plans[side]; r.plans[side] = null;
        this.tell(side, { t: 'back', n: r.turn }); return;
      case 'seen': if (r.playing && m.n === r.turn && !r.seen[side]) { r.seen[side] = true; this.start(); } return;
      case 'raise': {
        if (!r.playing || r.plans[side]) return;
        const g = new Game(r.state!, true);
        if (!g.raise(side)) return;
        const events = g.takeEvents();
        for (const to of [0, 1] as Side[]) this.tell(to, { t: 'aside', events: pack(redact(events, to)) });
        return;
      }
      case 'retreat':
        if (!r.playing) return;
        if (new Game(r.state!, true).mayRetreat(side)) { this.play((g) => g.retreat(side)); return; }
        // Their screen keeps the door shut after a raise, but this was on its way before they heard of it.
        if (r.plans[side]) { r.spare[side] = r.plans[side]; r.plans[side] = null; }
        this.tell(side, { t: 'back', n: r.turn }); return;
      case 'leave':
        if (r.playing) this.play((g) => g.retreat(side));
        // The match itself is kept, for a loser who only finds out later.
        r.seats[side] = null;
        this.news();
        if (!r.seats[other(side)]) this.closed = true;
    }
  }

  /** Something the clock decides: the hour is over, everybody has had time enough to look, or the room has been empty for too long. */
  tick(): void {
    const r = this.room, now = this.now();
    if (!r.playing) {
      if (now < r.idle) return;
      for (const side of [0, 1] as Side[]) this.tell(side, { t: 'no', why: 'idle' });
      this.closed = true; return;
    }
    if (!r.deadline) { if (now >= r.starts) { r.seen = [true, true]; this.start(); } return; }
    if (now < r.deadline) return;
    // Whoever is still gone when the hour is over has lost the match. If that's both, it's the one who left first.
    const away = ([0, 1] as Side[]).filter((x) => !r.seats[x]?.here).sort((a, b) => r.seats[a]!.left - r.seats[b]!.left);
    if (away.length) this.play((g) => g.retreat(away[0], 'forfeit')); else this.resolve();
  }
  /** When to call `tick` next. */
  get next(): number {
    const r = this.room;
    return r.playing ? Math.min(r.deadline || r.starts, this.now() + WATCH) : r.idle;
  }

  /** Two people who are both here and both ready have a match. */
  private begin(): void {
    const r = this.room, [a, b] = r.seats;
    if (r.playing || !a || !b || ![a, b].every((s) => s.here && s.ready)) return;
    const g = Game.create({ seed: this.seed(), decks: [a.deck, b.deck] }, true);
    r.playing = true;
    this.deliver(g, true);
  }
  /** Both turns are in. While somebody is away nothing happens before the clock runs out. */
  private settle(): void {
    const r = this.room;
    if (r.playing && r.plans.every(Boolean) && r.seats.every((s) => s?.here)) this.resolve();
  }
  private resolve(): void { const { plans, spare } = this.room; this.play((g) => g.resolve([plans[0] ?? spare[0] ?? [], plans[1] ?? spare[1] ?? []])); }
  private play(what: (g: Game) => void): void {
    let g = new Game(cloneState(this.room.state!), true);
    try { what(g); } catch (e) {
      // Nobody loses a match to a mistake in the rules.
      console.error('The hour could not be played out', e);
      g = new Game(cloneState(this.room.state!), true);
      g.s.result = { winner: null, florins: 0, reason: 'draw' };
      g.emit('end');
    }
    this.deliver(g, false);
  }

  private deliver(g: Game, opening: boolean): void {
    const r = this.room, events: GameEvent[] = g.takeEvents();
    r.state = g.s; r.turn++; r.opening = opening;
    r.last = [pack(redact(events, 0)), pack(redact(events, 1))];
    r.plans = [null, null]; r.spare = [null, null]; r.seen = [false, false]; r.wound = [false, false];
    r.deadline = 0; r.starts = this.now() + showing(events.length);
    if (g.s.result) { r.playing = false; for (const s of r.seats) if (s) s.ready = false; }
    for (const side of [0, 1] as Side[]) this.tell(side, { t: 'turn', n: r.turn, opening, events: r.last[side] });
    if (r.playing) this.clock(); else this.news();
  }

  /** The clock starts once both players have seen the last hour. Nobody waits for one who isn't there. */
  private start(tell = true): void {
    const r = this.room;
    if (!r.playing || r.deadline || !r.seen.every((x, side) => x || !r.seats[side]?.here)) return;
    r.deadline = this.now() + TURN + GRACE;
    if (tell) this.clock();
  }
  private clock(): void {
    const r = this.room;
    if (!r.playing) return;
    const left = r.deadline ? Math.max(0, r.deadline - GRACE - this.now()) : null;
    for (const side of [0, 1] as Side[]) {
      const foe = other(side), is: FoeIs = r.seats[foe]?.here ? 'thinking' : 'away';
      this.tell(side, { t: 'clock', left, foe: is });
    }
  }
  /** Tell both who else is here. */
  private news(): void {
    const r = this.room;
    r.idle = this.now() + (r.seats.some((s) => s?.here) ? 60 : 10) * MINUTE;
    for (const side of [0, 1] as Side[]) {
      const s = r.seats[other(side)];
      this.tell(side, { t: 'room', code: r.code, side, foe: s && { name: s.name, here: s.here, ready: s.ready } });
    }
  }
}
