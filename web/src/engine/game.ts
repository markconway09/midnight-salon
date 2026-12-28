import { tr, trn } from '../lang';
import { ARCANA, CARDS, COLLECTION, type Display, PAINTINGS, SENSES, STRAYS, augmented, dreamt, stoned } from './cards';
import { HOUSE, type HouseRule } from './house';
import { DARK_ROOM, ROOMS } from './rooms';
import {
  type Card, type Clash, type EventType, type GameEvent, type Intent, type Notice, type Player, type Room, type Side, type State,
  DECK_SIZE, HAND_LIMIT, HOURS, ROOM_SPACES, other,
} from './types';

const newPlayer = (): Player => ({
  deck: [], hand: [], discard: [], destroyed: [], banished: [], candles: 0, purse: 0, bonus: 0, next: 0, finale: 0, taxHour: 0,
  raised: false, stats: { destroyed: 0, discarded: 0, moved: 0, returned: 0, unveils: 0, touches: 0, commissions: 0, sketches: 0, repaints: 0, distorts: 0, duels: 0, drained: 0, full: 0 }, history: [],
  lastDisplay: '', hunt: 0, wide: 0, playedThisHour: 0, fullHour: 0, flatHour: 0, last: 0, before: 0, safeHour: 0, safeBy: 0, vows: [], read: '', senses: [], calls: [],
});

const newRoom = (def: string): Room => ({ def, open: false, cards: [[], []], sketches: [[], []], played: [0, 0], line: [[], []], lock: [0, 0], snares: [], mark: [0, 0] });

/** Costs that the Nightmare raises don't go any higher than this. */
const TAX_TOP = 6;
/** How often one Unveil can happen inside another of the same card, like a King Solomon who copies a King Solomon. Without an end, some would never finish. */
const CHAIN = 3;
/** Cards you start with, before you draw for hour 1. */
const OPENING = 3;

/** Card ids with spaces between, each of them once. */
const chain = (...ids: string[]): string => [...new Set(ids.join(' ').split(' ').filter(Boolean))].join(' ');

const copyCards = (cs: Card[]): Card[] => cs.map((c) => ({ ...c }));

export function cloneState(s: State): State {
  const player = (p: Player): Player => ({
    ...p, deck: copyCards(p.deck), hand: copyCards(p.hand), discard: copyCards(p.discard),
    destroyed: copyCards(p.destroyed), banished: copyCards(p.banished), stats: { ...p.stats }, history: p.history.slice(), vows: p.vows.map((v) => ({ ...v })),
    senses: p.senses.slice(), calls: p.calls.map((x) => ({ ...x })),
  });
  return {
    ...s,
    players: [player(s.players[0]), player(s.players[1])],
    rooms: s.rooms.map((r) => ({
      ...r, cards: [copyCards(r.cards[0]), copyCards(r.cards[1])],
      sketches: [copyCards(r.sketches[0]), copyCards(r.sketches[1])], played: [r.played[0], r.played[1]], line: [r.line[0].slice(), r.line[1].slice()],
      lock: [r.lock[0], r.lock[1]], snares: r.snares.map((x) => ({ ...x })), mark: [r.mark[0], r.mark[1]],
    })),
    queue: s.queue.map((q) => ({ ...q })), held: s.held.map((x) => ({ ...x })), veil: { ...s.veil },
    result: s.result && { ...s.result },
  };
}

/** Power a side has in a room on top of its cards: `n` is added, and `by` multiplies the lot. */
export interface Bonus { from: Source; n?: number; by?: number }
/** Where a bonus comes from: a card, the room it's in, the house rule, or the card's own augment. */
export type Source = Card | 'room' | 'house' | 'extra';

/** What a card was given in a draft: a change to its Cost and Power, new numbers under those, and an augment. */
export interface Boost { cost: number; power: number; sets?: [cost: number, power: number]; extra?: string }
export type Boosts = Record<string, Boost>;
export interface Setup {
  seed: number;
  decks: [string[], string[]];
  rooms?: string[];
  house?: string;
  /** What each deck's cards were given in a draft, by card. */
  boosts?: [Boosts, Boosts];
  /** The decks are in the order they'll be drawn, instead of shuffled. Only the tutorial does this. */
  stacked?: boolean;
}

/**
 * The whole rule set. It is deterministic for a given seed and list of intents, and knows nothing
 * about the screen: every change is recorded as an event carrying a snapshot for the UI to play back.
 */
export class Game {
  events: GameEvent[] = [];
  /** Whose ability is running, so the screen can show where each effect comes from. */
  private actor: { src?: number; srcRoom?: number } = {};
  /** Counts the steps of a match: a card played, touched or ticking, a room acting, and so on. Everything one of them sets off belongs to it. */
  private beat = 0;
  private step(): void { this.beat++; }
  /** Whose Unveil abilities are happening right now, outermost first: which ability, and its card with every copy made of that one meanwhile. */
  private trail: { id: string; kin: Set<number> }[] = [];
  /** Cards whose Touch is happening right now, so two of them can’t go on using each other’s for ever. */
  private hands = new Set<number>();
  /** The room each card that left the table this hour was in. */
  private left = new Map<number, number>();

  constructor(public s: State, public recording = false) {}

  /** A table with nothing on it, where every room is open from the start and nobody runs out of candles. */
  static bare(seed: number, rooms?: string[]): Game {
    const g = new Game({ bench: true, rng: seed >>> 0, nextUid: 1, hour: 1, players: [newPlayer(), newPlayer()], rooms: [], first: 0, stake: 1, pending: 0, queue: [], held: [], veil: { hour: 0, by: 0 }, house: '', result: null });
    g.s.rooms = (rooms ?? g.shuffle(Object.keys(ROOMS)).slice(0, 3)).map((def) => ({ ...newRoom(def), open: true }));
    for (const p of g.s.players) p.candles = p.purse = 1;
    g.s.first = g.coin();
    return g;
  }

  static create({ seed, decks, rooms, house = '', boosts, stacked }: Setup, recording = false): Game {
    const g = new Game({
      rng: seed >>> 0, nextUid: 1, hour: 0, players: [newPlayer(), newPlayer()], rooms: [],
      first: 0, stake: HOUSE[house]?.stake ?? 1, pending: 0, queue: [], held: [], veil: { hour: 0, by: 0 }, house, result: null,
    }, recording);
    const opening = OPENING + (g.house?.cards ?? 0);
    const pool = g.shuffle(Object.keys(ROOMS));
    g.s.rooms = (rooms ?? pool.slice(0, 3)).map(newRoom);
    for (const side of [0, 1] as Side[]) {
      if (decks[side].length !== DECK_SIZE) throw new Error(`A deck needs ${DECK_SIZE} cards.`);
      g.s.players[side].deck = (stacked ? decks[side] : g.shuffle(decks[side])).map((id) => g.make(side, id, false)); // shuffled first, so uids say nothing about the list
      for (const c of g.s.players[side].deck) {
        const x = boosts?.[side][c.def];
        if (!x) continue;
        c.costMod = x.cost; c.mod = x.power;
        if (x.sets) { c.printed = x.sets; [c.cost, c.base] = x.sets; }
        if (x.power) c.gift = x.power;
        if (x.extra) c.extra = x.extra;
      }
      // Some cards bring others along. Those are shuffled in with the rest.
      const p = g.s.players[side], extra: Card[] = [];
      for (const c of p.deck) g.by(c, () => { for (const id of CARDS[c.def].brings ?? []) extra.push(g.make(side, id)); });
      if (extra.length) p.deck = g.shuffle([...p.deck, ...extra]);
      // A few always turn up at the same time: in the opening hand, or as the card you draw in a certain hour.
      const when = (c: Card) => { const d = g.def(c); return d.opens ? 0 : d.due ? 1 : 2; };
      if (p.deck.some((c) => when(c) < 2)) {
        const [first, due, rest] = [0, 1, 2].map((n) => p.deck.filter((c) => when(c) === n));
        p.deck = [...first, ...rest];
        for (const c of due) p.deck.splice(opening + CARDS[c.def].due! - 1, 0, c);
      }
      for (let i = 0; i < opening; i++) g.s.players[side].hand.push(g.s.players[side].deck.shift()!);
    }
    g.startHour();
    return g;
  }

  clone(recording = false): Game { return new Game(cloneState(this.s), recording); }

  takeEvents(): GameEvent[] { const e = this.events; this.events = []; return e; }

  emit(t: EventType, data: Partial<GameEvent> = {}): void {
    if (this.recording) this.events.push({ t, beat: this.beat, ...this.actor, ...data, snap: cloneState(this.s) });
  }

  private as(actor: Game['actor'], f: () => void): void {
    const before = this.actor;
    this.actor = actor;
    f();
    this.actor = before;
  }
  private by(c: Card, f: () => void): void { this.as({ src: c.uid }, f); }

  // ---- randomness -------------------------------------------------------------------------------

