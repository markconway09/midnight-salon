import type { Game, Source } from '../engine/game';
import type { Card, GameEvent, Side } from '../engine/types';

/** What ongoing effects add, by where it comes from: a card's uid, 'room', another room as 'room0' to 'room2', or 'house'. In a room's total, one that multiplies has an x in front, and what comes of sharing Power out evenly isn't in it. */
export type Parts = Map<string, number>;

const idOf = (from: Source) => (typeof from === 'string' ? from : String(from.uid));
const sum = (p?: Parts) => [...(p?.values() ?? [])].reduce((a, n) => a + n, 0);
/** One source can give several things at once, like an ability that counts twice. They're added up. */
const gather = (list: { n: number; from: Source }[]): Parts => {
  const out: Parts = new Map();
  for (const { n, from } of list) out.set(idOf(from), (out.get(idOf(from)) ?? 0) + n);
  for (const [k, n] of out) if (!n) out.delete(k);
  return out;
};
export const partsOf = (g: Game, c: Card): Parts => gather(g.parts(c));
/** What your cards on the table take off the Cost of a card in your hand. */
export const cutOf = (g: Game, c: Card): Parts => gather(g.discounts(c));
/** A side's bonuses in a room, before its Power is shared out evenly. */
export const bonusOf = (g: Game, r: number, side: Side): Parts => {
  const out: Parts = new Map();
  for (const b of g.bonuses(r, side)) {
    if (b.even) continue;
    const id = idOf(b.from), key = b.by ? `x${id}` : id;
    out.set(key, b.by ? (out.get(key) ?? 1) * b.by : (out.get(key) ?? 0) + (b.n ?? 0));
  }
  for (const [k, n] of out) if (!n) out.delete(k);
  return out;
};
export const same = (a: Parts, b: Parts = new Map()) => a.size === b.size && [...a].every(([k, n]) => b.get(k) === n);

/** What ongoing effects do to one card, or to one side's total in a room, once a step of the hour is over. */
export interface Shift {
  /** How much more it adds up to than what was shown. */
  n: number;
  /** The effects that pull it that way and are at work now. One that has just ended isn't here. */
  givers: string[];
  /** Those of them that hadn't reached it before. */
  fresh: string[];
  /** Every effect that pulled it that way, ended ones too. */
  from: string[];
}
export interface CardShift extends Shift { uid: number }
export interface RoomShift extends Shift { room: number; side: Side; /** What the total is multiplied by now, if that has changed. */ times?: number }

function compare(was: Parts | undefined, now: Parts): Shift {
  const gap = new Map<string, number>();
  for (const k of new Set([...now.keys(), ...(was?.keys() ?? [])])) { const d = (now.get(k) ?? 0) - (was?.get(k) ?? 0); if (d) gap.set(k, d); }
  const n = sum(gap), from = [...gap].filter(([, d]) => d * n > 0).map(([k]) => k), givers = from.filter((k) => (now.get(k) ?? 0) * n > 0);
  return { n, from, givers, fresh: givers.filter((k) => !was?.has(k)) };
}

/**
 * What the player has been shown so far, while an hour plays out. Lasting changes show the moment they happen. Ongoing ones wait
 * until the step they belong to is over (a card played, touched or ticking, or a room acting) and are then shown once, added up,
 * however often they came and went in between. A room's total only ever moves towards where that step will leave it.
 */
export class Ledger {
  private cards = new Map<number, Parts>();
  private rooms = [0, 1, 2].map((): [Parts, Parts] => [new Map(), new Map()]);
  /** The totals on screen, and the ones they're on their way to. */
  readonly totals: [number, number][] = [[0, 0], [0, 0], [0, 0]];
  private aim: [number, number][] | null = null;
  /** Whether each side’s Power will be shared out evenly once the step is over. */
  private evens: [boolean, boolean] | null = null;
  /** The card that shares each side's Power out evenly, once that has been shown. */
  private level: [number?, number?] = [];

  /** The last event of the step that event `i` belongs to. */
  static endOf(events: GameEvent[], i: number): number { let k = i; while (events[k + 1] && events[k + 1].beat === events[i].beat) k++; return k; }

