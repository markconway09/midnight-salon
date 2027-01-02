import { CARDS } from '../engine/cards';
import { cloneState, Game } from '../engine/game';
import type { Card, GameEvent, Intent, Side, State } from '../engine/types';
import { tr } from '../lang';
import type { Table, Turn } from './table';

/** How things stood before something was done, and what else has to happen to get back there. */
interface Moment { s: State; plan: Intent[]; loose: Set<number>; also: () => void }

const dice = () => (Math.random() * 2 ** 32) >>> 0;
/** How many things you can take back. */
const MEMORY = 400;

/**
 * The testing room: a table where both sides are yours. Hours are played out by the same rules as in any match, but nobody runs out of candles,
 * nothing is at stake, and after dawn the night starts over. In between, anything can be put on the table, taken off it or changed.
 * `keep` comes before every change, so `back` can undo it.
 */
export class Bench implements Table {
  readonly side: Side = 0;
  readonly opponent = tr('The other side');
  onAside: Table['onAside'] = null;
  private game = Game.bare(dice());
  private past: Moment[] = [];
  /** Cards that went straight from the cabinet to a room, and haven't been played yet. They've never been in a hand, so they don't go back to one. */
  private loose = new Set<number>();

  /** The table before anything you've planned for this hour. */
  get state(): State {
    // Whatever was just put down or taken away may have changed who's winning.
    this.game.heed();
    return cloneState(this.game.s);
  }
  get canUndo(): boolean { return !!this.past.length; }
  isLoose(uid: number): boolean { return this.loose.has(uid); }

  keep(plan: Intent[], also: () => void): void {
    this.past.push({ s: this.state, plan: plan.slice(), loose: new Set(this.loose), also });
    if (this.past.length > MEMORY) this.past.shift();
  }
  /** Take back the last thing that was done. Gives what was planned then. */
  back(): Intent[] | undefined {
    const was = this.past.pop();
    if (!was) return undefined;
    this.game = new Game(was.s); this.loose = was.loose;
    was.also();
    return was.plan;
  }

  // ---- putting things on the table ----------------------------------------------------------------
  /** A new card for one side: in the hand, on top of the deck, or `loose`, which is in the hand only until it's played. */
  deal(id: string, side: Side, where: 'hand' | 'deck' | 'loose'): Card {
    const c = this.fresh(id, side), p = this.game.player(side);
    if (where === 'deck') p.deck.unshift(c); else p.hand.push(c);
    if (where === 'loose') this.loose.add(c.uid);
    return c;
  }
  private fresh(id: string, side: Side): Card {
    const c = this.game.make(side, id, !!CARDS[id].token);
    if (CARDS[id].tarot) this.game.omen(c);
    return c;
  }
  /** Take a card out of the match altogether. */
  remove(uid: number): Card | undefined {
    const zone = this.zone(uid), at = zone?.findIndex((c) => c.uid === uid) ?? -1, { s } = this.game;
    this.loose.delete(uid);
    if (at < 0) return undefined;
    s.held = s.held.filter((x) => x.uid !== uid);
    const c = zone!.splice(at, 1)[0];
    this.game.frost();
    return c;
  }
  /** Give a card that isn't on the table to a hand, or put it on top of a deck. */
  pass(uid: number, side: Side, where: 'hand' | 'deck'): void {
    const loose = this.loose.has(uid), c = this.remove(uid);
    if (!c) return;
    this.game.own(c, side);
    const p = this.game.player(side);
    if (where === 'deck') p.deck.unshift(c); else { p.hand.push(c); if (loose) this.loose.add(uid); }
  }
  /** Hang a card on the table somewhere else, on either side. That isn't a move, so nothing notices. */
  hang(uid: number, room: number, side: Side): void {
    const held = this.game.s.held.slice(), c = this.remove(uid);
    if (!c) return;
    this.game.s.held = held;
    this.game.own(c, side);
    c.room = room;
    delete c.ice;
    this.game.s.rooms[room].cards[side].push(c);
    this.game.frost();
  }
  /** Put another card in a card's place. It keeps the uid, so whatever was planned for the old one holds for this one too. */
  swap(uid: number, id: string): void {
    const zone = this.zone(uid), at = zone?.findIndex((c) => c.uid === uid) ?? -1;
    if (at < 0) return;
    const { owner, room, revealed, veiled } = zone![at];
    this.game.ready(zone![at] = Object.assign(this.fresh(id, owner), { uid, room, revealed, veiled }));
    this.game.frost();
  }
  goose(room: number, side: Side): void { this.game.summon(side, 'goose', room); }
  /** Another room in the place of this one. It opens like any room does, and this is what happens then. */
  room(r: number, id: string): GameEvent[] {
    Object.assign(this.game.s.rooms[r], { def: id, mark: [0, 0] });
    return this.record(() => this.game.unlock(r));
  }
  /** A bare table again, in the same rooms. */
  clear(): void { this.game = Game.bare(dice(), this.game.s.rooms.map((r) => r.def)); this.loose.clear(); }

  private zone(uid: number): Card[] | undefined {
    const { rooms, players } = this.game.s;
    return [...rooms.flatMap((r) => [...r.cards, ...r.sketches]), ...players.flatMap((p) => [p.hand, p.deck, p.discard, p.destroyed, p.banished, p.cradle])].find((z) => z.some((c) => c.uid === uid));
  }

  // ---- the match ----------------------------------------------------------------------------------
  async begin(): Promise<GameEvent[]> { return this.record(() => this.game.emit('hour', { n: this.game.s.hour })); }
  async submit({ intents }: Turn): Promise<GameEvent[]> {
    const g = this.game, plans: [Intent[], Intent[]] = [[], []];
    for (const i of intents) { const c = g.find(i.uid); if (c) plans[c.owner].push(i); }
    this.loose.clear();
    // The same hour again may go another way.
    g.s.rng = dice();
    return this.record(() => { g.resolve(plans); if (g.s.result) this.again(); });
  }
  /** Dawn is over. It's one o'clock again, and everything stays where it is. */
  private again(): void {
    const { s } = this.game;
    Object.assign(s, { result: null, late: false, still: undefined, stood: 0, seventh: undefined, hour: 0, stake: 1, doubled: false, veil: { hour: 0, by: 0 } });
    // These all remember an hour of the night that has gone.
    for (const p of s.players) Object.assign(p, { fullHour: 0, flatHour: 0, taxHour: 0, safeHour: 0, calls: [], stats: { ...p.stats, full: 0 } });
    for (const r of s.rooms) Object.assign(r, { lock: [0, 0], snares: [] });
    for (const x of s.held) x.hour = 0;
    for (const c of this.game.table()) { c.movedHour = 0; if (c.armed !== undefined) c.armed = 0; if (CARDS[c.def].mobile === 'gathered') c.mark = 0; }
    this.game.startHour();
  }
  private record(f: () => void): GameEvent[] {
    this.game.recording = true;
    f();
    this.game.recording = false;
    return this.game.takeEvents();
  }

  async raise(): Promise<GameEvent[]> { return []; }
  async retreat(): Promise<GameEvent[]> { return []; }
  close(): void { /* Nobody else is waiting, and nothing has to be put away. */ }
}