  rnd(): number {
    this.s.rng = (this.s.rng + 0x6d2b79f5) >>> 0;
    let t = this.s.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(n: number): number { return Math.floor(this.rnd() * n); }
  pick<T>(xs: readonly T[]): T | undefined { return xs.length ? xs[this.int(xs.length)] : undefined; }
  shuffle<T>(xs: readonly T[]): T[] {
    const a = xs.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = this.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // ---- lookups ----------------------------------------------------------------------------------

  def(c: Card) {
    if (c.stone) return stoned(c.def);
    const d = c.dream ? dreamt(c.def, c.dream) : CARDS[c.def];
    return c.extra ? augmented(d, c.extra) : d;
  }
  /** Does this card have that augment, and is it working? A card that loses its abilities loses this one with them. */
  has(c: Card, augment: string): boolean { return c.extra === augment && !c.stone; }
  /** Show that what comes next is the augment's doing. */
  shine(c: Card): void { this.emit('extra', { uid: c.uid }); }
  /** The card whose abilities this one has: itself, unless it's dreaming. */
  acts(c: Card): string { return c.dream || c.def; }
  /** Sketches have no Power, take no space and are banished once used. */
  isSketch(c: Card): boolean { return !!CARDS[c.def].sketch; }
  roomDef(r: number) { return ROOMS[this.s.rooms[r].def] ?? DARK_ROOM; }
  /** Room rule, or undefined while the room is still dark. */
  rule(r: number) { return this.s.rooms[r].open ? this.roomDef(r) : undefined; }
  player(side: Side): Player { return this.s.players[side]; }
  /** What the house rule changes, if this match has one. */
  get house(): HouseRule | undefined { return HOUSE[this.s.house]; }

  at(room: number, side: Side): Card[] { return this.s.rooms[room].cards[side].filter((c) => c.revealed); }
  table(side?: Side): Card[] {
    const out: Card[] = [];
    for (const r of this.s.rooms) {
      if (side !== 1) for (const c of r.cards[0]) if (c.revealed) out.push(c);
      if (side !== 0) for (const c of r.cards[1]) if (c.revealed) out.push(c);
    }
    return out;
  }
  /** Cards in a room, on one side or on both. A card that’s still face down takes up its place like any other, so it counts. */
  count(room: number, side?: Side): number { const { cards } = this.s.rooms[room]; return side === undefined ? cards[0].length + cards[1].length : cards[side].length; }
  /** All the cards a side has on the table, face-down ones included. */
  crowd(side: Side): number { return [0, 1, 2].reduce((n, r) => n + this.count(r, side), 0); }
  /**
   * The room a card's abilities happen in. An ability that has started always finishes, so a card that is destroyed
   * or sent away halfway through goes on from the lost pile (or the hand) as if it were still hanging there.
   */
  spot(c: Card): number { return c.room >= 0 ? c.room : this.left.get(c.uid) ?? -1; }
  allies(c: Card): Card[] { const r = this.spot(c); return r < 0 ? [] : this.at(r, c.owner).filter((x) => x.uid !== c.uid); }
  enemies(c: Card): Card[] { const r = this.spot(c); return r < 0 ? [] : this.at(r, other(c.owner)); }
  find(uid: number): Card | undefined {
    for (const r of this.s.rooms) for (const cs of [...r.cards, ...r.sketches]) for (const c of cs) if (c.uid === uid) return c;
    for (const p of this.s.players) for (const z of [p.hand, p.deck, p.discard, p.destroyed, p.banished]) for (const c of z) if (c.uid === uid) return c;
    return undefined;
  }

  raw(c: Card): number { return c.base + c.mod; }
  /** Every card with the most of something. Cards that tie are all in it: “card(s)” in a text. */
  most(cs: Card[], of: (c: Card) => number): Card[] { const n = cs.map(of), top = Math.max(...n); return cs.filter((_, i) => n[i] === top); }
  least(cs: Card[], of: (c: Card) => number): Card[] { return this.most(cs, (c) => -of(c)); }
  strongest(cs: Card[]): Card[] { return this.most(cs, (c) => this.power(c)); }
  weakest(cs: Card[]): Card[] { return this.least(cs, (c) => this.power(c)); }
  /** Just one of the cards that tie, at random: “card” in a text. */
  one(cs: Card[]): Card[] { return cs.length > 1 ? [this.pick(cs)!] : cs; }
  /** The Cost abilities go by on the table: the printed one, whatever a card was discounted to. A Distorted card has a new Cost, so that one counts. */
  price(c: Card): number { return c.distorts % 2 ? Math.max(0, c.cost + c.costMod) : c.cost; }
  /** Power a card would gain from being Distorted. Below 0, it would lose some. */
  gain(c: Card): number { return Math.max(0, c.cost + c.costMod) - this.raw(c); }
  /** Your card that was played here most recently, out of those still hanging here. */
  latest(c: Card): Card | undefined {
    const r = this.spot(c), here = this.allies(c);
    return r < 0 ? undefined : this.s.rooms[r].line[c.owner].map((uid) => here.find((x) => x.uid === uid)).filter(Boolean).at(-1);
  }

  sameCost(c: Card): string[] { return STRAYS.filter((d) => d.cost === this.price(c) && d.id !== c.def).map((d) => d.id); }
  oneCosts(): string[] { return COLLECTION.filter((d) => d.cost === 1).map((d) => d.id); }

  spaces(room: number): number { return Math.min(this.rule(room)?.spaces ?? ROOM_SPACES, this.house?.spaces ?? ROOM_SPACES); }
  hasSpace(room: number, side: Side): boolean { return this.s.rooms[room].cards[side].length < this.spaces(room); }
  otherRooms(room: number): number[] { return [0, 1, 2].filter((r) => r !== room); }

  // ---- power and cost ---------------------------------------------------------------------------

  displayOn(c: Card): boolean {
    return c.revealed && c.room >= 0 && !c.snuffed && !!this.def(c).display && !this.rule(c.room)?.noDisplay;
  }
  /** Is any copy of this On Display card working for the given side (optionally in one room)? */
  active(id: string, side: Side, room?: number): Card | undefined {
    return this.table(side).find((c) => (room === undefined || c.room === room) && this.plays(c, id));
  }
  /** Is this card using that On Display ability, whether it's its own or one it apes? */
  plays(c: Card, id: string): boolean {
    if (!this.displayOn(c)) return false;
    return this.acts(c) === id || (!!this.def(c).display!.apes && this.models(c).some((e) => this.acts(e) === id));
  }
  /** The enemy cards an ape takes its abilities from. Two apes find nothing to copy in each other. */
  private models(c: Card): Card[] { return this.table(other(c.owner)).filter((e) => this.displayOn(e) && !this.def(e).display!.apes); }
  /** How many times a card's On Display ability counts. */
  private repeats(c: Card): number {
    let n = this.has(c, 'permanent-exhibition') ? 2 : 1;
    for (const a of this.s.rooms[c.room].cards[c.owner]) if (a.uid !== c.uid && this.def(a).display && this.plays(a, 'grand-gallery')) n *= 2;
    return n;
  }
  /** The On Display abilities a card is using right now. One that counts twice is in the list twice. */
  shown(c: Card): Display[] {
    if (!this.displayOn(c)) return [];
    const own = this.def(c).display!;
    const out = own.apes ? this.models(c).map((e) => this.def(e).display!) : [own], n = this.repeats(c);
    return n === 1 ? out : Array.from({ length: n }, () => out).flat();
  }
  /** Has this side raised the stakes, or does it hold an ace that says so? */
  staked(side: Side): boolean { return this.player(side).raised || !!this.active('ace-up-sleeve', side); }
  /** The same, and shows the ace at work when it's the reason. */
  bluff(c: Card): boolean {
    if (this.player(c.owner).raised) return true;
    const ace = this.active('ace-up-sleeve', c.owner);
    if (ace) this.by(ace, () => this.emit('assist', { uid: c.uid }));
    return !!ace;
  }
  /** Power each of this side's cards gains as it starts a duel. */
  arms(side: Side): number { return this.lent(side, (x) => x.duel); }
  /** Cards this side's hand can hold. */
  holds(side: Side): number { return HAND_LIMIT + this.player(side).wide + this.lent(side, (x) => x.hand); }
  /** This side's hand can hold more cards for the rest of the match. */
  widen(side: Side, n: number): void { this.player(side).wide += n; this.emit('widen', { side, n }); }
  private full(side: Side): boolean { return this.player(side).hand.length >= this.holds(side); }
  /** Something this side's On Display abilities add up. `but` is a card that doesn't count its own. */
  private lent(side: Side, of: (x: Display) => number | undefined, but?: Card): number {
    return this.table(side).reduce((n, a) => n + (this.def(a).display && a.uid !== but?.uid ? this.shown(a).reduce((m, x) => m + (of(x) ?? 0), 0) : 0), 0);
  }
  /**
   * The enemy card this one faces: the one in the same place in the row. If nothing is there, or that card is still face down, the nearest
   * one steps in. A card that isn't in the room yet would take the next free place.
   */
  facing(c: Card, room = this.spot(c)): Card | undefined {
    if (room < 0) return undefined;
    const { cards } = this.s.rooms[room], row = cards[c.owner], at = row.findIndex((x) => x.uid === c.uid), place = at < 0 ? row.length : at;
    let best: Card | undefined, gap = Infinity;
    cards[other(c.owner)].forEach((e, i) => { if (e.revealed && Math.abs(i - place) < gap) { best = e; gap = Math.abs(i - place); } });
    return best;
  }
  /** Is the Night Watch on for this side? Then nothing at all destroys, moves, returns or weakens its cards, and the opponent can't steal or change them either. */
  guarded(side: Side): boolean { return !!this.active('night-watch', side); }
  /** The card that keeps this side's cards from being destroyed in this room: the Night Watch looks after its own side everywhere, Saint Florian after both sides of his room, and a card like Pandora for one hour. */
  private keeper(side: Side, room: number): Card | undefined { const p = this.player(side); return (p.safeHour === this.s.hour ? this.find(p.safeBy) : undefined) ?? this.active('night-watch', side) ?? this.active('saint-florian', 0, room) ?? this.active('saint-florian', 1, room); }
  /** Whether an ability can move this card. Its player may still move it by hand if it's only the Night Watch that's in the way. */
  movable(c: Card): boolean { return this.loose(c) && !this.guarded(c.owner); }

  private settle(n: number, target: Card): number {
    if (n >= 0) return n;
    const d = this.def(target);
    if (d.steady || (target.room >= 0 && this.rule(target.room)?.calm)) return 0;
    if (this.guarded(target.owner)) return 0;
    return d.defiant ? -n : n;
  }

  /**
   * A card's Power right now. It's worked out afresh every time, so ongoing effects always count the cards that are there.
   * `tell` hears about each part beyond the card's own lasting Power, and which card or room it comes from.
   */
  power(c: Card, tell?: (n: number, from: Source) => void): number {
    let v = this.raw(c);
    if (c.room < 0 || !c.revealed) return v;
    const add = (n: number, from: Source) => { v += n; if (n) tell?.(n, from); };
    for (const src of this.table()) {
      const d = this.def(src).display;
      if (d?.power || d?.apes) for (const x of this.shown(src)) if (x.power) add(this.settle(x.power(this, src, c), c), x.thanks?.(this, src) ?? src);
    }
    const rule = this.rule(c.room);
    if (rule?.power) add(this.settle(rule.power(this, c.room, c), c), 'room');
    if (this.house?.small && this.price(c) <= this.house.small) add(1, 'house');
    if (this.has(c, 'group-portrait')) add(this.count(c.room, c.owner) - 1, 'extra');
    const own = this.def(c).display;
    if (own?.mult || own?.apes) for (const x of this.shown(c)) if (x.mult) add(v * x.mult(this, c) - v, c);
    return v;
  }
  /** Everything ongoing that changes a card's Power, by where it comes from. */
  parts(c: Card): { n: number; from: Source }[] {
    const out: { n: number; from: Source }[] = [];
    this.power(c, (n, from) => out.push({ n, from }));
    return out;
  }

  total(room: number, side: Side): number {
    let v = 0;
    for (const c of this.at(room, side)) v += this.power(c);
    return this.withBonuses(v, this.bonuses(room, side));
  }
  /** What a side has in a room beyond the Power of its cards: Power to add, then anything that multiplies the lot. */
  bonuses(room: number, side: Side): Bonus[] {
    const add: Bonus[] = [], times: Bonus[] = [];
    for (const src of this.table(side)) {
      const d = this.def(src).display;
      if (!d?.room && !d?.times && !d?.apes) continue;
      for (const x of this.shown(src)) {
        const n = x.room?.(this, src, room) ?? 0, by = x.times?.(this, src, room) ?? 1;
        if (n) add.push({ from: src, n });
        if (by !== 1) times.push({ from: src, by });
      }
    }
    const n = this.rule(room)?.side?.(this, room, side) ?? 0;
    if (n) add.push({ from: 'room', n });
    return [...add, ...times];
  }
  /** A total below zero isn't multiplied: that would punish the card for hanging there. */
  withBonuses(v: number, list: Bonus[]): number { return list.reduce((a, b) => (b.by ? (a > 0 ? a * b.by : a) : a + (b.n ?? 0)), v); }
  totals(): [number, number][] {
    return this.s.rooms.map((_, r) => [this.total(r, 0), this.total(r, 1)]);
  }
  /** The card that wins this room for a side whatever the Power in it, if that side has one. */
  claimant(room: number, side: Side): Card | undefined {
    return this.at(room, side).find((c) => this.def(c).display && this.shown(c).some((x) => x.claims?.(this, c)));
  }
  /** The side that wins a room whatever the Power in it. If both of them can say so, it goes by Power after all. */
  claim(room: number): Side | null {
    const a = !!this.claimant(room, 0);
    return a === !!this.claimant(room, 1) ? null : a ? 0 : 1;
  }
  /** The card that wins every tie for its side. With one on each side, a tie is a tie again. */
  trump(): Card | undefined {
    const [a, b] = ([0, 1] as Side[]).map((side) => this.table(side).find((c) => this.def(c).display && this.shown(c).some((x) => x.ties)));
    return a && b ? undefined : a ?? b;
  }
  /** Whether this side wins with one number against another: 1 if it does, −1 if it loses and 0 for a draw. */
  outdoes(side: Side, mine: number, theirs: number): number { const ace = mine === theirs ? this.trump() : undefined; return ace ? (ace.owner === side ? 1 : -1) : Math.sign(mine - theirs); }
  /** The side that's winning a room right now, or null when it's level. */
  winning(room: number): Side | null {
    const claim = this.claim(room);
    if (claim !== null) return claim;
    const n = this.total(room, 0) - this.total(room, 1);
    return n > 0 ? 0 : n < 0 ? 1 : (this.s.rooms[room].open ? this.trump()?.owner : null) ?? null;
  }
  /** Rooms the first side is winning, less the ones the other side is. */
  private lead(): number { return [0, 1, 2].reduce((n, r) => { const w = this.winning(r); return n + (w === null ? 0 : w ? -1 : 1); }, 0); }

  /** What a card costs to play. `cuts` off leaves out what your cards on the table take off it. */
  costOf(c: Card, room?: number, cuts = true): number {
    if (c.free && c.free === this.s.hour) return 0;
    let v = c.cost + c.costMod + (this.def(c).costShift?.(this, c) ?? 0);
    if (this.house?.thrift && c.cost >= this.house.thrift) v = Math.min(v, Math.max(1, v - 1));
    if (this.player(c.owner).taxHour === this.s.hour && v < TAX_TOP) v += 1;
    v = Math.max(0, v);
    if (this.player(c.owner).flatHour === this.s.hour) v = 4;
    if (cuts) for (const x of this.discounts(c)) v = Math.min(v, Math.max(1, v + x.n));
    const shift = room === undefined ? 0 : this.rule(room)?.cost ?? 0;
    return shift < 0 ? Math.min(v, Math.max(1, v + shift)) : v + shift;
  }

  /** Your cards on the table that make a card in your hand cheaper. They never bring it below 1. */
  discounts(c: Card): { from: Card; n: number }[] {
    const out: { from: Card; n: number }[] = [];
    if (c.room >= 0 && c.revealed) return out;
    for (const src of this.table(c.owner)) {
      const d = this.def(src).display;
      if (d?.cost || d?.apes) for (const x of this.shown(src)) { const n = x.cost?.(this, src, c) ?? 0; if (n) out.push({ from: src, n }); }
    }
    return out;
  }

  // ---- planning ---------------------------------------------------------------------------------

  /** Why this card can't be played there, or null when it can. */
  whyNotPlay(side: Side, c: Card, room: number): string | null {
    const r = this.s.rooms[room], rule = this.rule(room);
    if (!this.isSketch(c) && !this.hasSpace(room, side)) return tr('Your side of this room is full.');
    if (r.lock[side] === this.s.hour) return tr('You’re kept out of this room this hour.');
    if (rule?.limit && r.played[side] >= rule.limit) return tr('{rule} only takes one card from you each hour.', { rule: rule.name });
    const catcher = this.player(side).playedThisHour ? this.active('lightning-catcher', side) : undefined;
    if (catcher) return tr('{cards} only lets you play one card each hour.', { cards: CARDS[catcher.def].name });
    if (this.def(c).needsEmpty && r.cards[side].length) return tr('{card} needs a room where you have no cards.', { card: this.def(c).name });
    const cost = this.costOf(c, room);
    if (cost <= 2 && this.active('gate-angel', other(side), room)) return tr('The Gate Angel bars cards that cost 2 or less.');
    if (!this.s.bench && cost > this.player(side).candles) return trn(cost, 'Costs {n} candle. You have {candles}.', 'Costs {n} candles. You have {candles}.', { candles: this.player(side).candles });
    return null;
  }

  /** What this card would lose if it were played there. Shown to the player before they let go of it. */
  clashes(c: Card, room: number): Clash[] {
    const own = this.def(c), hush = own.sketch || own.plain ? undefined : this.hush(c), d = hush ? stoned(c.def) : own;
    const rule = this.rule(room), foe = other(c.owner), out: Clash[] = [];
    const stop = (what: Clash['what'], text: string, by?: Card) => { out.push({ what, text, by: by?.uid }); };
    const watch = this.active('night-watch', c.owner), keeper = this.keeper(c.owner, room);
    const held = () => {
      if (d.upsets === 'move' && watch) stop('pinned', tr('{cards} won’t let your cards be moved', { cards: CARDS[watch.def].name }), watch);
      // A card that waits for the next one you play doesn't mind who looks after its own room.
      const by = d.burns ? watch : keeper;
      if (d.upsets === 'destroy' && by) stop('spared', tr('{cards} won’t let your cards be destroyed', { cards: CARDS[by.def].name }), by);
    };
    if (d.sketch) {
      const dog = this.active('cerberus', foe);
      if (dog) stop('sketch', tr('Cerberus will stop this Sketch'), dog); else held();
      return out;
    }
    if (hush) stop('stone', tr('{cards} will take its abilities', { cards: CARDS[hush.def].name }), hush);
    if (c.veiled || this.veiler(c, room)) stop('veil', tr('It will stay face down until the end of the last hour'));
    if (d.unveil) {
      const pump = this.pump(room);
      if (rule?.noUnveil) stop('unveil', tr('Its Unveil won’t happen here'));
      else if (pump) stop('unveil', tr('The Vacuum Philosopher will stop its Unveil'), pump);
    }
    if (rule?.noDisplay && d.display) stop('display', tr('Its On Display won’t work here'));
    if (rule?.sealed && (d.mobile || d.shifts || this.borrowed(c))) stop('pinned', d.mobile || this.borrowed(c) ? tr('It won’t be able to leave') : tr('Cards here can’t leave'));
    if (rule?.forget && d.later) stop('stone', tr('It will lose its abilities'));
    if (rule?.swaps) stop('change', tr('It will turn into another card'));
    if (!out.some((x) => x.what === 'unveil')) held();
    // Those two look after themselves as well, from the moment they're face up.
    const keeps = (id: string) => !!d.display && !rule?.noDisplay && this.acts(c) === id, safe = !!watch || keeps('night-watch');
    if (rule?.rejects && this.loose(c) && !safe) stop('back', tr('It will go back to your hand'));
    if (!safe && !keeper && !keeps('saint-florian')) {
      const king = d.steady || d.slips ? undefined : this.pyre(c);
      const snare = d.steady || d.slips || out.some((x) => x.what === 'veil') || this.ahead(c, room) ? undefined : this.snared(room, c.owner), fire = snare && this.find(snare.by);
      if (king) stop('doom', tr('{cards} will destroy it', { cards: CARDS[king.def].name }), king);
      // The Sketch behind it is gone by now, so it's the room that shows it.
      else if (fire) stop('doom', tr('{cards} will destroy it', { cards: CARDS[fire.def].name }));
      else if (rule?.dooms?.(this, room, c.owner) && !this.ahead(c, room)) stop('doom', tr('It will be destroyed'));
    }
    if (rule?.crosses?.(this, room, c.owner) && !this.ahead(c, room) && this.loose(c) && !safe && this.hasSpace(room, foe)) stop('cross', tr('It will change sides'));
    return out;
  }

  /** The card that lets no air into this room, whoever's it is, so nobody's Unveil happens there. */
  private pump(room: number): Card | undefined { return this.active('vacuum-philosopher', 0, room) ?? this.active('vacuum-philosopher', 1, room); }

  /** Is another of this side's cards already waiting here, face down, to be turned over before this one? */
  private ahead(c: Card, room: number): boolean {
    for (const q of this.s.queue) {
      if (q.uid === c.uid) return false;
      const x = q.side === c.owner && q.kind === 'play' ? this.find(q.uid) : undefined;
      if (x && !x.revealed && x.room === room && !this.isSketch(x) && !this.veiler(x, room)) return true;
    }
    return false;
  }

  /** A card of the same side that will take this one's abilities as it's revealed, going by the order cards were played in. */
  hush(c: Card): Card | undefined {
    const vow = this.player(c.owner).vows.find((v) => v.what === 'stone');
    let by = vow && this.find(vow.uid);
    for (const q of this.s.queue) {
      if (q.side !== c.owner || q.kind !== 'play') continue;
      if (q.uid === c.uid) break;
      const x = this.find(q.uid);
      if (x && !x.revealed && !this.isSketch(x) && !this.veiler(x, x.room)) by = !by && this.def(x).hushes && !this.rule(x.room)?.noUnveil ? x : undefined;
    }
    return by;
  }

  /** A card of the same side that is waiting to destroy the next one played, if that's this one. */
  private pyre(c: Card): Card | undefined {
    const vow = this.player(c.owner).vows.find((v) => v.what === 'burn');
    let by = vow && this.find(vow.uid);
    for (const q of this.s.queue) {
      if (q.side !== c.owner) continue;
      if (q.uid === c.uid) break;
      const x = this.find(q.uid);
      if (!x) continue;
      if (q.kind === 'touch') { if (this.def(x).burns) by = x; }
      else if (q.kind === 'play' && !x.revealed && !this.isSketch(x) && !this.veiler(x, x.room)) by = undefined;
    }
    return by;
  }

  /**
   * What keeps a card played in this room face down until the end of the last hour: one of your own cards there, or everyone's agreement for
   * this hour. While you plan, a card waiting to be turned over before this one counts too. In the last hour there's nothing left to wait for.
   */
  veiler(c: Card, room: number): Card | true | undefined {
    if (this.s.hour >= this.dawn || this.isSketch(c)) return undefined;
    if (this.s.veil.hour === this.s.hour) return this.find(this.s.veil.by) ?? true;
    const lady = this.table(c.owner).find((a) => a.room === room && a.uid !== c.uid && this.displayOn(a) && this.shown(a).some((x) => x.veils));
    if (lady) return lady;
    for (const q of this.s.queue) {
      if (q.uid === c.uid) break;
      const x = q.side === c.owner && q.kind === 'play' ? this.find(q.uid) : undefined;
      if (x && !x.revealed && !x.veiled && x.room === room && this.def(x).display?.veils && !this.rule(room)?.noDisplay && !this.hush(x)) return x;
    }
    return undefined;
  }

  canMoveAtAll(c: Card): boolean {
    if (!c.revealed || c.room < 0 || c.movedHour === this.s.hour || !this.loose(c)) return false;
    return this.roams(c) || this.borrowed(c) || !!this.called(c).length;
  }
  /** It's On Tour and hasn't used its move yet. */
  private borrowed(c: Card): boolean { return this.has(c, 'on-tour') && !c.lent; }
  /** It can move to either of the other rooms this hour, on its own account or because of what's around it. */
  private roams(c: Card): boolean {
    const d = this.def(c);
    return d.mobile === 'always' || (d.mobile === 'once' && c.mark === 0) || (d.mobile === 'gathered' && !!(c.mark & (1 << this.s.hour))) || !!this.rule(c.room)?.mobile
      || this.allies(c).some((a) => this.plays(a, 'flying-carpet'));
  }
  /** Moves that one of this side's cards may make this hour because something called it to a room, or away from the one it's in. */
  private called(c: Card, room?: number) {
    return this.player(c.owner).calls.filter((x) => x.hour === this.s.hour && x.by !== c.uid && (x.away ? x.room === c.room : x.room !== c.room && (room === undefined || x.room === room)));
  }
  /** Next hour, this side can move one of its other cards to the room this card is in, or `away` from there. */
  call(c: Card, away = false): void {
    const room = this.spot(c);
    if (room < 0 || this.s.hour >= this.dawn) return;
    this.player(c.owner).calls.push({ room, hour: this.s.hour + 1, by: c.uid, ...(away ? { away } : {}) });
    this.emit('call', { uid: c.uid, room, side: c.owner, ...(away ? { away } : {}) });
  }
  /** Nothing pins this card in place. */
  loose(c: Card): boolean { return !this.def(c).anchored && !(c.room >= 0 && this.rule(c.room)?.sealed); }

  whyNotMove(c: Card, room: number): string | null {
    if (!this.canMoveAtAll(c)) return tr('This card can’t move this hour.');
    if (room === c.room) return tr('It is already here.');
    if (!this.roams(c) && !this.borrowed(c) && !this.called(c, room).length) return tr('This hour, it can only move to {room}.', { room: this.roomDef(this.called(c)[0].room).name });
    if (!this.hasSpace(room, c.owner)) return tr('Your side of this room is full.');
    return null;
  }

  whyNotTouch(c: Card): string | null {
    if (!this.def(c).touch || !c.revealed || c.room < 0) return tr('This card has nothing to touch.');
    if (c.touched) return tr('This card has already been touched.');
    if (this.s.queue.some((q) => q.kind === 'touch' && q.uid === c.uid)) return tr('You’re already touching this card.');
    return null;
  }

  /** Commit one planned action face down. Returns false when it isn't legal. */
  stage(side: Side, i: Intent): boolean {
    const p = this.player(side);
    if (i.type === 'touch') {
      const c = this.table(side).find((x) => x.uid === i.uid);
      if (!c || this.whyNotTouch(c)) return false;
      this.s.queue.push({ side, uid: c.uid, kind: 'touch' });
      return true;
    }
    if (!(i.room >= 0 && i.room < 3)) return false;
    if (i.type === 'play') {
      const at = p.hand.findIndex((c) => c.uid === i.uid);
      if (at < 0 || this.whyNotPlay(side, p.hand[at], i.room)) return false;
      const c = p.hand[at];
      const paid = this.costOf(c, i.room);
      p.candles = Math.max(0, p.candles - paid);
      p.hand.splice(at, 1);
      c.room = i.room;
      c.revealed = false;
      p.playedThisHour++;
      const r = this.s.rooms[i.room];
      r.played[side]++;
      (this.isSketch(c) ? r.sketches : r.cards)[side].push(c);
      this.s.queue.push({ side, uid: c.uid, kind: 'play', paid });
      return true;
    }
    const c = this.table(side).find((x) => x.uid === i.uid);
    if (!c || this.whyNotMove(c, i.room)) return false;
    // A place that calls only waits for this hour, so it goes before a move that can be kept.
    if (!this.roams(c)) { const by = this.called(c, i.room)[0]; if (by) p.calls = p.calls.filter((x) => x !== by); else c.lent = true; }
    c.movedHour = this.s.hour;
    if (this.def(c).mobile === 'once') c.mark = 1;
    this.shift(c, i.room);
    this.s.queue.push({ side, uid: c.uid, kind: 'move' });
    return true;
  }

  raise(side: Side): boolean {
    const p = this.player(side);
    if (p.raised || this.s.result) return false;
    p.raised = true;
    this.s.pending++;
    this.emit('stake', { side });
    return true;
  }

  retreat(side: Side, reason: 'retreat' | 'forfeit' = 'retreat'): void {
    if (this.s.result) return;
    this.s.result = { winner: other(side), florins: this.s.stake, reason };
    this.emit('end');
  }

  // ---- hour flow --------------------------------------------------------------------------------

  /** The hour after which the match ends. A room can bring the dawn forward. */
  get dawn(): number { return this.s.rooms.reduce((n, _, r) => Math.min(n, this.rule(r)?.ends ?? HOURS), HOURS); }

  startHour(): void {
    const s = this.s;
    s.hour++;
    if (s.pending) { s.stake *= 2 ** s.pending; s.pending = 0; }
    s.queue = [];
    for (const r of s.rooms) r.played = [0, 0];
    const lead = this.leader(), lit = this.table().filter((c) => this.has(c, 'candlelight') && this.winning(c.room) === c.owner);
    s.first = lead ?? this.coin();
    const last = s.hour >= this.dawn && !s.late;
    if (last) s.late = true;
    for (const side of [0, 1] as Side[]) {
      const p = s.players[side];
      p.playedThisHour = 0;
      let c = s.hour + p.bonus + p.next + (this.house?.candles ?? 0) + (last ? p.finale + (this.house?.finale ?? 0) : 0);
      p.candles = p.purse = Math.max(0, c);
      p.next = 0;
      p.calls = p.calls.filter((x) => x.hour >= s.hour);
    }
    this.step();
    this.emit('hour', { n: s.hour });
    for (const c of lit) { this.step(); this.shine(c); this.by(c, () => this.light(c.owner, 1)); }
    for (const p of s.players) for (const c of p.hand) if (this.def(c).tarot) { this.omen(c); this.emit('omen', { uid: c.uid }); }
    for (const r of this.house?.open ? [0, 1, 2] : [s.hour - 1]) if (s.rooms[r] && !s.rooms[r].open) { this.step(); this.unlock(r); }
    this.step();
    // Both players draw before any card looks at the other hand, so nobody sees more than the other. The opening hand has been drawn as well.
    const drawn = ([0, 1] as Side[]).flatMap((side) => this.draw(side, s.players[side].deck.find((c) => CARDS[c.def].due === s.hour), true) ?? []);
    for (const c of s.hour === 1 && !s.bench ? s.players.flatMap((p) => p.hand.slice()) : drawn) this.drawnNow(c);
    if (s.hour === 1 && this.house?.loan) {
      const lent = this.pick(STRAYS.filter((d) => d.cost >= this.house!.loan!))!.id;
      this.step();
      for (const side of [0, 1] as Side[]) { const c = this.make(side, lent); c.costMod = -2; c.maker = 'house'; this.give(side, c); }
    }
    s.rooms.forEach((_, r) => { const f = this.rule(r)?.onStart; if (f) { this.step(); this.as({ srcRoom: r }, () => f(this, r)); } });
    for (const p of s.players) for (const c of p.hand.slice()) { const f = this.def(c).handStart; if (f) { this.step(); this.by(c, () => f(this, c)); } }
    for (const side of [s.first, other(s.first)]) for (const c of this.table(side)) {
      const f = this.def(c).start;
      if (!f || c.room < 0) continue;
      this.step();
      this.emit('start', { uid: c.uid });
      this.by(c, () => f(this, c));
    }
    // A room that opened, or an Hour's start ability, may have changed who's winning. It's the table you plan on that counts.
    const now = this.leader(), first = now ?? (lead === null ? s.first : this.coin());
    if (first !== s.first) { s.first = first; this.step(); this.emit('first', { side: first }); }
    // Whatever is about to happen when this hour ends, both players hear of it before they plan.
    s.rooms.forEach((_, r) => { if (this.rule(r)?.due === s.hour) { this.step(); this.emit('due', { room: r }); } });
  }
  private coin(): Side { return this.rnd() < 0.5 ? 0 : 1; }

  resolve(plans: [Intent[], Intent[]]): void {
    const s = this.s;
    if (s.result) return;
    this.left.clear();
    const order: Side[] = [s.first, other(s.first)];
    for (const side of order) for (const i of plans[side]) this.stage(side, i);
    this.step();
    this.emit('lock');
    for (const side of order) { this.step(); this.spend(side); }
    const queue = s.queue.slice();
    for (const q of queue) if (q.kind === 'move') { const c = this.find(q.uid); if (c) { this.step(); this.afterMove(c); } }
    for (const side of order) {
      for (const q of queue) {
        if (q.side !== side || q.kind === 'move') continue;
        const c = this.find(q.uid);
        if (!c || c.room < 0) continue;
        this.step();
        if (q.kind === 'touch') { if (c.owner === side && !c.touched) this.touch(c); }
        else if (!c.revealed) { const by = this.veiler(c, c.room); if (by) this.veil(c, q.paid ?? 0, by); else this.reveal(c, q.paid ?? 0); }
      }
    }
    // The last hour is the end of every secret.
    if (s.hour >= this.dawn) for (const x of s.held.splice(0)) {
      const c = this.find(x.uid);
      if (!c?.veiled || c.room < 0) continue;
      this.step();
      c.veiled = false;
      this.reveal(c, x.paid);
    }
    this.endHour(order);
    if (s.hour < this.dawn) { this.startHour(); return; }
    for (const side of order) this.haunt(side, 'lostEnd');
    this.finish();
  }
  /** What cards do from the lost pile, in the order they were lost. */
  private haunt(side: Side, when: 'lostHour' | 'lostEnd'): void {
    const p = this.player(side);
    for (const c of [...p.discard, ...p.destroyed].filter((x) => this.def(x)[when]).sort((a, b) => a.lostAt - b.lostAt)) {
      if (!p.discard.includes(c) && !p.destroyed.includes(c)) continue;
      this.step();
      if (when === 'lostHour') this.emit('tick', { uid: c.uid });
      this.by(c, () => this.def(c)[when]!(this, c));
    }
  }

  /** Leave a card face down. Nothing about it counts until it's turned over. */
  private veil(c: Card, paid: number, by: Card | true): void {
    c.veiled = true;
    this.s.held.push({ uid: c.uid, paid });
    this.as(by === true ? {} : { src: by.uid }, () => this.emit('veil', { uid: c.uid, room: c.room, side: c.owner }));
  }

  /** Note it when a side has no candles left. That's settled as soon as both players are done, so it still holds if candles turn up later. */
  spend(side: Side): void {
    const p = this.player(side);
    if (p.candles > 0 || p.fullHour === this.s.hour) return;
    p.fullHour = this.s.hour;
    p.stats.full++;
    // Only worth a word when one of the cards on the table is counting.
    if (this.table(side).some((c) => this.def(c).thrift)) this.emit('full', { side, n: p.stats.full });
  }
  /** Has this side spent every candle in every hour so far? */
  spotless(side: Side): boolean { return this.player(side).stats.full === this.s.hour; }

  /**
   * Two cards compare Power, and the higher one wins. A tie has no winner, unless one side holds the card that wins those. Says how it went for the first card: above 0 when it won, below 0 when it
   * lost, and 0 when nobody did or nobody was there.
   */
  duel(c: Card, foe = this.facing(c)): number {
    if (!foe) { this.emit('duel', { uid: c.uid, n: 0 }); return 0; }
    // This duel counts too, so a card that gains Power from its duels has it before they compare.
    c.fights++; foe.fights++;
    const odds: [number, number] = [this.power(c), this.power(foe)], n = this.outdoes(c.owner, ...odds), ace = this.trump();
    if (ace && odds[0] === odds[1]) this.by(ace, () => this.emit('assist', { uid: n > 0 ? c.uid : foe.uid, what: 'tie' }));
    this.emit('duel', { uid: c.uid, foe: foe.uid, n, odds });
    if (!n) return 0;
    this.player(n > 0 ? c.owner : foe.owner).stats.duels++;
    for (const [x, won] of [[c, n > 0], [foe, n < 0]] as const) this.by(x, () => this.def(x).onDuel?.(this, x, won));
    return n;
  }

  private reveal(c: Card, paid: number): void {
    const room = c.room, side = c.owner, sketch = this.isSketch(c);
    // Taken now, so a promise this card makes itself is for the one after it.
    const all = sketch ? [] : this.player(side).vows.splice(0), vows = all.filter((v) => v.what !== 'stone');
    const snare = sketch ? undefined : this.spring(c, room);
    // Silence reaches a card while it's still face down, so it has no abilities any more when it's turned over.
    for (const v of all) if (v.what === 'stone') this.keep(v, side, c, room, true);
    c.revealed = true;
    this.emit('reveal', { uid: c.uid, room, side });
    if (!sketch) { this.s.rooms[room].line[side].push(c.uid); this.settleDown(c); }
    const { senses } = this.player(side);
    if (SENSES.includes(c.def) && !senses.includes(c.def)) { senses.push(c.def); this.emit('sense', { uid: c.uid, side, n: senses.length }); }
    // Whatever changes the card itself comes first, so its Unveil already has the Power it was promised.
    for (const v of vows) this.keep(v, side, c, room, true);
    if (this.def(c).display && this.rule(room)?.noDisplay) this.as({ srcRoom: room }, () => this.emit('blocked', { uid: c.uid, what: 'display' }));
    if (sketch) this.use(c); else this.trigger(c);
    if (this.def(c).display) this.player(side).lastDisplay = this.acts(c);
    if (!sketch) { const p = this.player(side); if (p.last !== c.uid) p.before = p.last; p.last = c.uid; }
    for (const a of this.table(side)) if (a.uid !== c.uid) this.by(a, () => this.def(a).onAllyPlayed?.(this, a, c, room));
    if (sketch) this.answer(c, room);
    for (const v of vows) this.keep(v, side, c, room, false);
    if (snare !== undefined) this.as({ src: snare }, () => this.destroy(c, this.find(snare)));
    for (const e of this.at(room, other(side))) this.by(e, () => this.def(e).onEnemyPlayed?.(this, e, c));
    for (const e of this.table(other(side))) this.by(e, () => this.def(e).onRivalPlayed?.(this, e, c));
    const rule = this.rule(room);
    if (rule?.onPlayed && (sketch || c.room === room)) this.as({ srcRoom: room }, () => rule.onPlayed!(this, room, c));
    this.notice(side, { kind: 'play', card: c, room, n: paid });
  }

  /** A card has got to a room, or its room has just opened: one that lets nobody lose Power gives back what the card had lost before. */
  private settleDown(c: Card): void {
    const room = c.room;
    if (room >= 0 && this.rule(room)?.calm && c.mod < 0) this.as({ srcRoom: room }, () => this.buff(c, -c.mod));
  }

  /** Promise something to the next card this side plays. `mark` tells the card's info that it's still waiting. */
  vow(c: Card, what: string, mark = 1): void {
    const p = this.player(c.owner);
    p.vows.push({ uid: c.uid, what });
    if (this.vows(c)) c.mark = mark;
    if (ARCANA[what]) { p.read = what; this.emit('promise', { uid: c.uid, def: what }); }
    else this.emit('promise', { uid: c.uid, ...(what === 'stone' ? { what } : what === 'burn' ? { what: 'doom' as const } : { n: mark }) });
  }
  /** Whether this card's `mark` says how a promise of its own is doing. */
  private vows(c: Card): boolean { return !!(this.def(c).tarot || this.def(c).hushes || this.def(c).pledges || this.def(c).burns); }
  /** Keep a promise, or the part of it that's due before or after the next card's Unveil. The card that made it may be in the lost pile, back in hand or painted over by now. */
  private keep(v: { uid: number; what: string }, side: Side, c: Card, room: number, before: boolean): void {
    const omen = ARCANA[v.what], burn = v.what === 'burn';
    if (burn ? before : omen ? before && !omen.power : !before) return;
    const from = this.find(v.uid);
    if (from?.mark && this.vows(from)) from.mark = this.def(from).tarot ? 2 : 0;
    this.as({ src: v.uid }, () => {
      if (v.what === 'stone') { if (!this.def(c).plain) this.petrify(c); return; }
      if (burn) { const n = this.power(c); if (this.destroy(c, from)) this.buff(from, n); return; }
      if (!omen) { this.buff(c, Number(v.what)); return; }
      if (before || !omen.power) this.emit('fate', { uid: c.uid, def: v.what });
      if (before) this.buff(c, omen.power!); else omen.cast?.(this, side, c, room);
    });
  }

  /** Use a Sketch, then file it away for good. */
  private use(c: Card): void {
    const p = this.player(c.owner), dog = this.active('cerberus', other(c.owner));
    if (dog) this.by(dog, () => this.emit('blocked', { uid: c.uid, what: 'sketch' }));
    else {
      const pupil = this.table(c.owner).find((a) => a.mark !== this.s.hour && this.plays(a, 'draughtsman'));
      if (pupil) pupil.mark = this.s.hour;
      p.stats.sketches++;
      for (let i = 0, times = 1 + (pupil ? this.repeats(pupil) : 0); i < times; i++) {
        // The card that played it isn't using it again, so the first time it only answers for itself.
        this.emit('sketch', { uid: c.uid, src: pupil && i ? pupil.uid : c.uid });
        this.by(c, () => this.def(c).sketch!(this, c));
      }
    }
    const room = c.room;
    this.lift(c);
    p.banished.push(c);
    this.emit('banish', { uid: c.uid, room });
  }

  /** Tell this side's cards that a Sketch has been used, wherever they are. */
  private answer(used: Card, room: number): void {
    const p = this.player(used.owner);
    for (const c of [...this.table(used.owner), ...p.hand, ...p.deck, ...p.discard, ...p.destroyed]) this.by(c, () => this.def(c).onSketchUsed?.(this, c, used, room));
  }

  /**
   * Play a Sketch in the room of the card whose ability this is, as if it had come from the hand: a new one, or one that was banished.
   * It costs nothing, and counts as played for every card that asks.
   */
  sketchHere(c: Card, what: string | Card): void {
    const room = this.spot(c), x = typeof what === 'string' ? this.make(c.owner, what) : what;
    if (room < 0 || !this.isSketch(x)) return;
    this.lift(x);
    x.room = room; x.revealed = false;
    this.s.rooms[room].sketches[x.owner].push(x);
    this.reveal(x, 0);
  }
  /** In the last hour, the next card the other side plays in this card's room is destroyed. If this is the last hour, that starts right now. */
  snare(c: Card): void {
    const room = this.spot(c), side = other(c.owner);
    if (room < 0) return;
    this.s.rooms[room].snares.push({ side, by: c.uid });
    this.emit('snare', { room, side });
  }
  /** What is waiting to destroy the next card this side plays in a room, now that it's the last hour. */
  snared(room: number, side: Side): Room['snares'][number] | undefined { return this.s.hour >= this.dawn ? this.s.rooms[room].snares.find((x) => x.side === side) : undefined; }
  /** What was waiting in this room for a card this side has played this hour. It's all spent on this one. */
  private spring(c: Card, room: number): number | undefined {
    const r = this.s.rooms[room], by = this.snared(room, c.owner)?.by;
    // A card that was face down until now was played in another hour.
    if (!this.s.queue.some((q) => q.uid === c.uid && q.kind === 'play')) return undefined;
    if (by !== undefined) r.snares = r.snares.filter((x) => x.side !== c.owner);
    return by;
  }
  /** Nothing destroys this side's cards for the rest of this hour. */
  shelter(c: Card): void {
    const p = this.player(c.owner);
    p.safeHour = this.s.hour; p.safeBy = c.uid;
    this.emit('safe', { uid: c.uid, side: c.owner });
  }

  /** Use a card's Touch ability. */
  private touch(c: Card): void {
    c.touched = true;
    this.player(c.owner).stats.touches++;
    this.handle(c);
  }
  private handle(c: Card): void {
    const f = this.def(c).touch;
    this.emit('touch', { uid: c.uid });
    this.hands.add(c.uid);
    this.by(c, () => f?.(this, c));
    this.hands.delete(c.uid);
  }
  /** Is this card's Touch happening right now? Then another one can't use it again. */
  touching(c: Card): boolean { return this.hands.has(c.uid); }

  /** Run a card's Touch ability without using it up. */
  borrowTouch(c: Card): void { if (this.def(c).touch && c.room >= 0 && !this.touching(c)) this.handle(c); }
  /** Move a Commission along without its goal happening. It pays out at the end of the hour as usual. */
  advance(c: Card): void {
    const job = this.def(c).commission;
    if (!job || c.done || c.progress >= job.goal) return;
    c.progress++; c.pushed++;
    this.emit('progress', { uid: c.uid, n: c.progress });
  }
  /** Change what a card costs. */
  recost(c: Card | undefined, n: number): void {
    if (!c) return;
    c.costMod += n;
    this.emit('cost', { uid: c.uid, n });
  }
  /** A card in hand costs nothing next hour. */
  gift(c: Card): void {
    if (this.s.hour >= this.dawn) return;
    c.free = this.s.hour + 1; this.emit('cost', { uid: c.uid, n: 0 });
  }
  /** The room this side is losing by the most, or winning by the least. */
  behind(side: Side, among: number[]): number | undefined {
    const gap = (r: number) => this.total(r, other(side)) - this.total(r, side);
    return among.reduce<number | undefined>((a, b) => (a === undefined || gap(b) > gap(a) ? b : a), undefined);
  }
  /** Candles to spend this hour, which count as ones it began with. */
  light(side: Side, n: number): void { const p = this.player(side); p.candles += n; p.purse += n; this.emit('candles', { side, n, when: 'now' }); }
  /** Extra candles next hour. */
  candles(side: Side, n: number): void { this.player(side).next += n; this.emit('candles', { side, n, when: 'next' }); }

  /** Tell a side's Commissions that something happened. Finished ones pay out at the end of the hour. */
  private notice(side: Side, what: Notice): void {
    for (const c of this.table(side)) {
      const job = this.def(c).commission;
      if (!job || c.done || c.progress >= job.goal || c.room < 0 || c.uid === what.card?.uid) continue;
      const n = job.count(this, c, what);
      if (!n) continue;
      c.progress = Math.min(job.goal, c.progress + n);
      this.emit('progress', { uid: c.uid, n: c.progress });
    }
  }

  /** Pay for every finished Commission. One reward can finish another, so keep going until none are left. */
  private payCommissions(order: Side[]): void {
    const due = () => order.flatMap((side) => this.table(side)).find((c) => !c.done && c.progress >= (this.def(c).commission?.goal ?? Infinity));
    for (let c = due(); c; c = due()) {
      const x = c;
      this.step();
      x.done = true;
      this.player(x.owner).stats.commissions++;
      this.emit('commission', { uid: x.uid });
      this.by(x, () => this.def(x).commission!.reward(this, x));
    }
  }

  /** Run a card's Unveil ability, honouring everything that blocks or repeats it. With `late`, it works even if the card has just left the table. */
  trigger(c: Card, late = false): void {
    const d = this.def(c), room = late ? this.spot(c) : c.room, id = this.acts(c);
    if (!d.unveil || room < 0 || this.trail.filter((t) => t.id === id).length >= CHAIN) return;
    const pump = this.pump(room);
    if (this.rule(room)?.noUnveil || pump) {
      this.as(pump ? { src: pump.uid } : { srcRoom: room }, () => this.emit('blocked', { uid: c.uid, what: 'unveil' }));
      return;
    }
    let times = 1 + (this.rule(room)?.echo ? 1 : 0) + (this.has(c, 'second-coat') ? 1 : 0);
    const priestess = this.allies(c).find((a) => a.mark !== this.s.hour && this.plays(a, 'priestess-of-fumes'));
    if (priestess) { priestess.mark = this.s.hour; times += this.repeats(priestess); }
    const p = this.player(c.owner);
    this.trail.push({ id, kin: new Set([c.uid]) });
    for (let i = 0; i < times; i++) {
      if (i === 1 && this.has(c, 'second-coat')) this.shine(c);
      p.stats.unveils++;
      this.emit('unveil', { uid: c.uid });
      this.by(c, () => d.unveil!(this, c));
      this.notice(c.owner, { kind: 'unveil', card: c, n: 1 });
    }
    this.trail.pop();
    // An augment's Unveil isn't one that another card could repeat.
    if (id !== 'crystal-gazer' && CARDS[id].unveil) p.history.push(id);
  }

  /** Run a card's Hour's end ability. */
  tick(c: Card): void {
    const f = this.def(c).hour;
    for (let i = 0; f && i < (this.has(c, 'late-hours') ? 2 : 1) && c.room >= 0 && c.revealed; i++) {
      if (i) this.shine(c);
      this.emit('tick', { uid: c.uid });
      this.by(c, () => f(this, c));
    }
  }

  /** The end of an hour always runs in this order: rooms, then cards, then Commissions. */
  private endHour(order: Side[]): void {
    this.s.rooms.forEach((_, r) => { this.step(); const rule = this.rule(r); if ((rule?.due ?? this.s.hour) === this.s.hour) this.as({ srcRoom: r }, () => rule?.onHour?.(this, r)); });
    for (const side of order) {
      for (const c of this.table(side)) { this.step(); this.tick(c); }
      for (const c of this.player(side).hand.slice()) { this.step(); this.by(c, () => this.def(c).handHour?.(this, c)); }
      this.haunt(side, 'lostHour');
    }
    this.step();
    for (const side of order) this.notice(side, { kind: 'hour', n: 1 });
    this.payCommissions(order);
  }

  /** Side winning more rooms, or more total Power if that's level. Null when both are. Whoever leads reveals first, and otherwise it's up to chance. */
  leader(): Side | null {
    const lead = this.lead() || this.totals().reduce((n, [a, b]) => n + a - b, 0);
    return lead > 0 ? 0 : lead < 0 ? 1 : null;
  }

  private finish(): void {
    const s = this.s;
    s.stake *= 2 ** (s.pending + 1);
    s.pending = 0;
    const rooms = this.lead(), winner = this.leader();
    s.result = { winner, florins: winner === null ? 0 : s.stake, reason: winner === null ? 'draw' : rooms ? 'rooms' : 'power' };
    this.step();
    this.emit('end');
  }

  // ---- effects ----------------------------------------------------------------------------------

  make(owner: Side, id: string, created = true): Card {
    const d = CARDS[id];
    return {
      ...(created ? this.origin(owner) : { maker: '', wears: '' }),
      uid: this.s.nextUid++, def: id, owner, base: d.power, mod: 0, cost: d.cost, costMod: 0, room: -1,
      revealed: false, created, home: created ? null : owner, moves: 0, movedHour: 0, snuffed: false, mark: 0, touched: false, progress: 0, pushed: 0, done: false,
      stone: false, dream: '', omens: '', free: 0, returns: 0, repaints: 0, distorts: 0, fights: 0, veiled: false, lostAt: 0, risen: false, once: false,
    };
  }
  /** What a card made right now comes from: the card or the room whose ability is running. */
  private origin(owner: Side): Pick<Card, 'maker' | 'wears'> {
    const { src, srcRoom } = this.actor, by = src === undefined ? undefined : this.find(src);
    if (by) return { maker: by.def, wears: by.owner === owner ? chain(by.wears, by.def) : '' };
    return { maker: srcRoom === undefined ? '' : `room.${this.s.rooms[srcRoom].def}`, wears: '' };
  }
  /** Hand a card over to a side. */
  own(c: Card, side: Side): void { if (c.owner !== side) c.wears = ''; c.owner = side; c.created = c.home !== side; }
  /** Forget everything that happened to a card on the table. */
  private refresh(c: Card): void { c.snuffed = false; c.mark = 0; c.touched = false; c.progress = 0; c.pushed = 0; c.done = false; c.stone = false; if (this.def(c).tarot) this.omen(c); }
  /** Turn up a tarot card this reader hasn't shown yet. */
  omen(c: Card): void {
    const seen = c.omens ? c.omens.split(' ') : [], ids = Object.keys(ARCANA), left = ids.filter((id) => !seen.includes(id));
    c.omens = (left.length ? [this.pick(left)!, ...seen] : [this.pick(ids.filter((id) => id !== seen[0]))!]).join(' ');
  }

  /** Insured: the first time it's lost, it comes back to the hand, as long as there's space. Until then, the insurance stands. */
  private insure(c: Card, zone: Card[]): void {
    if (!this.has(c, 'insured') || c.claimed || !zone.includes(c) || this.full(c.owner)) return;
    c.claimed = true;
    this.shine(c);
    this.by(c, () => { if (this.give(c.owner, c)) this.buff(c, 2); });
  }
  private lift(c: Card): void {
    const p = this.player(c.owner);
    if (c.room >= 0) this.left.set(c.uid, c.room);
    const zones = c.room >= 0 ? [this.s.rooms[c.room].cards[c.owner], this.s.rooms[c.room].sketches[c.owner]] : [p.hand, p.deck, p.discard, p.destroyed, p.banished];
    for (const z of zones) { const i = z.indexOf(c); if (i >= 0) z.splice(i, 1); }
    c.room = -1;
  }
  private shift(c: Card, room: number): void {
    this.lift(c);
    c.room = room;
    this.s.rooms[room].cards[c.owner].push(c);
  }
  private afterMove(c: Card): void {
    c.moves++;
    this.player(c.owner).stats.moved++;
    this.emit('move', { uid: c.uid, room: c.room });
    this.settleDown(c);
    this.by(c, () => this.def(c).onMoved?.(this, c));
    for (const a of this.table(c.owner)) if (a.uid !== c.uid) this.by(a, () => this.def(a).onAllyMoved?.(this, a, c));
    const r = c.room;
    if (r >= 0) this.as({ srcRoom: r }, () => this.rule(r)?.onMovedIn?.(this, r, c));
    this.notice(c.owner, { kind: 'move', card: c, n: 1 });
  }

  move(c: Card, room: number): boolean {
    if (c.room < 0 || room === c.room || room < 0 || room > 2) return false;
    if (!this.movable(c)) { this.emit('resist', { uid: c.uid }); return false; }
    if (!this.hasSpace(room, c.owner)) return false;
    this.shift(c, room);
    this.afterMove(c);
    return true;
  }
  moveRandom(c: Card): boolean {
    const to = this.pick(this.otherRooms(c.room).filter((r) => this.hasSpace(r, c.owner)));
    return to !== undefined && this.move(c, to);
  }

  buff(c: Card | undefined, n: number, by?: Card): void {
    if (!c || !n || this.isSketch(c)) return;
    const v = this.settle(n, c);
    if (!v) { this.emit('resist', { uid: c.uid }); return; }
    c.mod += v;
    this.emit('buff', { uid: c.uid, n: v });
    if (v < 0) { this.weakened(c, -v, by); return; }
    this.notice(c.owner, { kind: 'grow', card: c, n: v });
    if (c.room < 0 || !c.revealed) return;
    this.by(c, () => this.def(c).onGrow?.(this, c));
    for (const a of this.table(c.owner)) {
      const more = a.uid === c.uid || !this.def(a).display ? 0 : this.shown(a).reduce((sum, x) => sum + (x.grow ?? 0), 0);
      if (!more) continue;
      c.mod += more;
      this.by(a, () => this.emit('buff', { uid: c.uid, n: more }));
    }
  }
  /** A card has lost Power for good. When an enemy card is behind it, that side keeps count. */
  private weakened(c: Card, n: number, by?: Card): void {
    for (const a of this.table()) this.by(a, () => this.def(a).onAnyWeakened?.(this, a, c));
    if (!by || by.owner === c.owner) return;
    this.player(by.owner).stats.drained += n;
    for (const a of this.table(by.owner)) this.by(a, () => this.def(a).onEnemyWeakened?.(this, a, c));
  }
  /** Drink: this card takes Power from the strongest enemy card in its room, or a random one of those that tie, unless it says which card. Says whether there was one. */
  drink(c: Card, n: number, from?: Card): boolean {
    const [e] = from ? [from] : this.one(this.strongest(this.enemies(c)));
    if (!e) return false;
    const was = this.raw(e);
    this.buff(e, -n - this.lent(c.owner, (x) => x.drink, c), c);
    this.buff(c, Math.max(0, was - this.raw(e)));
    return true;
  }
  buffEach(cs: Card[], n: number, by?: Card): void { for (const c of cs) this.buff(c, n, by); }
  setPower(c: Card, v: number): void {
    const n = v - this.raw(c);
    c.mod += n;
    this.emit('buff', { uid: c.uid, n });
    if (n < 0) this.weakened(c, -n);
    else if (n > 0 && c.room >= 0 && c.revealed) this.by(c, () => this.def(c).onGrow?.(this, c));
  }

  /** The Wild Hunt gathers: every copy grows, wherever it is, and can be moved in the next hour. If none is in play, one joins the hand. */
  gather(side: Side, n: number): void {
    const p = this.player(side), hunts = (cs: Card[]) => cs.filter((c) => c.def === 'wild-hunt');
    const live = hunts([...this.s.rooms.flatMap((r) => r.cards[side]), ...p.hand, ...p.deck]);
    for (const c of [...live, ...hunts([...p.discard, ...p.destroyed])]) { if (n > 0) c.mark |= 2 << this.s.hour; this.buff(c, n); }
    if (live.length) return;
    p.hunt += n;
    if (this.full(side)) return;
    const c = this.make(side, 'wild-hunt');
    c.mod = p.hunt; p.hunt = 0;
    this.give(side, c);
  }

  /** Take away a card's abilities for as long as it stays on the table. */
  petrify(c: Card | undefined, by?: Card): boolean {
    if (!c || c.room < 0 || c.stone) return false;
    if (by && by.owner !== c.owner && this.guarded(c.owner)) { this.emit('resist', { uid: c.uid }); return false; }
    c.stone = true;
    this.emit('stone', { uid: c.uid });
    return true;
  }

  /** Has this card lost Power for good, or abilities? */
  broken(c: Card): boolean { return c.mod < 0 || c.stone || (c.snuffed && !!this.def(c).display); }
  /** Give a card back the Power and the abilities it has lost. Its Unveil doesn't happen again. */
  mend(c: Card | undefined): void {
    if (!c) return;
    if (c.stone || c.snuffed) { c.stone = c.snuffed = false; this.emit('mend', { uid: c.uid }); }
    this.buff(c, Math.max(0, -c.mod));
  }

  destroy(c: Card | undefined, by?: Card): boolean {
    if (!c || c.room < 0) return false;
    const room = c.room;
    if (this.def(c).steady || this.keeper(c.owner, room)) {
      this.emit('resist', { uid: c.uid });
      return false;
    }
    if (this.def(c).slips) { this.by(c, () => this.repaint(c)); return false; }
    const p = this.player(c.owner);
    this.lift(c);
    p.destroyed.push(c);
    p.stats.destroyed++;
    c.lostAt = p.stats.destroyed + p.stats.discarded;
    this.emit('destroy', { uid: c.uid, room });
    this.by(c, () => this.def(c).onDestroyed?.(this, c, room));
    this.insure(c, p.destroyed);
    for (const a of this.table(c.owner)) this.by(a, () => this.def(a).onAllyDestroyed?.(this, a, c, room));
    // What only lasts while a card is on the table ends here.
    if (c.room < 0) c.stone = c.snuffed = false;
    this.s.rooms.forEach((_, r) => this.as({ srcRoom: r }, () => this.rule(r)?.onLost?.(this, r, c)));
    this.notice(c.owner, { kind: 'destroy', card: c, n: 1 });
    return true;
  }

  /** Out of a hand, or straight out of a deck when it's buried. */
  discard(c: Card | undefined): boolean {
    if (!c) return false;
    const p = this.player(c.owner);
    const buried = p.deck.includes(c);
    if (!buried && !p.hand.includes(c)) return false;
    this.lift(c);
    p.discard.push(c);
    p.stats.discarded++;
    c.lostAt = p.stats.destroyed + p.stats.discarded;
    this.emit(buried ? 'bury' : 'discard', { uid: c.uid, side: c.owner });
    this.by(c, () => this.def(c).onDiscarded?.(this, c));
    this.insure(c, p.discard);
    for (const a of this.table(c.owner)) this.by(a, () => this.def(a).onAllyDiscarded?.(this, a, c));
    this.s.rooms.forEach((_, r) => this.as({ srcRoom: r }, () => this.rule(r)?.onLost?.(this, r, c)));
    this.notice(c.owner, { kind: 'discard', card: c, n: 1 });
    return true;
  }

  /** Bury: the top card of a deck goes to the lost pile, or another one from that deck. */
  bury(side: Side, c = this.player(side).deck[0]): boolean { return this.discard(c); }
  /** Whether a card can be Exhumed: a painting that was discarded, buried or destroyed. */
  private buried(c: Card): boolean { const p = this.player(c.owner); return !this.isSketch(c) && (p.discard.includes(c) || p.destroyed.includes(c)); }
  /** Everything this side could Exhume, the newest loss first. */
  graves(side: Side): Card[] { const p = this.player(side); return [...p.discard, ...p.destroyed].filter((c) => this.buried(c)).sort((a, b) => b.lostAt - a.lostAt); }
  /** Exhume: a lost card comes back to the table and uses its Unveil again. It keeps its Power changes. */
  exhume(c: Card | undefined, room: number): boolean {
    if (!c || !this.buried(c) || !this.hasSpace(room, c.owner)) return false;
    c.risen = true;
    this.arrive(c.owner, c, room, 'exhume');
    if (c.room < 0) return true;
    this.by(c, () => this.def(c).onExhumed?.(this, c));
    for (const a of this.table(c.owner)) if (a.uid !== c.uid) this.by(a, () => this.def(a).onAllyExhumed?.(this, a, c));
    return true;
  }

  /** Draw the next card, or this one. With `later`, whatever the card itself does on being drawn has to wait for drawnNow. */
  draw(side: Side, card?: Card, later = false): Card | undefined {
    const p = this.player(side);
    const c = card ?? p.deck[0];
    if (!c || this.full(side)) return undefined;
    this.lift(c);
    if (this.def(c).tarot && !c.omens) this.omen(c);
    p.hand.push(c);
    this.emit('draw', { side, uid: c.uid });
    if (!later) this.drawnNow(c);
    for (const a of this.table(side)) this.by(a, () => this.def(a).onAllyDrawn?.(this, a, c));
    return c;
  }

  private drawnNow(c: Card): void { this.by(c, () => this.def(c).onDrawn?.(this, c)); }

  /** Open a room. */
  unlock(r: number): void {
    this.s.rooms[r].open = true;
    this.emit('open', { room: r });
    for (const side of [0, 1] as Side[]) for (const c of this.at(r, side)) if (c.revealed) this.settleDown(c);
    this.as({ srcRoom: r }, () => this.roomDef(r).onOpen?.(this, r));
  }
  /** A room that has done the one thing it does, and won't do anything any more. */
  finished(r: number): boolean {
    const rule = this.rule(r);
    return !!rule && (rule.spent?.(this, r) ?? (rule.due ?? HOURS) < this.s.hour);
  }
  /** Turn a room into a random one that isn't part of this match, and that still has something to do. The cards stay where they are. */
  redecorate(r: number): void {
    const def = this.pick(Object.keys(ROOMS).filter((id) => !this.s.rooms.some((x) => x.def === id) && (ROOMS[id].due ?? HOURS) >= this.s.hour && (ROOMS[id].ends ?? HOURS + 1) > this.s.hour));
    if (!def) return;
    Object.assign(this.s.rooms[r], { def, mark: [0, 0] });
    this.unlock(r);
  }

  /** Shuffle a card into its owner's deck: a new one, or one from the table. */
  stow(side: Side, what: string | Card): boolean {
    const c = typeof what === 'string' ? this.make(side, what) : what;
    if (c.room >= 0 && !this.loose(c)) { this.emit('resist', { uid: c.uid }); return false; }
    this.lift(c);
    this.refresh(c); c.movedHour = 0; c.revealed = false;
    const deck = this.player(side).deck;
    deck.splice(this.int(deck.length + 1), 0, c);
    this.emit('stow', { uid: c.uid, side, def: c.def });
    return true;
  }
  /** Send a card on the table back into the deck and put another one out in its place. */
  replace(c: Card, by: Card): void {
    const room = c.room, side = c.owner;
    if (this.stow(side, c)) this.arrive(side, by, room);
  }
  /** What a card is. A bot planning ahead can't see some of them, so it imagines one. */
  guess(c: Card): string { return c.def === 'hidden' ? this.pick(PAINTINGS)!.id : c.def; }

  /** Put a new card (by id) or an existing one into a hand. */
  give(side: Side, what: string | Card): Card | undefined {
    const p = this.player(side);
    if (this.full(side)) return undefined;
    const c = typeof what === 'string' ? this.make(side, what) : what;
    if (typeof what !== 'string') this.lift(c);
    if (c.owner !== side) this.own(c, side);
    this.refresh(c); c.movedHour = 0;
    p.hand.push(c);
    this.emit('give', { side, uid: c.uid });
    this.joined(c);
    return c;
  }
  /** A card has joined a hand from anywhere but the deck. */
  private joined(c: Card): void { for (const a of this.table(c.owner)) this.by(a, () => this.def(a).onAllyGiven?.(this, a, c)); }
  /** A copy keeps the original's Power changes. */
  copyOf(c: Card, side: Side): Card {
    const n = this.make(side, c.def);
    n.base = c.base; n.mod = c.mod; n.cost = c.cost; n.costMod = c.costMod; n.dream = c.dream; n.omens = c.omens; n.distorts = c.distorts;
    if (c.extra) n.extra = c.extra;
    if (c.printed) n.printed = c.printed;
    for (const t of this.trail) if (t.kin.has(c.uid)) t.kin.add(n.uid);
    // If its maker has no look of its own to pass on, it looks like the original.
    if (c.owner === side) n.wears = chain(n.wears, c.wears);
    return n;
  }

  /** Print another Cost and Power on a card that has just been made, and forget whatever had changed them. */
  redone(c: Card, cost: number, power: number): Card {
    c.cost = cost; c.costMod = 0; c.base = this.isSketch(c) ? 0 : power; c.mod = 0; c.distorts = 0; c.printed = [cost, c.base];
    return c;
  }

  returnToHand(c: Card | undefined, costMod = 0): boolean {
    if (!c || c.room < 0) return false;
    if (!this.movable(c)) { this.emit('resist', { uid: c.uid }); return false; }
    const p = this.player(c.owner);
    if (this.full(c.owner)) return false;
    this.lift(c);
    c.costMod += costMod; this.refresh(c); c.movedHour = 0;
    p.hand.push(c);
    p.stats.returned++;
    c.returns++;
    this.emit('return', { uid: c.uid, side: c.owner });
    this.by(c, () => this.def(c).onReturned?.(this, c));
    this.joined(c);
    return true;
  }

  /** Put a card straight onto the table, revealed, without its Unveil ability. */
  summon(side: Side, what: string | Card, room: number, as: 'summon' | 'exhume' = 'summon'): Card | undefined {
    if (!this.hasSpace(room, side)) return undefined;
    const c = typeof what === 'string' ? this.make(side, what) : what;
    if (c.def === 'hidden') { const d = CARDS[this.guess(c)]; c.def = d.id; c.base = d.power; c.cost = d.cost; }
    if (this.isSketch(c)) return undefined;
    this.lift(c);
    c.room = room; c.revealed = true;
    if (this.def(c).tarot && !c.omens) this.omen(c);
    this.s.rooms[room].cards[side].push(c);
    this.emit(as, { uid: c.uid, room });
    this.settleDown(c);
    return c;
  }

  /**
   * Put a card onto the table through another card's effect. Its Unveil happens, unless something there stops it.
   * An Unveil can't set off the one of its own copies this way, or a card that brings a copy of itself would fill the museum.
   */
  arrive(side: Side, what: string | Card, room: number, as: 'summon' | 'exhume' = 'summon'): Card | undefined {
    const c = this.summon(side, what, room, as);
    if (!c) return undefined;
    const same = this.trail.filter((t) => t.id === this.acts(c));
    this.settleIn(c, same.length < CHAIN && !same.some((t) => t.kin.has(c.uid)));
    return c;
  }
  /** A card has just arrived, or has just become a different one: show what the room stops, then let its Unveil happen. */
  private settleIn(c: Card, unveil: boolean): void {
    if (this.def(c).display && this.rule(c.room)?.noDisplay) this.as({ srcRoom: c.room }, () => this.emit('blocked', { uid: c.uid, what: 'display' }));
    if (unveil) this.trigger(c);
  }

  /**
   * Turn a card into another one. Lasting Power changes stay with it, unless `keep` says it starts afresh.
   * With 'all' it also holds on to the Power it had printed on it before.
   */
  transform(c: Card, id: string, by?: Card, keep: 'changes' | 'all' | 'nothing' = 'changes'): boolean {
    if (by && by.owner !== c.owner && this.guarded(c.owner)) { this.emit('resist', { uid: c.uid }); return false; }
    this.become(c, id);
    if (keep !== 'all') c.base = CARDS[id].power;
    if (keep === 'nothing') { c.mod = 0; delete c.gift; delete c.extra; }
    c.costMod = 0;
    this.emit('transform', { uid: c.uid });
    return true;
  }
  /** Become another card for good and use its Unveil. Power changes stay. */
  pose(c: Card, id: string): void {
    this.transform(c, id);
    if (c.room >= 0) this.settleIn(c, !this.unveiling(id));
  }
  /** Is this Unveil in the middle of happening? */
  private unveiling(id: string): boolean { return this.trail.some((t) => t.id === id); }
  /** Take on another card's abilities and use its Unveil. Name, art, Cost and Power stay its own. */
  learn(c: Card, id: string): void {
    c.dream = id;
    this.refresh(c);
    this.emit('dream', { uid: c.uid });
    if (c.room >= 0) this.settleIn(c, !this.unveiling(id));
  }
  private become(c: Card, id: string): void {
    Object.assign(c, this.origin(c.owner));
    delete c.printed;
    c.def = id; c.cost = CARDS[id].cost; c.created = true; c.home = null; c.dream = ''; c.omens = ''; c.distorts = 0;
    this.refresh(c);
  }

  /** A card in hand dreams it's another one that costs the same, and has that card's abilities from now on. */
  dream(c: Card): boolean {
    const d = this.pick(PAINTINGS.filter((x) => x.cost === this.price(c) && !x.plain && !x.brings && !x.onDrawn && x.id !== c.def && x.id !== this.acts(c)));
    if (!d || this.isSketch(c)) return false;
    c.dream = d.id; c.omens = '';
    this.refresh(c);
    this.emit('dream', { uid: c.uid });
    return true;
  }

  /**
   * Paint a card over: it becomes a random painting that costs 1 more, and Power it has gained or lost stays.
   * On the table its new Unveil happens straight away, before anything else that was going on carries on. Each coat costs
   * more than the last, so this always ends; the limit only keeps freak chains short.
   * With `sameCost`, it can still be played for what it cost before. With `dream`, the new card has that card's abilities instead of its own.
   */
  repaint(c: Card | undefined, sameCost = false, dream = ''): boolean {
    if (!c || this.isSketch(c)) return false;
    const d = this.pick(STRAYS.filter((x) => x.cost === this.price(c) + 1));
    if (!d) { this.emit('resist', { uid: c.uid }); return false; }
    this.become(c, d.id);
    c.base = d.power;
    if (dream) { c.dream = dream; c.omens = ''; }
    if (sameCost) c.costMod--;
    c.repaints++;
    this.player(c.owner).stats.repaints++;
    this.emit('repaint', { uid: c.uid });
    for (const a of this.table()) this.by(a, () => this.def(a).onAnyRepainted?.(this, a, c));
    if (c.room >= 0 && c.revealed) this.settleIn(c, this.trail.length < 12);
    return true;
  }

  /**
   * A card's Cost and Power trade places, along with everything that has changed them, so a second time puts it back.
   * Bonuses from other cards aren't part of it. Whatever can't lose Power is left as it is.
   */
  distort(c: Card | undefined, by?: Card): boolean {
    if (!c || this.isSketch(c)) return false;
    const cost = Math.max(0, c.cost + c.costMod), n = cost - this.raw(c), v = this.settle(n, c);
    if ((n < 0 && !v) || (by && by.owner !== c.owner && this.guarded(c.owner))) { this.emit('resist', { uid: c.uid }); return false; }
    [c.base, c.cost, c.mod, c.costMod] = [c.cost, c.base, cost - c.cost + v - n, c.mod];
    c.distorts++;
    this.player(c.owner).stats.distorts++;
    this.emit('distort', { uid: c.uid });
    if (v < 0) this.weakened(c, -v, by);
    else if (v > 0 && c.room >= 0 && c.revealed) this.by(c, () => this.def(c).onGrow?.(this, c));
    return true;
  }

  /** Give a card another Cost and Power, as if they had been printed on it. Whatever it had gained or lost stays on top. */
  reprint(c: Card, cost: number, power: number): void { delete c.printed; c.cost = cost; c.base = power; this.emit('reprint', { uid: c.uid }); }

  /** Take a card out of the other side's deck and put it on your own side of a room. Its Unveil happens for you. */
  lure(c: Card, room: number, by: Card): void {
    const to = by.owner;
    if (this.guarded(c.owner)) { this.emit('resist', { uid: by.uid }); return; }
    if (!this.hasSpace(room, to)) return;
    this.lift(c); this.own(c, to);
    this.arrive(to, c, room);
  }
  /** Take one of the candles the other side has right now. */
  pinch(side: Side): void {
    const from = this.player(other(side)), to = this.player(side);
    from.candles--; from.purse--; to.candles++; to.purse++;
    this.emit('candles', { side, n: 1, when: 'stolen' });
  }
  /** Set how many candles a side has every hour, counted as the number it would have in this one. They go up by 1 an hour from there. */
  pace(side: Side, n: number): void {
    const p = this.player(side), by = n - this.s.hour - p.bonus;
    p.bonus += by;
    if (by) this.emit('candles', { side, n: by, when: 'always' });
  }

  steal(c: Card, by: Card): boolean {
    if (by.owner === c.owner) return false;
    if (this.guarded(c.owner)) { this.emit('resist', { uid: c.uid }); return false; }
    return this.cross(c);
  }
  /** Move a card to the other side of its room, if there's space for it. */
  cross(c: Card): boolean {
    const room = c.room, to = other(c.owner);
    if (room < 0 || !this.movable(c)) { this.emit('resist', { uid: c.uid }); return false; }
    if (!this.hasSpace(room, to)) return false;
    this.lift(c);
    this.own(c, to); c.room = room;
    this.s.rooms[room].cards[to].push(c);
    this.emit('steal', { uid: c.uid, room });
    return true;
  }

  /** Take an enemy card from any room to this card's own, if there's space for it. In the same room it only changes sides. */
  snatch(c: Card, by: Card): boolean {
    const room = this.spot(by), far = c.room !== room;
    if (c.room < 0 || room < 0 || c.owner === by.owner) return false;
    if (this.guarded(c.owner) || !this.movable(c)) { this.emit('resist', { uid: c.uid }); return false; }
    if (!this.hasSpace(room, by.owner)) return false;
    this.lift(c);
    this.own(c, by.owner); c.room = room;
    this.s.rooms[room].cards[by.owner].push(c);
    this.emit('steal', { uid: c.uid, room });
    if (far) this.afterMove(c);
    return true;
  }

  /** Two cards in the same room change sides. The first one is the card whose ability this is. */
  trade(a: Card, b: Card): boolean {
    if (a.room < 0 || a.room !== b.room || a.owner === b.owner) return false;
    const stuck = [b, a].find((x) => !this.movable(x));
    if (stuck) { this.emit('resist', { uid: stuck.uid }); return false; }
    const room = a.room, sides: [Side, Side] = [b.owner, a.owner];
    this.lift(a); this.lift(b);
    [a, b].forEach((x, i) => { this.own(x, sides[i]); x.room = room; this.s.rooms[room].cards[sides[i]].push(x); });
    for (const x of [a, b]) this.emit('steal', { uid: x.uid, room });
    return true;
  }

  // ---- hidden information -----------------------------------------------------------------------

  /** What one player is allowed to know. Bots plan on this, and a server would send it to a client. */
  viewFor(side: Side): State {
    const v = cloneState(this.s);
    const foe = v.players[other(side)];
    const hide = ({ gift, printed, extra, lent, claimed, ...c }: Card): Card => ({ ...c, def: 'hidden', base: 0, mod: 0, cost: 0, costMod: 0, created: false, maker: '', wears: '', home: null, mark: 0, touched: false, progress: 0, pushed: 0, done: false, stone: false, dream: '', omens: '', free: 0, returns: 0, repaints: 0, distorts: 0, fights: 0, lostAt: 0, risen: false, once: false });
    foe.hand = foe.hand.map(hide);
    foe.deck = foe.deck.map(hide).sort((a, b) => a.uid - b.uid); // in an order that says nothing about what’s on top
    // What was paid for a face-down card would give it away.
    for (const x of v.held) if (this.find(x.uid)?.owner !== side) x.paid = 0;
    for (const r of v.rooms) {
      for (const zone of [r.cards, r.sketches]) zone[other(side)] = zone[other(side)].map((c) => (c.revealed ? c : hide(c)));
      if (!r.open) r.def = 'dark';
    }
    v.players[side].deck.sort((a, b) => a.def.localeCompare(b.def));
    v.rng = 0;
    return v;
  }
}

export type { Card, Room, Side, State };