  /** Take everything as it is. */
  sync(g: Game): void {
    this.cards = new Map(g.table().map((c) => [c.uid, partsOf(g, c)]));
    this.rooms.forEach((sides, r) => { for (const s of [0, 1] as Side[]) { sides[s] = bonusOf(g, r, s); this.totals[r][s] = g.total(r, s); } });
    this.level = [g.leveller(0)?.uid, g.leveller(1)?.uid];
    this.aim = this.evens = null;
  }
  /** A step begins that will leave the match like this. */
  head(g: Game): void { this.aim = g.totals(); this.evens = [!!g.leveller(0), !!g.leveller(1)]; }

  parts(uid: number): Parts { return this.cards.get(uid) ?? new Map(); }
  power(g: Game, c: Card): number { return g.raw(c) + sum(this.cards.get(c.uid)); }
  /** Whatever a card did for itself went with its old painting. That isn't a loss. */
  repainted(uid: number): void { this.cards.get(uid)?.delete(String(uid)); }

  /** What a side has in each room by itself, going by what has been shown. */
  private gross(g: Game, s: Side): number[] {
    return this.rooms.map((sides, r) => {
      let v = 0, times = 1;
      for (const c of g.at(r, s)) v += this.power(g, c);
      for (const [key, n] of sides[s]) if (key[0] === 'x') times *= n; else v += n;
      return v > 0 ? v * times : v;
    });
  }
  /** What each room has when that is shared out evenly. */
  private shared(own: number[]): number { return Math.floor(own.reduce((a, b) => a + b, 0) / 3); }

  /** Work out the totals again. */
  count(g: Game): [number, number][] {
    for (const s of [0, 1] as Side[]) {
      const own = this.gross(g, s), level = this.level[s] !== undefined, all = this.shared(own);
      // In the step that starts or ends the sharing, you first see what every room has by itself, and then how it evens out.
      // Somebody who only looks in, and is sent home in the same step, changes nothing.
      const turns = level !== (this.evens?.[s] ?? !!g.leveller(s));
      own.forEach((mine, r) => {
        const v = level ? all : mine, was = this.totals[r][s], end = (turns ? undefined : this.aim?.[r][s]) ?? v;
        this.totals[r][s] = end >= was ? Math.max(was, Math.min(v, end)) : Math.min(was, Math.max(v, end));
      });
    }
    return this.totals;
  }

  /** The step is over: what ongoing effects have changed on each card. Counts as shown from now on. */
  settleCards(g: Game): CardShift[] {
    const out: CardShift[] = [], on = g.table();
    for (const uid of this.cards.keys()) if (!on.some((c) => c.uid === uid)) this.cards.delete(uid);
    for (const c of on) {
      const now = partsOf(g, c), x = compare(this.cards.get(c.uid), now);
      this.cards.set(c.uid, now);
      if (x.n) out.push({ uid: c.uid, ...x });
    }
    return out;
  }
  /** The same for what each side gets in a room on top of its cards. */
  settleRooms(g: Game): RoomShift[] {
    const out: RoomShift[] = [];
    this.rooms.forEach((sides, room) => {
      for (const side of [0, 1] as Side[]) {
        const was = sides[side], now = bonusOf(g, room, side), only = (p: Parts, x: boolean): Parts => new Map([...p].filter(([k]) => (k[0] === 'x') === x).map(([k, n]) => [k.replace('x', ''), n]));
        const add = compare(only(was, false), only(now, false)), product = (p: Parts) => [...only(p, true).values()].reduce((a, n) => a * n, 1), times = product(now);
        const by = times === product(was) ? null : compare(only(was, true), only(now, true));
        sides[side] = now;
        if (by) out.push({ room, side, times, ...by, n: times - product(was) });
        if (add.n) out.push({ room, side, ...add });
      }
    });
    // Sharing Power out evenly comes last, on top of everything else a room has. While it goes on, every room simply moves along with the others.
    for (const side of [0, 1] as Side[]) {
      const was = this.level[side], now = g.leveller(side)?.uid, begins = was === undefined;
      this.level[side] = now;
      if (begins === (now === undefined)) continue;
      const own = this.gross(g, side), all = this.shared(own), by = begins ? [String(now)] : [];
      own.forEach((mine, room) => { const n = begins ? all - mine : mine - all; if (n) out.push({ room, side, n, givers: by, fresh: by, from: [String(begins ? now : was)] }); });
    }
    return out;
  }
}
