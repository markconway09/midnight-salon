import { tr, trn } from '../lang';
import { ARCANA, CARDS, COLLECTION, type Display, type TrapKind, PAINTINGS, SENSES, STRAYS, augmented, dreamt, stoned } from './cards';
import { HOUSE, type HouseRule } from './house';
import { DARK_ROOM, ROOMS } from './rooms';
import {
  type Card, type Change, type Clash, type EventType, type GameEvent, type Intent, type Notice, type Player, type Room, type Side, type State,
  DECK_SIZE, HAND_LIMIT, HOURS, ROOM_SPACES, other,
} from './types';

const newPlayer = (): Player => ({
  deck: [], hand: [], discard: [], destroyed: [], banished: [], cradle: [], candles: 0, purse: 0, bonus: 0, next: 0, finale: 0, taxHour: 0,
  raised: false, stats: { destroyed: 0, discarded: 0, moved: 0, returned: 0, unveils: 0, touches: 0, commissions: 0, sketches: 0, repaints: 0, distorts: 0, duels: 0, drained: 0, full: 0 }, history: [],
  lastDisplay: '', hunt: 0, wide: 0, playedThisHour: 0, fullHour: 0, flatHour: 0, last: 0, before: 0, safeHour: 0, safeBy: 0, vows: [], read: '', senses: [], calls: [], list: [], wished: '', fortune: false,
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
    destroyed: copyCards(p.destroyed), banished: copyCards(p.banished), cradle: copyCards(p.cradle), stats: { ...p.stats }, history: p.history.slice(), vows: p.vows.map((v) => ({ ...v })),
    senses: p.senses.slice(), calls: p.calls.map((x) => ({ ...x })), list: p.list.slice(),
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
export interface Bonus { from: Source; n?: number; by?: number; /** It's what sharing this side's Power out evenly gives this room, or takes from it. */ even?: true }
/** Where a bonus comes from: a card, the room it's in, another room by its place, the house rule, or the card's own augment. */
export type Source = Card | 'room' | `room${number}` | 'house' | 'extra';

/** What a card was given in a draft: a change to its Cost and Power, new numbers under those, and an augment. */
export interface Boost { cost: number; power: number; sets?: [cost: number, power: number]; extra?: string; /** The Power that came of each enhancement. */ parts?: { by: string; n: number }[] }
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
  private step(): void { this.beat++; if (this.heed()) this.beat++; if (this.watch()) this.beat++; if (this.orphans()) this.beat++; }
  /** Whose Unveil abilities are happening right now, outermost first: which ability, and its card with every copy made of that one meanwhile. */
  private trail: { id: string; kin: Set<number> }[] = [];
  /** Cards whose Touch is happening right now, so two of them can’t go on using each other’s for ever. */
  private hands = new Set<number>();
  /** Power is being shared out right now, so none of it is shared again. */
  private sharing = false;
  /** A loss is being handed on to the card opposite, or back to whoever caused it, so it isn't handed on again. */
  private echoing = false;
  private bouncing = false;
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
      g.s.players[side].list = decks[side].slice();
      g.s.players[side].deck = (stacked ? decks[side] : g.shuffle(decks[side])).map((id) => g.make(side, id, false)); // shuffled first, so uids say nothing about the list
      for (const c of g.s.players[side].deck) {
        const x = boosts?.[side][c.def];
        if (!x) continue;
        c.costMod = x.cost; c.mod = x.power;
        if (x.sets) { c.printed = x.sets; [c.cost, c.base] = x.sets; }
        if (x.power) c.gift = x.power;
        if (x.extra) c.extra = x.extra;
        for (const { by, n } of x.parts ?? [{ by: '', n: g.raw(c) - CARDS[c.def].power }]) if (n) c.log = [...(c.log ?? []), { n, by, how: 'gift' }];
      }
      // Some cards bring others along. Those are shuffled in with the rest.
      const p = g.s.players[side], extra: Card[] = [];
      for (const c of p.deck) g.by(c, () => { for (const id of CARDS[c.def].brings ?? []) { const x = g.make(side, id); CARDS[c.def].brought?.(g, x); extra.push(x); } });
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
    const iced = this.frost();
    if (!this.recording) return;
    this.events.push({ t, beat: this.beat, ...this.actor, ...data, snap: cloneState(this.s) });
    for (const [uid, by] of iced) this.events.push({ t: 'frost', beat: this.beat, uid, ...by, snap: cloneState(this.s) });
  }
  /**
   * Freeze the cards that face one like Yuki-onna, or are in a room as cold as she is, at the Power they have right now, and let go of the others. Every change
   * on the table is announced, so this always knows. Says which cards have just frozen, and which card or room did it.
   */
  frost(): [uid: number, by: Game['actor']][] {
    const out: [number, Game['actor']][] = [], cold = (id: string) => !!CARDS[id]?.display?.freezes;
    if (!this.s.rooms.some((r, i) => this.rule(i)?.freezes || r.cards.some((cs) => cs.some((c) => c.ice !== undefined || cold(c.def) || cold(c.dream))))) return out;
    for (const r of [0, 1, 2]) for (const side of [0, 1] as Side[]) {
      const by = this.chill(r, side);
      for (const c of this.at(r, side)) {
        if (!by) delete c.ice;
        else if (c.ice === undefined) { c.ice = this.power(c); out.push([c.uid, by === 'room' ? { srcRoom: r } : { src: by.uid }]); }
      }
    }
    return out;
  }

  /** What keeps this side's cards in this room frozen: the room itself, or an enemy card. */
  private chill(room: number, side: Side): Card | 'room' | undefined {
    return this.rule(room)?.freezes ? 'room' : this.at(room, other(side)).find((a) => this.def(a).display && this.shown(a).some((x) => x.freezes));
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
  /** How many hours there have been, this one included. It’s the number of the hour, unless the sun has stood still. Whatever counts for one hour only goes by this. */
  get turn(): number { return this.s.hour + (this.s.stood ?? 0); }
  /** Whether nothing comes after this hour. */
  get ending(): boolean { return this.s.hour >= this.dawn && this.s.still !== 'next'; }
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
    for (const p of this.s.players) for (const z of [p.hand, p.deck, p.discard, p.destroyed, p.banished, p.cradle]) for (const c of z) if (c.uid === uid) return c;
    return undefined;
  }

  raw(c: Card): number { return c.base + c.mod; }
  /** The Power a card's list of changes starts from: the printed one. A copy that was made as a 1/1 has those numbers printed on it instead. */
  print(c: Card): number { return c.printed && c.home === null ? c.printed[1] : CARDS[c.def].power; }
  /** Power that has changed for good has to be written down, with the card or the room behind it. The list is replaced, never changed, so copies of a match can share it. */
  private note(c: Card, n: number, how?: Change['how']): void {
    if (!n || this.isSketch(c)) return;
    const { src, srcRoom } = this.actor, own = src === c.uid, by = own ? c : src === undefined ? undefined : this.find(src);
    const kind = how ?? (own && this.gilded ? 'extra' : undefined);
    c.log = [...(c.log ?? []), { n, by: by ? by.def : srcRoom === undefined ? '' : `room.${this.s.rooms[srcRoom].def}`, ...(own ? { own } : {}), ...(kind ? { how: kind } : {}) }];
  }
  /** Other numbers are printed on a card now. What that changes is written down as well, so that its list still adds up. */
  private square(c: Card, how: Change['how']): void {
    if (this.isSketch(c)) { delete c.log; return; }
    this.note(c, this.raw(c) - this.print(c) - (c.log ?? []).reduce((n, x) => n + x.n, 0), how);
  }
  /** Give a card Power without a word, as it's made or where nobody is looking. */
  imbue(c: Card, n: number): void { c.mod += n; this.note(c, n); }
  /** Whatever happens in here is the doing of the card's augment. */
  private gilded = false;
  glaze(c: Card, f: () => void): void { this.shine(c); this.gilded = true; f(); this.gilded = false; }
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
  ofCost(n: number): string[] { return COLLECTION.filter((d) => d.cost === n).map((d) => d.id); }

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
  /** The cards an ape takes its abilities from: every enemy card, or the cheap ones on its own side of the room. Two apes find nothing to copy in each other. */
  private models(c: Card): Card[] {
    const near = this.def(c).display!.apes === 'near', among = near ? this.at(c.room, c.owner).filter((e) => e.uid !== c.uid && this.price(e) <= 3) : this.table(other(c.owner));
    return among.filter((e) => this.displayOn(e) && !this.def(e).display!.apes);
  }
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
  /** The card that keeps this side's cards from being destroyed in this room: Saint Florian looks after both sides of his room, and a card like Pandora after her own side for one hour. */
  private keeper(side: Side, room: number): Card | undefined { const p = this.player(side); return (p.safeHour === this.turn ? this.find(p.safeBy) : undefined) ?? this.active('saint-florian', 0, room) ?? this.active('saint-florian', 1, room); }

  private settle(n: number, target: Card): number {
    if (target.ice !== undefined) return 0;
    if (n >= 0) return n;
    const d = this.def(target);
    if (target.room >= 0 && this.rule(target.room)?.calm) return 0;
    return d.defiant ? -n : n;
  }

  /**
   * A card's Power right now. It's worked out afresh every time, so ongoing effects always count the cards that are there.
   * `tell` hears about each part beyond the card's own lasting Power, and which card or room it comes from.
   */
  power(c: Card, tell?: (n: number, from: Source) => void): number {
    let v = this.raw(c);
    const losses: number[] = [];
    if (c.room < 0 || !c.revealed) return v;
    // A room where nothing counts for more than so much has the last word.
    const rule = this.rule(c.room), capped = (n: number) => { const top = rule?.caps ?? Infinity; if (n > top) tell?.(top - n, 'room'); return Math.min(n, top); };
    if (c.ice !== undefined) {
      const by = tell && c.ice !== v ? this.chill(c.room, c.owner) : undefined;
      if (by) tell!(c.ice - v, by);
      return capped(c.ice);
    }
    const add = (n: number, from: Source) => { v += n; if (n < 0) losses.push(n); if (n) tell?.(n, from); };
    for (const src of this.table()) {
      const d = this.def(src).display;
      if (d?.power || d?.apes) for (const x of this.shown(src)) if (x.power) { const n = this.settle(x.power(this, src, c), c); if (n >= 0 || !this.returns(c, src)) add(n, src); }
    }
    // What it would take from a card that hands every loss back, it loses itself.
    if (this.def(c).display) for (const e of this.table(other(c.owner))) if (this.returns(e, c)) for (const x of this.shown(c)) {
      if (x.power) add(this.settle(Math.min(0, this.settle(x.power(this, c, e), e)), c), e);
      if (x.plague) for (const n of this.scars(e)) add(this.settle(Math.min(0, this.settle(n, e)), c), e);
    }
    if (rule?.power) add(this.settle(rule.power(this, c.room, c), c), 'room');
    if (this.house?.small && this.price(c) <= this.house.small) add(1, 'house');
    if (this.has(c, 'group-portrait')) add(this.count(c.room, c.owner) - 1, 'extra');
    const own = this.def(c).display, felt = losses.length;
    if (own?.mult || own?.apes) for (const x of this.shown(c)) if (x.mult) add(v * x.mult(this, c) - v, c);
    // Last of all, so that nothing this takes away counts as something the card had lost already. Every loss is a line of its own, and so is taking it again.
    for (const src of this.table()) {
      const d = this.def(src).display;
      if (d?.plague || d?.apes) for (const x of this.shown(src)) if (x.plague && !this.returns(c, src)) for (const n of [...this.scars(c), ...losses.slice(0, felt)]) add(this.settle(n, c), src);
    }
    return capped(v);
  }
  /** Every time this card has lost Power for good. Being Distorted or painted over isn't a loss. */
  scars(c: Card): number[] { return (c.log ?? []).filter((x) => x.n < 0 && (!x.how || x.how === 'extra')).map((x) => x.n); }
  /** Whether this card has gained Power for good. What it was given in a draft doesn't count. */
  grown(c: Card): boolean { return (c.log ?? []).some((x) => x.n > 0 && (!x.how || x.how === 'extra')); }
  /** Whether what this enemy card does to that one happens to itself instead. */
  private returns(c: Card, by: Card): boolean { return !!this.def(c).rebounds && by.owner !== c.owner; }
  /** The enemy card behind what's happening to this one right now, if this one hands that back. It isn't handed back twice, or two of them would never be done. */
  private rebound(c: Card, by?: Card): Card | undefined {
    if (this.bouncing || !this.def(c).rebounds || c.room < 0 || !c.revealed) return undefined;
    const x = by ?? (this.actor.src === undefined ? undefined : this.find(this.actor.src));
    return x && this.returns(c, x) ? x : undefined;
  }
  /** Do that to the card behind it instead. There's nothing to do to a Sketch. */
  private bounce(c: Card, by: Card, f: () => void): void {
    if (this.isSketch(by)) { this.emit('resist', { uid: c.uid }); return; }
    this.bouncing = true; this.by(c, f); this.bouncing = false;
  }
  /** Everything ongoing that changes a card's Power, by where it comes from. */
  parts(c: Card): { n: number; from: Source }[] {
    const out: { n: number; from: Source }[] = [];
    this.power(c, (n, from) => out.push({ n, from }));
    return out;
  }

  /** Without what other rooms lend it, it's what this room would lend them. */
  total(room: number, side: Side, lent = true): number {
    let v = 0;
    for (const c of this.at(room, side)) v += this.power(c);
    return this.withBonuses(v, this.bonuses(room, side, lent));
  }
  /** What a side has in a room beyond the Power of its cards: Power to add, then anything that multiplies the lot. */
  bonuses(room: number, side: Side, lent = true): Bonus[] {
    const list = this.extras(room, side, lent), even = lent ? this.leveller(side) : undefined;
    if (!even) return list;
    // Every room gets the same whole number, and what doesn't divide by three is lost.
    const all = [0, 1, 2].map((r) => this.gross(r, side)), n = Math.floor(all.reduce((a, b) => a + b, 0) / 3) - all[room];
    return n ? [...list, { from: even, n, even: true }] : list;
  }
  /** What a side has in a room before its Power is shared out over all three. */
  private gross(room: number, side: Side): number {
    let v = 0;
    for (const c of this.at(room, side)) v += this.power(c);
    return this.withBonuses(v, this.extras(room, side, true));
  }
  /** The card that shares this side's Power out evenly over all three rooms, if there is one. */
  leveller(side: Side): Card | undefined { return this.table(side).find((c) => this.def(c).display && this.shown(c).some((x) => x.evens)); }
  /** Those bonuses, without what comes of sharing it all out. */
  private extras(room: number, side: Side, lent: boolean): Bonus[] {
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
    if (lent) for (const r of this.otherRooms(room)) { const more = this.rule(r)?.lends ? this.total(r, side, false) : 0; if (more) add.push({ from: `room${r}`, n: more }); }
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
    if (c.free && c.free === this.turn) return 0;
    let v = c.cost + c.costMod + (this.def(c).costShift?.(this, c) ?? 0);
    if (this.house?.thrift && c.cost >= this.house.thrift) v = Math.min(v, Math.max(1, v - 1));
    if (this.player(c.owner).taxHour === this.turn && v < TAX_TOP) v += 1;
    v = Math.max(0, v);
    if (this.player(c.owner).flatHour === this.turn) v = 4;
    if (cuts) for (const x of this.discounts(c)) v = Math.min(v, Math.max(1, v + x.n));
    for (const r of [0, 1, 2]) { const n = this.rule(r)?.market; if (n) v = Math.min(v, Math.max(1, v + n)); }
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
  whyNotPlay(side: Side, c: Card, room: number, fair = false): string | null {
    if (!this.isSketch(c) && !this.hasSpace(room, side)) return tr('Your side of this room is full.');
    const cost = this.costOf(c, room), bar = this.barred(side, c, room, cost, fair);
    if (bar) return bar;
    if (!this.s.bench && cost > this.player(side).candles) return trn(cost, 'Costs {n} candle. You have {candles}.', 'Costs {n} candles. You have {candles}.', { candles: this.player(side).candles });
    return null;
  }

  /** The card or room that keeps this one out, or why it won't go there itself. Candles and space are another matter. */
  private barred(side: Side, c: Card, room: number, cost: number, fair: boolean): string | null {
    const r = this.s.rooms[room], rule = this.rule(room), d = this.def(c);
    if (d.errant || this.active('grey-eyed-strategist', side)) return null;
    // Whatever keeps every card out is in shuts() as well.
    if (rule?.shut === this.s.hour) return tr('Cards can’t be played here in hour {n}.', { n: rule.shut });
    if (r.lock[side] === this.turn) return tr('You’re kept out of this room this hour.');
    if (rule?.limit && r.played[side] >= rule.limit) return tr('{rule} only takes one card from you each hour.', { rule: rule.name });
    const catcher = this.player(side).playedThisHour ? this.active('lightning-catcher', side) : undefined;
    if (catcher) return tr('{cards} only lets you play one card each hour.', { cards: CARDS[catcher.def].name });
    if (d.needsEmpty && r.cards[side].length) return tr('{card} needs a room where you have no cards.', { card: d.name });
    if (d.needsWake && !this.s.wake?.before) return tr('{card} can only be played if a card was moved last hour.', { card: d.name });
    if (!fair && d.needsLead && this.winning(room) !== side) return tr('{card} needs a room you’re winning.', { card: d.name });
    if (rule?.bars && cost >= rule.bars) return tr('Cards that cost {n} or more can’t be played here.', { n: rule.bars });
    if (rule?.marches && cost !== this.s.hour) return tr('In hour {n}, only cards that cost {n} can be played here.', { n: this.s.hour });
    if (cost <= 2 && this.active('gate-angel', other(side), room)) return tr('The Gate Angel bars cards that cost 2 or less.');
    return null;
  }

  /** Whether this room is closed to everything a side could play there this hour. */
  shuts(side: Side, room: number): boolean {
    return (this.rule(room)?.shut === this.s.hour || this.s.rooms[room].lock[side] === this.turn) && !this.active('grey-eyed-strategist', side);
  }

  /** What this card would lose if it were played there. Shown to the player before they let go of it. */
  clashes(c: Card, room: number): Clash[] {
    const own = this.def(c), hush = own.sketch || own.plain || own.trap ? undefined : this.hush(c), d = hush ? stoned(c.def) : own;
    const rule = this.rule(room), foe = other(c.owner), out: Clash[] = [];
    const stop = (what: Clash['what'], text: string, by?: Card) => { out.push({ what, text, by: by?.uid }); };
    const keeper = this.keeper(c.owner, room), held = () => { if (d.upsets && keeper) stop('spared', tr('{cards} won’t let your cards be destroyed', { cards: CARDS[keeper.def].name }), keeper); };
    if (d.sketch) {
      const dog = this.active('cerberus', foe);
      if (dog) stop('sketch', tr('Cerberus will stop this Sketch'), dog); else held();
      return out;
    }
    // A Trap is only laid here, so nothing in the room or next to it gets to work on it.
    if (own.trap) { if (own.shifts && (rule?.sealed || rule?.freezes)) stop('pinned', tr('Cards here can’t leave')); return out; }
    if (hush) stop('stone', tr('{cards} will take its abilities', { cards: CARDS[hush.def].name }), hush);
    if (c.veiled || this.veiler(c, room)) stop('veil', tr('It will stay face down until the end of the last hour'));
    if (d.unveil) {
      const pump = this.pump(room);
      if (rule?.noUnveil) stop('unveil', tr('Its Unveil won’t happen here'));
      else if (pump) stop('unveil', tr('The Vacuum Philosopher will stop its Unveil'), pump);
    }
    if (rule?.noDisplay && d.display) stop('display', tr('Its On Display won’t work here'));
    if ((rule?.sealed || rule?.freezes) && !d.errant && (d.mobile || d.shifts || this.borrowed(c))) stop('pinned', d.mobile || this.borrowed(c) ? tr('It won’t be able to leave') : tr('Cards here can’t leave'));
    if (rule?.forget && d.later) stop('stone', tr('It will lose its abilities'));
    if (rule?.swaps?.(this, room, c.owner) && !this.ahead(c, room)) stop('change', tr('It will turn into another card'));
    if (!out.some((x) => x.what === 'unveil')) held();
    if (rule?.rejects && this.loose(c)) stop('back', tr('It will go back to your hand'));
    // Saint Florian looks after himself as well, from the moment he's face up.
    if (!keeper && !d.undying && !(d.display && !rule?.noDisplay && this.acts(c) === 'saint-florian')) {
      const king = d.slips ? undefined : this.pyre(c);
      const snare = d.slips || out.some((x) => x.what === 'veil') || this.ahead(c, room) ? undefined : this.snared(room, c.owner), fire = snare && this.find(snare.by);
      if (king) stop('doom', tr('{cards} will destroy it', { cards: CARDS[king.def].name }), king);
      // The Sketch behind it is gone by now, so it's the room that shows it.
      else if (fire) stop('doom', tr('{cards} will destroy it', { cards: CARDS[fire.def].name }));
      else if (rule?.dooms?.(this, room, c.owner) && !this.ahead(c, room)) stop('doom', tr('It will be destroyed'));
    }
    if (!c.veiled && !this.veiler(c, room)) for (const a of this.before(c, room)) {
      const odds = this.def(a).greets?.(this, a, c, room);
      if (odds) { stop(odds[0] > odds[1] && !keeper ? 'doom' : 'duel', tr('{card} duels it, {a} against {b}', { card: CARDS[a.def].name, a: odds[0], b: odds[1] }), a); break; }
    }
    if (rule?.crosses?.(this, room, c.owner) && !this.ahead(c, room) && this.loose(c) && this.hasSpace(room, foe)) stop('cross', tr('It will change sides'));
    return out;
  }

  /** The card that lets no air into this room, whoever's it is, so nobody's Unveil happens there. */
  private pump(room: number): Card | undefined { return this.active('vacuum-philosopher', 0, room) ?? this.active('vacuum-philosopher', 1, room); }

  /** Is another of this side's cards already waiting here, face down, to be turned over before this one? */
  private ahead(c: Card, room: number): boolean { return this.before(c, room).some((x) => !x.revealed); }
  /** This side's other cards that will be face up here by the time this one is turned over. */
  private before(c: Card, room: number): Card[] {
    const out = this.at(room, c.owner).filter((x) => x.uid !== c.uid);
    for (const q of this.s.queue) {
      if (q.uid === c.uid) break;
      const x = q.side === c.owner && q.kind === 'play' ? this.find(q.uid) : undefined;
      if (x && !x.revealed && x.room === room && !this.isSketch(x) && !this.veiler(x, room)) out.push(x);
    }
    return out;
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
   * What keeps a card played in this room face down: one of your own cards there, or everyone's agreement for this hour. While you plan, a card waiting to be
   * turned over before this one counts too. In the last hour there's nothing left to wait for. A Trap stays face down whatever else is there, and nobody can tell why.
   */
  veiler(c: Card, room: number): Card | true | undefined {
    if (this.isSketch(c)) return undefined;
    const trap = this.def(c).trap ? true : undefined;
    if (this.s.hour >= this.dawn) return trap;
    if (this.s.veil.hour === this.turn) return this.find(this.s.veil.by) ?? true;
    const lady = this.table(c.owner).find((a) => a.room === room && a.uid !== c.uid && this.displayOn(a) && this.shown(a).some((x) => x.veils));
    if (lady) return lady;
    for (const q of this.s.queue) {
      if (q.uid === c.uid) break;
      const x = q.side === c.owner && q.kind === 'play' ? this.find(q.uid) : undefined;
      if (x && !x.revealed && !x.veiled && x.room === room && this.def(x).display?.veils && !this.rule(room)?.noDisplay && !this.hush(x)) return x;
    }
    return trap;
  }

  /** Whether this card is keeping its side's cards in its room face down right now. Everybody can see that. */
  veils(c: Card): boolean { return c.room >= 0 && c.revealed && this.s.hour < this.dawn && this.displayOn(c) && this.shown(c).some((x) => x.veils); }
  /** Whether cards that are played this hour stay face down in every room. */
  get hushed(): boolean { return this.s.veil.hour === this.turn && this.s.hour < this.dawn; }

  canMoveAtAll(c: Card): boolean {
    if (!c.revealed || c.room < 0 || c.movedHour === this.turn || this.pinned(c)) return false;
    return this.roams(c) || this.borrowed(c) || !!this.called(c).length;
  }
  /** It's On Tour and hasn't used its move yet. */
  private borrowed(c: Card): boolean { return this.has(c, 'on-tour') && !c.lent; }
  /** It can move to either of the other rooms this hour, on its own account or because of what's around it. */
  private roams(c: Card): boolean {
    const d = this.def(c);
    return d.mobile === 'always' || (d.mobile === 'once' && c.mark === 0) || (d.mobile === 'gathered' && !!(c.mark & (1 << this.turn))) || !!this.rule(c.room)?.mobile;
  }
  /** Moves that one of this side's cards may make this hour because something called it to a room, or away from the one it's in. */
  private called(c: Card, room?: number) {
    return this.player(c.owner).calls.filter((x) => x.hour === this.turn && x.by !== c.uid && (x.away ? x.room === c.room : x.room !== c.room && (room === undefined || x.room === room)));
  }
  /** Next hour, this side can move one of its other cards to the room this card is in, or `away` from there. */
  call(c: Card, away = false): void {
    const room = this.spot(c);
    if (room < 0 || this.ending) return;
    this.player(c.owner).calls.push({ room, hour: this.turn + 1, by: c.uid, ...(away ? { away } : {}) });
    this.emit('call', { uid: c.uid, room, side: c.owner, ...(away ? { away } : {}) });
  }
  /** Nothing pins this card in place. */
  loose(c: Card): boolean { return !this.def(c).anchored && !(c.room >= 0 && this.rule(c.room)?.sealed); }

  /** Something keeps this card from moving to another room. A card nothing can stop goes anyway. */
  private pinned(c: Card): boolean { return !this.def(c).errant && (c.ice !== undefined || !this.loose(c)); }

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
  /** Carry out one step of a side's plan. `fair` says how the cards that go by who's winning stood while it was planned. */
  stage(side: Side, i: Intent, fair?: Map<number, boolean>): boolean {
    const p = this.player(side);
    if (i.type === 'touch') {
      const c = this.table(side).find((x) => x.uid === i.uid);
      if (!c || this.whyNotTouch(c)) return false;
      this.s.queue.push({ side, uid: c.uid, kind: 'touch' });
      return true;
    }
    if (!(i.room >= 0 && i.room < 3)) return false;
    if (i.type === 'play') {
      const at = p.hand.findIndex((c) => c.uid === i.uid), c = p.hand[at], over = fair?.get(i.uid);
      if (c && over !== undefined && this.def(c).handWhen) this.lean(c, over);
      if (!c || this.whyNotPlay(side, c, i.room, over !== undefined)) return false;
      const paid = this.costOf(c, i.room);
      p.candles = Math.max(0, p.candles - paid);
      p.hand.splice(at, 1);
      c.room = i.room;
      c.revealed = false;
      if (i.wish && this.def(c).wishes?.includes(i.wish)) c.wish = i.wish;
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
    c.movedHour = this.turn;
    if (this.def(c).mobile === 'once') c.mark = 1;
    this.shift(c, i.room);
    // Whoever moves a card while they plan may be winning another room now.
    if (!fair) for (const x of p.hand) { const f = this.def(x).handWhen; if (f) this.lean(x, f(this, x)); }
    this.s.queue.push({ side, uid: c.uid, kind: 'move' });
    return true;
  }

  raise(side: Side): boolean {
    const p = this.player(side);
    if (p.raised || this.s.result) return false;
    p.raised = true;
    // A raise that is answered in the same hour counts at once, and only the answer waits for the next one.
    const answer = this.s.caller !== undefined;
    if (answer) { this.s.stake *= 2; this.s.pending--; }
    this.s.pending++; this.s.caller = side;
    this.emit('stake', answer ? { side, n: this.s.stake } : { side });
    return true;
  }

  /** Planning is over, so what was raised this hour counts from here, before any card is revealed. In the last hour the stake doubles once more, but never twice in a match, however long the night gets. */
  private settleStake(): void {
    const s = this.s, last = this.ending && !s.doubled;
    s.stake *= 2 ** (s.pending + Number(last));
    s.pending = 0;
    delete s.caller;
    if (last) s.doubled = true;
  }
  /** Whoever has just raised sees the hour through, unless the other side raises after them. */
  mayRetreat(side: Side): boolean { return this.s.caller !== side; }

  retreat(side: Side, reason: 'retreat' | 'forfeit' = 'retreat'): void {
    if (this.s.result) return;
    this.s.result = { winner: other(side), florins: this.s.stake, reason };
    this.emit('end');
  }

  // ---- hour flow --------------------------------------------------------------------------------

  /** The hour after which the match ends. A card on either side may have put the dawn off, but a room that brings it forward has the last word. */
  get dawn(): number { return this.s.rooms.reduce((n, _, r) => Math.min(n, this.rule(r)?.ends ?? n), HOURS + (this.s.seventh === undefined ? 0 : 1)); }
  /** Whether the night can still be made an hour longer. It can't twice, and the sixth hour is too late for it. */
  get extendable(): boolean { return this.s.seventh === undefined && this.s.hour < HOURS; }

  startHour(): void {
    const s = this.s;
    if (s.still === 'next') { s.still = 'now'; s.stood = (s.stood ?? 0) + 1; } else { delete s.still; s.hour++; }
    const opening = this.turn === 1;
    s.queue = [];
    const moves = s.players[0].stats.moved + s.players[1].stats.moved;
    s.wake = { all: moves, before: moves - (s.wake?.all ?? 0) };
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
      p.calls = p.calls.filter((x) => x.hour >= this.turn);
    }
    this.step();
    this.emit('hour', { n: s.hour });
    for (const c of lit) { this.step(); this.shine(c); this.by(c, () => this.light(c.owner, 1)); }
    for (const p of s.players) for (const c of p.hand) if (this.def(c).tarot) { this.omen(c); this.emit('omen', { uid: c.uid }); }
    for (const r of [0, 1, 2]) if (!s.rooms[r].open && (this.house?.open || this.opensAt(r) === s.hour)) { this.step(); this.unlock(r); }
    this.step();
    // Both players draw before any card looks at the other hand, so nobody sees more than the other. The opening hand has been drawn as well.
    const drawn = ([0, 1] as Side[]).flatMap((side) => this.draw(side, s.players[side].deck.find((c) => CARDS[c.def].due === s.hour), true) ?? []);
    for (const c of opening && !s.bench ? s.players.flatMap((p) => p.hand.slice()) : drawn) this.drawnNow(c);
    if (opening && this.house?.loan) {
      const lent = this.pick(STRAYS.filter((d) => d.cost >= this.house!.loan!))!.id;
      this.step();
      for (const side of [0, 1] as Side[]) { const c = this.make(side, lent); c.costMod = -2; c.maker = 'house'; this.give(side, c); }
    }
    s.rooms.forEach((_, r) => { const f = this.rule(r)?.onStart; if (f) { this.step(); this.as({ srcRoom: r }, () => f(this, r)); } });
    if (s.hour >= this.dawn) for (const side of [s.first, other(s.first)]) for (const c of this.player(side).cradle.slice()) { this.step(); this.deliver(c); }
    for (const p of s.players) for (const c of p.hand.slice()) { const f = this.def(c).handStart; if (f) { this.step(); this.by(c, () => f(this, c)); } }
    for (const side of [s.first, other(s.first)]) for (const c of this.table(side)) {
      const f = this.def(c).start;
      if (!f || c.room < 0) continue;
      this.step();
      this.emit('start', { uid: c.uid });
      this.by(c, () => f(this, c));
    }
    // Everything that could bring candles for this hour has.
    for (const side of [s.first, other(s.first)]) if (this.waits(side, 'hour')) { this.step(); this.bait(side, 'hour'); }
    // A room that opened, or an Hour's start ability, may have changed who's winning. It's the table you plan on that counts.
    const now = this.leader(), first = now ?? (lead === null ? s.first : this.coin());
    if (first !== s.first) { s.first = first; this.step(); this.emit('first', { side: first }); }
    // Whatever is about to happen when this hour ends, both players hear of it before they plan.
    s.rooms.forEach((_, r) => { if (this.rule(r)?.due === s.hour || this.closing(r)) { this.step(); this.emit('due', { room: r }); } });
    this.step();
  }
  /** The hour in which a dark room opens: one every hour, from left to right. A room that has traded places with another one keeps its own hour. */
  opensAt(r: number): number { return this.s.rooms[r].opens ?? r + 1; }
  /** Whether this is the last hour in which cards can be played in this room, although the match goes on. */
  closing(r: number): boolean { return this.s.hour < this.dawn && this.rule(r)?.shut === this.s.hour + 1; }
  private coin(): Side { return this.rnd() < 0.5 ? 0 : 1; }

  resolve(plans: [Intent[], Intent[]]): void {
    const s = this.s;
    if (s.result) return;
    this.left.clear();
    this.settleStake();
    const order: Side[] = [s.first, other(s.first)];
    const fair = order.map((side) => this.leads(side, plans[side]));
    order.forEach((side, k) => { for (const i of plans[side]) this.stage(side, i, fair[k]); });
    this.beat++;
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
    // The last hour is the end of every secret. Whatever was only kept face down is played now, which can still set off a Trap. Those that never went off come last.
    if (this.ending) for (const x of s.held.slice()) {
      const c = this.find(x.uid);
      if (!c?.veiled || c.room < 0 || this.def(c).trap) continue;
      this.step();
      c.veiled = false;
      s.held = s.held.filter((y) => y.uid !== x.uid);
      this.reveal(c, x.paid);
    }
    if (this.ending) for (const x of s.held.slice()) {
      this.step();
      const c = this.find(x.uid);
      if (c?.veiled && c.room >= 0) this.turnUp(c);
    }
    this.endHour(order);
    if (!this.ending) { this.startHour(); return; }
    for (const side of order) for (const c of this.table(side)) {
      const f = this.def(c).finale;
      if (!f || c.room < 0) continue;
      this.step();
      this.emit('tick', { uid: c.uid });
      this.by(c, () => f(this, c));
    }
    for (const side of order) this.haunt(side, 'lostEnd');
    this.finish();
  }
  /**
   * The cards in a side's plan that can be played going by what that side saw, and whether each was Distorted then. Nobody knows what the other side is
   * up to while they plan, so a card that moves over there in the same hour can't make a play impossible, or dearer, afterwards.
   */
  private leads(side: Side, plan: Intent[]): Map<number, boolean> {
    const out = new Map<number, boolean>(), { hand } = this.player(side);
    if (!plan.some((i) => i.type === 'play' && hand.some((c) => c.uid === i.uid && (this.def(c).needsLead || this.def(c).handWhen)))) return out;
    const t = this.clone();
    for (const i of plan) if (t.stage(side, i) && i.type === 'play') out.set(i.uid, t.find(i.uid)!.distorts % 2 === 1);
    return out;
  }
  /** Whether a card in hand has to turn over to be Distorted, or not. One that was Distorted by something else stays that way. */
  private leans(c: Card, over: boolean): boolean {
    const now = c.distorts % 2 === 1;
    if (!now) delete c.turned;
    return over ? !now : now && !!c.turned;
  }
  /** Turn a card over without a word while a plan is being laid out. Nothing on the table notices until the hour is played. */
  private lean(c: Card, over: boolean): void { if (this.leans(c, over)) this.by(c, () => { this.bend(c); if (over) c.turned = true; }); }
  /** Distort the cards in hand that go by how things stand, or turn them back. It's looked at before every step of the hour. Says whether any did. */
  heed(): boolean {
    let any = false;
    for (const side of [this.s.first, other(this.s.first)]) for (const c of this.player(side).hand.slice()) {
      const over = this.def(c).handWhen?.(this, c);
      if (over === undefined || !this.leans(c, over)) continue;
      this.by(c, () => { if (this.distort(c, c) && over) c.turned = true; });
      any = true;
    }
    return any;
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

  /** Leave a card face down. Nothing about it counts until it's turned over, and nothing can touch it. A Trap is laid in exactly the same way, so the other side can't tell. */
  private veil(c: Card, paid: number, by: Card | true): void {
    c.veiled = true; delete c.armed;
    this.s.held.push({ uid: c.uid, paid, hour: this.turn, at: this.s.rooms[c.room].line[c.owner].length });
    this.def(c).trap?.laid?.(this, c);
    this.as(by === true ? {} : { src: by.uid }, () => this.emit('veil', { uid: c.uid, room: c.room, side: c.owner }));
  }

  // ---- Traps ------------------------------------------------------------------------------------

  /**
   * A card has come to the table face up, or has become a different one there. If it's a Trap, it waits in plain sight, from the next hour on like one that was laid.
   * Only a card its owner plays is laid face down.
   */
  ready(c: Card): void {
    delete c.armed;
    const { trap } = this.def(c);
    if (!trap || c.room < 0 || !c.revealed) return;
    c.armed = this.turn;
    trap.laid?.(this, c);
  }
  /** Is this a Trap that still has to go off? */
  primed(c: Card): boolean { return c.room >= 0 && (c.veiled || c.armed !== undefined) && !!this.def(c).trap; }
  /** Every Trap on the table that still has to go off, face down or up, in the order they were laid, and since when. */
  traps(): { c: Card; since: number }[] {
    const out: { c: Card; since: number }[] = [];
    for (const x of this.s.held) { const c = this.find(x.uid); if (c?.veiled && this.primed(c)) out.push({ c, since: x.hour }); }
    const down = out.length;
    for (const r of this.s.rooms) for (const cs of r.cards) for (const c of cs) if (c.armed !== undefined && this.primed(c)) out.push({ c, since: c.armed });
    return out.length > down ? out.sort((a, b) => a.since - b.since) : out;
  }
  /** This side's Traps that wait for something like this, here or anywhere, in the order they were laid. They work from the hour after they came. */
  private armed(side: Side, on: TrapKind, room?: number): Card[] {
    return this.traps().filter(({ c, since }) => since < this.turn && c.owner === side && (room === undefined || c.room === room) && this.def(c).trap!.on === on).map(({ c }) => c);
  }
  /** Whether one of this side's Traps waits for something like this. */
  private waits(side: Side, on: TrapKind): boolean { return this.armed(side, on).length > 0; }
  /** Set off every Trap of this side that was waiting for this. With `once`, only the first of them gets it. Says whether any did. `unveiled` is the Unveil that has just happened, if one did. */
  private bait(side: Side, on: TrapKind, x?: Card, room?: number, unveiled?: string, once = false): boolean {
    let any = false;
    for (const c of this.armed(side, on, room)) {
      // The one before it may have changed something.
      if (!this.primed(c) || (room !== undefined && c.room !== room) || !this.def(c).trap!.when(this, c, x, unveiled)) continue;
      if (on === 'play') this.beat++;
      this.snap(c, x, unveiled);
      any = true;
      if (once) break;
    }
    return any;
  }
  /** Traps that look at how things stand, before every step. One that was only laid this hour already looks, but doesn't go off. Says whether any did. */
  private watch(): boolean {
    let any = false;
    for (const { c, since } of this.traps()) {
      const trap = this.primed(c) ? this.def(c).trap : undefined;
      if (trap?.on !== 'watch' || !trap.when(this, c) || since >= this.turn) continue;
      this.snap(c);
      any = true;
    }
    return any;
  }
  /** A Trap goes off: it turns over if it has to, and then does what it was waiting to do. Being turned over isn't being played, so nothing answers that. */
  private snap(c: Card, x?: Card, unveiled?: string): void {
    const trap = this.def(c).trap!;
    if (c.veiled) this.turnUp(c);
    delete c.armed; c.mark = 0;
    this.as({}, () => this.emit('trap', { uid: c.uid, room: c.room, side: c.owner }));
    this.by(c, () => trap.then(this, c, x, unveiled));
  }
  /** Turn over a Trap. Among the cards played here, it takes the place it was laid in. */
  private turnUp(c: Card): void {
    const x = this.s.held.find((y) => y.uid === c.uid);
    this.s.held = this.s.held.filter((y) => y !== x);
    c.veiled = false; c.revealed = true; c.mark = 0;
    const line = this.s.rooms[c.room].line[c.owner];
    if (!x || x.at >= 0) line.splice(x?.at ?? line.length, 0, c.uid);
    this.as({}, () => this.emit('reveal', { uid: c.uid, room: c.room, side: c.owner }));
    this.settleDown(c);
  }
  /** Lay a Trap again, in the same place and ready at once. */
  rearm(c: Card): void {
    if (c.room < 0 || !c.revealed || !this.def(c).trap) return;
    const line = this.s.rooms[c.room].line[c.owner], at = line.indexOf(c.uid);
    if (at >= 0) line.splice(at, 1);
    c.revealed = false; c.veiled = true; c.mark = 0;
    delete c.ice; delete c.armed;
    // One that was never played doesn't count as played when it turns over either.
    this.s.held.push({ uid: c.uid, paid: 0, hour: this.turn - 1, at });
    this.emit('veil', { uid: c.uid, room: c.room, side: c.owner });
  }
  /** Whether a card on the other side waits to pull over what this side plays, and has space for it. */
  netted(side: Side): boolean { return !this.s.result && this.table(other(side)).some((c) => !!this.def(c).onRivalPlayed && this.hasSpace(c.room, c.owner)); }
  /** Whether anything keeps this card from going to another room, once it's face up. */
  free(c: Card): boolean { return this.loose(c) && !this.chill(c.room, c.owner) && this.otherRooms(c.room).some((r) => this.hasSpace(r, c.owner)); }
  /** Candles a side has this hour beyond what the hour and the house rule give everybody. */
  extraCandles(side: Side): number {
    const last = this.s.hour >= this.dawn ? this.house?.finale ?? 0 : 0;
    return Math.max(0, this.player(side).purse - this.s.hour - (this.house?.candles ?? 0) - last);
  }

  /** Note it when a side has no candles left. That's settled as soon as both players are done, so it still holds if candles turn up later. */
  spend(side: Side): void {
    const p = this.player(side);
    if (p.candles > 0 || p.fullHour === this.turn) return;
    p.fullHour = this.turn;
    p.stats.full++;
    // Only worth a word when one of the cards on the table is counting.
    if (this.table(side).some((c) => this.def(c).thrift)) this.emit('full', { side, n: p.stats.full });
  }
  /** Has this side spent every candle in every hour so far? */
  spotless(side: Side): boolean { return this.player(side).stats.full === this.turn; }

  /**
   * Two cards compare Power, and the higher one wins. A tie has no winner, unless one side holds the card that wins those. Says how it went for the first card: above 0 when it won, below 0 when it
   * lost, and 0 when nobody did or nobody was there.
   */
  duel(c: Card, foe = this.facing(c)): number {
    if (!foe) { this.emit('duel', { uid: c.uid, n: 0 }); return 0; }
    const for1 = this.champion(c, foe), for2 = this.champion(foe, c), rooms = new Set([this.spot(c), this.spot(foe)]);
    // This duel counts too, so a card that gains Power from its duels has it before they compare. Whoever stands in for one of them is in it as well.
    for (const x of new Set([c, foe, for1, for2])) if (x) x.fights++;
    for (const [a, x] of [[for1, c], [for2, foe]] as const) if (a) this.by(a, () => this.emit('assist', { uid: x.uid, what: 'duel' }));
    // Between two of your own cards a tie stays a tie, whoever holds the ace.
    const own = c.owner === foe.owner, odds: [number, number] = [this.power(for1 ?? c), this.power(for2 ?? foe)], n = own ? Math.sign(odds[0] - odds[1]) : this.outdoes(c.owner, ...odds), ace = own ? undefined : this.trump();
    if (ace && odds[0] === odds[1]) this.by(ace, () => this.emit('assist', { uid: n > 0 ? c.uid : foe.uid, what: 'tie' }));
    this.emit('duel', { uid: c.uid, foe: foe.uid, n, odds });
    for (const room of rooms) for (const side of [0, 1] as Side[]) this.notice(side, { kind: 'duel', room, n: 1 });
    if (!n) return 0;
    this.player(n > 0 ? c.owner : foe.owner).stats.duels++;
    for (const [x, won] of [[c, n > 0], [foe, n < 0]] as const) this.by(x, () => this.def(x).onDuel?.(this, x, won));
    return n;
  }

  /** The strongest card that fights in this one's place, if there's one on its side with more Power that does that. */
  champion(c: Card, foe?: Card): Card | undefined {
    const than = this.power(c), able = this.table(c.owner).filter((a) => this.def(a).stands && a.uid !== c.uid && a.uid !== foe?.uid && this.power(a) > than);
    return able.length ? this.strongest(able)[0] : undefined;
  }
  /** The Power a card would fight with if a duel started now. */
  might(c: Card, foe?: Card): number { return this.power(this.champion(c, foe) ?? c) + this.arms(c.owner); }

  private reveal(c: Card, paid: number): void {
    const room = c.room, side = c.owner, sketch = this.isSketch(c);
    // Taken now, so a promise this card makes itself is for the one after it.
    const p0 = this.player(side), all = p0.vows.filter((v) => (v.what === 'three') === sketch), vows = all.filter((v) => v.what !== 'stone' && v.what !== 'three');
    p0.vows = p0.vows.filter((v) => !all.includes(v));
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
    const unveiled = sketch ? void this.use(c, all.map((v) => v.uid)) : this.trigger(c);
    if (this.def(c).display) this.player(side).lastDisplay = this.acts(c);
    if (!sketch) { const p = this.player(side); if (p.last !== c.uid) p.before = p.last; p.last = c.uid; }
    for (const a of this.table(side)) if (a.uid !== c.uid) this.by(a, () => this.def(a).onAllyPlayed?.(this, a, c, room));
    if (sketch) this.answer(c, room);
    for (const v of vows) this.keep(v, side, c, room, false);
    if (snare !== undefined) this.as({ src: snare }, () => this.destroy(c, this.find(snare)));
    for (const e of this.at(room, other(side))) this.by(e, () => this.def(e).onEnemyPlayed?.(this, e, c));
    for (const e of this.table(other(side))) this.by(e, () => this.def(e).onRivalPlayed?.(this, e, c));
    this.as({}, () => this.bait(other(side), 'play', c, room, unveiled));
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
    else this.emit('promise', { uid: c.uid, ...(what === 'stone' ? { what } : what === 'burn' ? { what: 'doom' as const } : what === 'three' ? { what: 'sketch' as const } : { n: mark }) });
  }
  /** Whether this card's `mark` says how a promise of its own is doing. */
  private vows(c: Card): boolean { return !!(this.def(c).tarot || this.def(c).hushes || this.def(c).pledges || this.def(c).burns || this.def(c).triples); }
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

  /** Use a Sketch, then file it away for good. With somebody behind it who promised that, it goes round all three rooms. */
  private use(c: Card, guides: number[] = []): void {
    const p = this.player(c.owner), dog = this.active('cerberus', other(c.owner));
    if (dog) this.by(dog, () => this.emit('blocked', { uid: c.uid, what: 'sketch' }));
    else {
      const pupil = this.table(c.owner).find((a) => a.mark !== this.turn && this.plays(a, 'draughtsman'));
      if (pupil) pupil.mark = this.turn;
      p.stats.sketches++;
      // Counted before it starts: the Sketch may well be the end of whoever repeats it.
      const home = c.room, guide = guides.at(-1), times = 1 + (pupil ? this.repeats(pupil) : 0);
      for (const r of guide === undefined ? [home] : [home, ...this.otherRooms(home)]) {
        if (r !== c.room) { this.lift(c); c.room = r; this.s.rooms[r].sketches[c.owner].push(c); }
        for (let i = 0; i < times; i++) {
          // The card that played it isn't using it again, so the first time it only answers for itself.
          this.emit('sketch', { uid: c.uid, src: pupil && i ? pupil.uid : r === home ? c.uid : guide });
          this.by(c, () => this.def(c).sketch!(this, c));
        }
      }
    }
    for (const x of guides) { const from = this.find(x); if (from?.mark && this.def(from).triples) from.mark = 0; }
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
    p.safeHour = this.turn; p.safeBy = c.uid;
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
    if (this.ending) return;
    c.free = this.turn + 1; this.emit('cost', { uid: c.uid, n: 0 });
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

  /** Run a card's Unveil ability, honouring everything that blocks or repeats it. With `late`, it works even if the card has just left the table. Says whose Unveil it was, if it happened. */
  trigger(c: Card, late = false): string | undefined {
    const d = this.def(c), room = late ? this.spot(c) : c.room, id = this.acts(c);
    if (!d.unveil || room < 0 || this.deep(id) || this.airless(c, room)) return undefined;
    let times = 1 + (this.rule(room)?.echo ? 1 : 0) + (this.has(c, 'second-coat') ? 1 : 0);
    const priestess = this.allies(c).find((a) => a.mark !== this.turn && this.plays(a, 'priestess-of-fumes'));
    if (priestess) { priestess.mark = this.turn; times += this.repeats(priestess); }
    this.perform(c, id, times, d.unveil);
    return CARDS[id].unveil ? id : undefined;
  }
  /** Use another card's Unveil ability as if it were this card's own. */
  channel(c: Card, id: string): void {
    const f = CARDS[id]?.unveil, room = this.spot(c);
    if (f && room >= 0 && !this.deep(id) && this.trail.length < 12 && !this.airless(c, room)) this.perform(c, id, 1, f);
  }
  /** Has this Unveil happened inside itself too often already? */
  private deep(id: string): boolean { return this.trail.filter((t) => t.id === id).length >= CHAIN; }
  /** Show that no Unveil happens in this room, if that's so. */
  private airless(c: Card, room: number): boolean {
    const pump = this.pump(room);
    if (!this.rule(room)?.noUnveil && !pump) return false;
    this.as(pump ? { src: pump.uid } : { srcRoom: room }, () => this.emit('blocked', { uid: c.uid, what: 'unveil' }));
    return true;
  }
  private perform(c: Card, id: string, times: number, f: (g: Game, c: Card) => void): void {
    const side = c.owner, p = this.player(side);
    this.trail.push({ id, kin: new Set([c.uid]) });
    // One that has gone over to the other side doesn't come back by doing it again.
    for (let i = 0; i < times && c.owner === side; i++) {
      if (i === 1 && this.has(c, 'second-coat')) this.shine(c);
      p.stats.unveils++;
      this.emit('unveil', { uid: c.uid });
      this.by(c, () => f(this, c));
      this.notice(side, { kind: 'unveil', card: c, n: 1 });
    }
    this.trail.pop();
    // An augment's Unveil isn't one that another card could repeat.
    if (id !== 'crystal-gazer' && CARDS[id].unveil) p.history.push(id);
  }

  /** Run a card's Hour's end ability. */
  tick(c: Card): void {
    const f = this.def(c).hour;
    if (!f || c.room < 0) return;
    const late = Number(this.has(c, 'late-hours')), night = this.at(c.room, c.owner).find((a) => this.plays(a, 'night')), times = 1 + late + (night ? this.repeats(night) : 0);
    for (let i = 0; i < times && c.room >= 0 && c.revealed; i++) {
      if (late && i === 1) this.shine(c);
      this.emit('tick', { uid: c.uid, ...(night && i > late ? { src: night.uid } : {}) });
      this.by(c, () => f(this, c));
    }
  }

  /** The end of an hour always runs in this order: rooms, then cards, then Commissions. */
  private endHour(order: Side[]): void {
    this.s.rooms.forEach((_, r) => { this.step(); const rule = this.rule(r); if ((rule?.due ?? this.s.hour) === this.s.hour) this.as({ srcRoom: r }, () => rule?.onHour?.(this, r)); });
    for (const side of order) {
      for (const c of this.table(side)) { this.step(); this.tick(c); }
      for (const c of this.player(side).hand.slice()) { this.step(); if (this.player(side).hand.includes(c)) this.by(c, () => this.def(c).handHour?.(this, c)); }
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
    // The night can end before anybody saw it coming. Then the last doubling is still to come.
    if (!s.doubled) { s.stake *= 2; s.doubled = true; }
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
      revealed: false, created, home: created ? null : owner, moves: 0, movedAt: 0, movedHour: 0, snuffed: false, mark: 0, touched: false, progress: 0, pushed: 0, done: false,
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
  private refresh(c: Card): void { c.snuffed = false; c.mark = 0; c.touched = false; c.progress = 0; c.pushed = 0; c.done = false; c.stone = false; delete c.wish; if (this.def(c).tarot) this.omen(c); this.ready(c); }
  /** Turn up a tarot card this reader hasn't shown yet. */
  omen(c: Card): void {
    const seen = c.omens ? c.omens.split(' ') : [], ids = Object.keys(ARCANA), left = ids.filter((id) => !seen.includes(id));
    c.omens = (left.length ? [this.pick(left)!, ...seen] : [this.pick(ids.filter((id) => id !== seen[0]))!]).join(' ');
  }

  /** Insured: the first time it's lost, it comes back to the hand, as long as there's space. Until then, the insurance stands. */
  private insure(c: Card, zone: Card[]): void {
    if (!this.has(c, 'insured') || c.claimed || !zone.includes(c) || this.full(c.owner)) return;
    c.claimed = true;
    this.by(c, () => this.glaze(c, () => { if (this.give(c.owner, c)) this.buff(c, 2); }));
  }
  private lift(c: Card): void {
    const p = this.player(c.owner);
    if (c.room >= 0) this.left.set(c.uid, c.room);
    const zones = c.room >= 0 ? [this.s.rooms[c.room].cards[c.owner], this.s.rooms[c.room].sketches[c.owner]] : [p.hand, p.deck, p.discard, p.destroyed, p.banished, p.cradle];
    for (const z of zones) { const i = z.indexOf(c); if (i >= 0) z.splice(i, 1); }
    c.room = -1;
    delete c.ice;
  }
  private shift(c: Card, room: number): void {
    this.lift(c);
    c.room = room;
    this.s.rooms[room].cards[c.owner].push(c);
  }
  private afterMove(c: Card): void {
    c.moves++;
    this.player(c.owner).stats.moved++;
    c.movedAt = this.s.players[0].stats.moved + this.s.players[1].stats.moved;
    this.emit('move', { uid: c.uid, room: c.room });
    this.settleDown(c);
    this.by(c, () => this.def(c).onMoved?.(this, c));
    for (const a of this.table(c.owner)) if (a.uid !== c.uid) this.by(a, () => this.def(a).onAllyMoved?.(this, a, c));
    if (c.room >= 0) for (const e of this.at(c.room, other(c.owner))) this.by(e, () => this.def(e).onEnemyMoved?.(this, e, c));
    for (const e of this.table(other(c.owner))) this.by(e, () => this.def(e).onRivalMoved?.(this, e, c));
    const r = c.room;
    if (r >= 0) this.as({ srcRoom: r }, () => this.rule(r)?.onMovedIn?.(this, r, c));
    this.notice(c.owner, { kind: 'move', card: c, n: 1 });
  }

  move(c: Card, room: number): boolean {
    if (c.veiled || c.room < 0 || room === c.room || room < 0 || room > 2) return false;
    if (this.pinned(c)) { this.emit('resist', { uid: c.uid }); return false; }
    if (!this.hasSpace(room, c.owner)) return false;
    const back = this.rebound(c);
    // Whoever wanted it there goes there instead. If that's where they are already, they come here.
    if (back) { this.bounce(c, back, () => this.move(back, back.room === room ? c.room : room)); return false; }
    this.shift(c, room);
    this.afterMove(c);
    return true;
  }
  moveRandom(c: Card): boolean {
    const to = this.pick(this.otherRooms(c.room).filter((r) => this.hasSpace(r, c.owner))), back = to === undefined || this.pinned(c) ? undefined : this.rebound(c);
    if (back) { this.bounce(c, back, () => this.moveRandom(back)); return false; }
    return to !== undefined && this.move(c, to);
  }

  /** Give a card Power for good, or take it away. Says how much it came to, before anything else answers that. */
  buff(c: Card | undefined, n: number, by?: Card): number {
    if (!c || !n || c.veiled || this.isSketch(c)) return 0;
    if (this.passOn(c, n)) return 0;
    const v = this.settle(n, c);
    if (!v) { this.emit('resist', { uid: c.uid }); return 0; }
    const back = v < 0 ? this.rebound(c, by) : undefined;
    if (back) { this.bounce(c, back, () => this.buff(back, v, c)); return 0; }
    c.mod += v;
    this.note(c, v);
    this.emit('buff', { uid: c.uid, n: v });
    if (v < 0) { this.weakened(c, -v, by); return v; }
    this.notice(c.owner, { kind: 'grow', card: c, n: v });
    if (c.room < 0 || !c.revealed) return v;
    this.by(c, () => this.def(c).onGrow?.(this, c, v));
    for (const a of this.table(c.owner)) {
      const more = a.uid === c.uid || !this.def(a).display ? 0 : this.shown(a).reduce((sum, x) => sum + (x.grow ?? 0), 0);
      if (!more) continue;
      this.by(a, () => { this.imbue(c, more); this.emit('buff', { uid: c.uid, n: more }); });
    }
    return v;
  }
  /** Hand Power that a card would gain to another one, if that's what it does. */
  private passOn(c: Card, n: number): boolean {
    const heir = n > 0 ? this.def(c).heir?.(this, c) : undefined;
    if (heir) this.by(c, () => this.buff(heir, n));
    return !!heir;
  }
  /**
   * Give the Power a card has just gained to the others on its side of the room as well. Power shared like this isn't shared any further, and it doesn't go to a card that
   * would only hand it straight back, so it always ends.
   */
  share(c: Card, n: number): void {
    if (this.sharing) return;
    this.sharing = true;
    for (const a of this.allies(c)) if (this.def(a).heir?.(this, a)?.uid !== c.uid) this.buff(a, n);
    this.sharing = false;
  }
  /** A card has lost Power for good. When an enemy card is behind it, that side keeps count. */
  private weakened(c: Card, n: number, by?: Card): void {
    for (const a of this.table()) this.by(a, () => this.def(a).onAnyWeakened?.(this, a, c));
    if (by && by.owner !== c.owner) {
      this.player(by.owner).stats.drained += n;
      for (const a of this.table(by.owner)) this.by(a, () => this.def(a).onEnemyWeakened?.(this, a, c));
    }
    this.pass(c, n);
  }
  /** Cards like Hygieia make the enemy card that faces this one lose as much. What they pass on isn't passed on any further. */
  private pass(c: Card, n: number): void {
    if (this.echoing || c.room < 0 || !c.revealed) return;
    for (const a of this.at(c.room, c.owner)) if (a.uid !== c.uid && this.def(a).display) for (const x of this.shown(a)) {
      const foe = x.passes ? this.facing(c) : undefined;
      if (!foe) continue;
      this.echoing = true; this.by(a, () => this.buff(foe, -n, a)); this.echoing = false;
    }
  }
  /** Drink: this card takes Power from the strongest enemy card in its room, or a random one of those that tie, unless it says which card. Says whether there was one. */
  drink(c: Card, n: number, from?: Card): boolean {
    const [e] = from ? [from] : this.one(this.strongest(this.enemies(c)));
    if (!e) return false;
    const got = Math.max(0, -this.buff(e, -n - this.lent(c.owner, (x) => x.drink, c), c));
    this.buff(c, got);
    if (got) for (const a of this.table(c.owner)) this.by(a, () => this.def(a).onAllyDrank?.(this, a, c));
    return true;
  }
  buffEach(cs: Card[], n: number, by?: Card): void { for (const c of cs) this.buff(c, n, by); }
  setPower(c: Card, v: number): void {
    const n = v - this.raw(c);
    if (c.veiled) return;
    if (n && c.ice !== undefined) { this.emit('resist', { uid: c.uid }); return; }
    if (this.passOn(c, n)) return;
    const back = n < 0 ? this.rebound(c) : undefined;
    if (back) { this.bounce(c, back, () => this.buff(back, n, c)); return; }
    this.imbue(c, n);
    this.emit('buff', { uid: c.uid, n });
    if (n < 0) this.weakened(c, -n);
    else if (n > 0 && c.room >= 0 && c.revealed) this.by(c, () => this.def(c).onGrow?.(this, c, n));
  }

  /** The Wild Hunt gathers: every copy grows, wherever it is, and can be moved in the next hour. If none is in play, one joins the hand. */
  gather(side: Side, n: number): void {
    const p = this.player(side), hunts = (cs: Card[]) => cs.filter((c) => c.def === 'wild-hunt' && !c.veiled);
    const live = hunts([...this.s.rooms.flatMap((r) => r.cards[side]), ...p.hand, ...p.deck]);
    for (const c of [...live, ...hunts([...p.discard, ...p.destroyed])]) { if (n > 0) c.mark |= 2 << this.turn; this.buff(c, n); }
    if (live.length) return;
    p.hunt += n;
    if (this.full(side)) return;
    const c = this.make(side, 'wild-hunt');
    this.imbue(c, p.hunt); p.hunt = 0;
    this.give(side, c);
  }

  /** Take away a card's abilities for as long as it stays on the table. */
  petrify(c: Card | undefined): boolean {
    if (!c || c.room < 0 || c.stone || c.veiled) return false;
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
    if (!c || c.room < 0 || c.veiled) return false;
    const room = c.room;
    if (this.def(c).undying || this.keeper(c.owner, room)) {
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
    for (const a of this.table()) this.by(a, () => this.def(a).onAnyDestroyed?.(this, a, c));
    // What only lasts while a card is on the table ends here.
    if (c.room < 0) c.stone = c.snuffed = false;
    this.s.rooms.forEach((_, r) => this.as({ srcRoom: r }, () => this.rule(r)?.onLost?.(this, r, c)));
    this.bait(c.owner, 'ruin', c, room, undefined, true);
    this.notice(c.owner, { kind: 'destroy', card: c, n: 1 });
    return true;
  }

  /** Out of a hand, out of somebody's care, or straight out of a deck when it's buried. */
  discard(c: Card | undefined): boolean {
    if (!c) return false;
    const p = this.player(c.owner);
    const buried = p.deck.includes(c);
    if (!buried && !p.hand.includes(c) && !p.cradle.includes(c)) return false;
    // Somebody on the other side may be waiting to catch it.
    if (this.bait(other(c.owner), 'loss', c, undefined, undefined, true)) return false;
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
  /** Exhume: a lost card comes back to the table and uses its Unveil again. It keeps its Power changes. `side` is who gets it, if that isn't who lost it, and `first` happens once it's back, before its Unveil. */
  exhume(c: Card | undefined, room: number, side = c?.owner, first?: () => void): boolean {
    if (!c || side === undefined || !this.buried(c) || !this.hasSpace(room, side)) return false;
    c.risen = true;
    if (c.owner !== side) { this.lift(c); this.own(c, side); }
    this.arrive(c.owner, c, room, 'exhume', first);
    if (c.room < 0) return true;
    this.by(c, () => this.def(c).onExhumed?.(this, c));
    for (const a of this.table(c.owner)) if (a.uid !== c.uid) this.by(a, () => this.def(a).onAllyExhumed?.(this, a, c));
    return true;
  }

  /**
   * A side's hand and its lost pile trade places. Everything in the hand is discarded, and everything that was lost before is Exhumed to the hand, the newest
   * loss first. What the hand can't hold stays lost.
   */
  turnOver(side: Side): void {
    const p = this.player(side), old = [...p.discard, ...p.destroyed].sort((a, b) => b.lostAt - a.lostAt);
    for (const c of p.hand.slice()) this.discard(c);
    for (const c of old) {
      if (this.full(side)) return;
      if (!p.discard.includes(c) && !p.destroyed.includes(c)) continue;
      c.risen = true;
      this.give(side, c);
      this.by(c, () => this.def(c).onExhumed?.(this, c));
      for (const a of this.table(side)) this.by(a, () => this.def(a).onAllyExhumed?.(this, a, c));
    }
  }

  /** Take a card out of its owner's hand until the last hour. This one has it in her care for as long as she's on the table. */
  cradle(c: Card, x: Card): void {
    this.lift(x);
    x.mark = c.uid;
    this.player(x.owner).cradle.push(x);
    this.emit('cradle', { uid: x.uid, side: x.owner });
  }
  /** It's the last hour, so a card that's in somebody's care arrives beside her. If her side is full, it goes back to the hand. */
  private deliver(x: Card): void {
    const c = this.find(x.mark);
    if (!c || c.room < 0 || !this.player(x.owner).cradle.includes(x)) return;
    x.mark = 0;
    this.by(c, () => {
      if (x.owner !== c.owner) { this.lift(x); this.own(x, c.owner); this.player(c.owner).cradle.push(x); }
      if (!this.arrive(c.owner, x, c.room) && !this.give(c.owner, x)) this.discard(x);
    });
  }
  /** Whoever had a card in her care has left the table, so that card is lost as well. Says whether there was one. */
  private orphans(): boolean {
    let any = false;
    for (const p of this.s.players) for (const x of p.cradle.slice()) {
      const c = this.find(x.mark);
      if (c && c.room >= 0) continue;
      this.as(c ? { src: c.uid } : {}, () => this.discard(x));
      any = true;
    }
    return any;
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
    return !!rule && (rule.spent?.(this, r) ?? (rule.due ?? Infinity) < this.s.hour);
  }
  /** Turn a room into a random one that isn't part of this match, and that still has something to do. The cards stay where they are. `not` lists rooms it can't become either. */
  redecorate(r: number, not: string[] = []): void {
    const def = this.pick(Object.keys(ROOMS).filter((id) => !not.includes(id) && !this.s.rooms.some((x) => x.def === id) && (ROOMS[id].due ?? Infinity) >= this.s.hour && Math.min(ROOMS[id].ends ?? Infinity, ROOMS[id].shut ?? Infinity) > this.s.hour));
    if (!def) return;
    Object.assign(this.s.rooms[r], { def, mark: [0, 0] });
    this.unlock(r);
  }

  /** Two rooms trade places. Only the rooms: every card and Sketch stays where it is, and gets another room's rule. */
  tradeRooms(a: number, b: number): void {
    const { rooms } = this.s, own = (r: number) => { const { def, open, opens, mark } = rooms[r]; return { def, open, opens: open ? undefined : opens ?? r + 1, mark }; }, was = own(a);
    Object.assign(rooms[a], own(b)); Object.assign(rooms[b], was);
    this.emit('trade', { room: a, n: b });
    for (const r of [a, b]) for (const side of [0, 1] as Side[]) for (const c of this.at(r, side)) if (c.revealed) this.settleDown(c);
  }
  /** The sun stands still, so the next hour gets the number this one has, even if this was the last. It can't do that twice in a row, or a night might never end. */
  halt(c: Card): void {
    if (this.s.still) { this.emit('resist', { uid: c.uid }); return; }
    this.s.still = 'next';
    this.emit('still', { uid: c.uid, n: this.s.hour });
  }
  /** Make the night an hour longer for both players, for good. */
  prolong(c: Card): void {
    if (!this.extendable) { this.emit('resist', { uid: c.uid }); return; }
    this.s.seventh = c.uid;
    this.emit('seventh', { uid: c.uid, n: HOURS + 1 });
  }
  /** Fold every other copy of this card in its owner's hand and deck into it. It gains their Power, and they leave the match. */
  merge(c: Card): void {
    const p = this.player(c.owner), kin = [...p.hand, ...p.deck].filter((x) => x.def === c.def && x.uid !== c.uid);
    if (!kin.length) return;
    for (const x of kin) this.lift(x);
    this.emit('merge', { uid: c.uid, side: c.owner, n: kin.length });
    this.buff(c, kin.reduce((n, x) => n + this.raw(x), 0));
  }

  /**
   * This card and another one on its side become one. This is the one that stays: it gains the other's Power, and has its abilities instead of its own, just as far along as they were there.
   * The other one leaves the match, which doesn't count as losing it. An Unveil it had happens again, but a Touch it had can't be used any more: this one has been touched.
   */
  fuse(c: Card, x: Card): void {
    if (c.room < 0 || x.room < 0 || x.veiled) return;
    if (c.ice !== undefined) { this.emit('resist', { uid: c.uid }); return; }
    const id = this.acts(x), n = this.raw(x);
    this.lift(x);
    this.emit('merge', { uid: c.uid, side: c.owner, n: 1, of: x.uid });
    this.buff(c, n);
    c.dream = c.fused = id === c.def ? '' : id;
    this.refresh(c);
    for (const k of ['mark', 'touched', 'progress', 'pushed', 'done', 'once', 'snuffed', 'stone'] as const) Object.assign(c, { [k]: x[k] });
    if (x.armed === undefined) delete c.armed; else c.armed = x.armed;
    c.touched = true;
    if (x.omens) c.omens = x.omens;
    if (x.wish) c.wish = x.wish;
    if (x.extra && !c.extra) { c.extra = x.extra; c.lent = x.lent; c.claimed = x.claimed; }
    // Whatever that one had promised or was waiting for is up to this one now.
    const heir = <T extends { by: number }>(y: T): T => (y.by === x.uid ? { ...y, by: c.uid } : y);
    for (const p of this.s.players) {
      p.vows = p.vows.map((v) => (v.uid === x.uid ? { ...v, uid: c.uid } : v)); p.calls = p.calls.map(heir);
      if (p.safeBy === x.uid) p.safeBy = c.uid;
      for (const y of p.cradle) if (y.mark === x.uid) y.mark = c.uid;
    }
    for (const r of this.s.rooms) r.snares = r.snares.map(heir);
    this.s.veil = heir(this.s.veil);
    if (this.s.seventh === x.uid) this.s.seventh = c.uid;
    this.emit('dream', { uid: c.uid });
    this.settleIn(c, !this.unveiling(id));
  }

  /** Shuffle a card into its owner's deck: a new one, or one from the table. */
  stow(side: Side, what: string | Card): boolean {
    const c = typeof what === 'string' ? this.make(side, what) : what;
    if (c.veiled) return false;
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
    this.emit('give', { side, uid: c.uid, ...this.twin(c) });
    this.joined(c);
    return c;
  }
  /** A card has joined a hand from anywhere but the deck. */
  private joined(c: Card): void { for (const a of this.table(c.owner)) this.by(a, () => this.def(a).onAllyGiven?.(this, a, c)); }
  /** The card that a fresh copy was made of, if both players can see where that one is. */
  private twins = new Map<number, number>();
  private twin(c: Card): { of?: number } { const of = this.twins.get(c.uid); this.twins.delete(c.uid); return of === undefined ? {} : { of }; }
  /** A copy keeps the original's Power changes. With `shown`, everybody gets to know which card it's a copy of, wherever that one is. */
  copyOf(c: Card, side: Side, shown = c.room >= 0): Card {
    const n = this.make(side, c.def);
    if (shown) this.twins.set(n.uid, c.uid);
    n.base = c.base; n.mod = c.mod; n.cost = c.cost; n.costMod = c.costMod; n.dream = c.dream; if (c.fused) n.fused = c.fused; n.omens = c.omens; n.distorts = c.distorts;
    if (c.turned) n.turned = true;
    if (c.extra) n.extra = c.extra;
    if (c.printed) n.printed = c.printed;
    if (c.gift) n.gift = c.gift;
    if (c.log) n.log = c.log;
    // What was painted over for a draft is simply printed on the copy.
    if (c.printed && c.home !== null) { n.log = c.log?.filter((x) => x.how !== 'gift'); this.square(n, 'gift'); }
    for (const t of this.trail) if (t.kin.has(c.uid)) t.kin.add(n.uid);
    // If its maker has no look of its own to pass on, it looks like the original.
    if (c.owner === side) n.wears = chain(n.wears, c.wears);
    return n;
  }

  /** Print another Cost and Power on a card that has just been made, and forget whatever had changed them. */
  redone(c: Card, cost: number, power: number): Card {
    c.cost = cost; c.costMod = 0; c.base = this.isSketch(c) ? 0 : power; c.mod = 0; c.distorts = 0; c.printed = [cost, c.base]; delete c.log; delete c.gift;
    return c;
  }

  returnToHand(c: Card | undefined, costMod = 0): boolean {
    if (!c || c.room < 0 || c.veiled) return false;
    if (!this.loose(c)) { this.emit('resist', { uid: c.uid }); return false; }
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
    this.ready(c);
    this.emit(as, { uid: c.uid, room, ...this.twin(c) });
    this.settleDown(c);
    return c;
  }

  /**
   * Put a card onto the table through another card's effect. Its Unveil happens, unless something there stops it.
   * An Unveil can't set off the one of its own copies this way, or a card that brings a copy of itself would fill the museum.
   */
  arrive(side: Side, what: string | Card, room: number, as: 'summon' | 'exhume' = 'summon', first?: () => void): Card | undefined {
    const c = this.summon(side, what, room, as);
    if (!c) return undefined;
    first?.();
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
  transform(c: Card, id: string, keep: 'changes' | 'all' | 'nothing' = 'changes'): void {
    this.become(c, id);
    if (keep !== 'all') c.base = CARDS[id].power;
    if (keep === 'nothing') { c.mod = 0; delete c.gift; delete c.extra; delete c.log; }
    // A Sketch has no Power for a change to count on.
    if (this.isSketch(c)) c.mod = 0;
    c.costMod = 0;
    this.square(c, 'kept');
    this.emit('transform', { uid: c.uid });
  }
  /** Become another card for good and use its Unveil. Power changes stay. */
  pose(c: Card, id: string): void {
    this.transform(c, id);
    if (c.room >= 0) this.settleIn(c, !this.unveiling(id));
  }
  /** Is this Unveil in the middle of happening? */
  private unveiling(id: string): boolean { return this.trail.some((t) => t.id === id); }
  /** Take on another card's abilities and use its Unveil, unless only the text is handed on. Name, art, Cost and Power stay its own. */
  learn(c: Card, id: string, unveil = true): void {
    c.dream = id;
    this.refresh(c);
    this.emit('dream', { uid: c.uid });
    if (c.room >= 0) this.settleIn(c, unveil && !this.unveiling(id));
  }
  private become(c: Card, id: string): void {
    // Of what's on its list, only changes on top of the printed Power go with it. If it was Distorted, those are what had happened to its Cost.
    if (c.distorts % 2) { delete c.log; delete c.gift; } else c.log = c.log?.filter((x) => x.how !== 'kept' && x.how !== 'print' && !(x.how === 'gift' && c.printed));
    Object.assign(c, this.origin(c.owner));
    delete c.printed;
    c.def = id; c.cost = CARDS[id].cost; c.created = true; c.home = null; c.dream = ''; c.omens = ''; c.distorts = 0; delete c.ice;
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
    if (!c || c.veiled || this.isSketch(c)) return false;
    const d = this.pick(STRAYS.filter((x) => x.cost === this.price(c) + 1));
    if (!d) { this.emit('resist', { uid: c.uid }); return false; }
    this.become(c, d.id);
    c.base = d.power;
    if (dream) { c.dream = dream; c.omens = ''; }
    if (sameCost) c.costMod--;
    this.square(c, 'kept');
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
    if (!c || c.veiled || this.isSketch(c)) return false;
    const cost = Math.max(0, c.cost + c.costMod), n = cost - this.raw(c), v = this.settle(n, c);
    if ((n < 0 && !v) || c.ice !== undefined) { this.emit('resist', { uid: c.uid }); return false; }
    const back = v < 0 ? this.rebound(c, by) : undefined;
    if (back) { this.bounce(c, back, () => this.buff(back, v, c)); return false; }
    this.bend(c, v - n);
    this.emit('distort', { uid: c.uid });
    if (v < 0) this.weakened(c, -v, by);
    else if (v > 0 && c.room >= 0 && c.revealed) this.by(c, () => this.def(c).onGrow?.(this, c, v));
    return true;
  }

  /** Trade a card's Cost and Power. `spared` is the Power it holds on to that it would have lost. */
  private bend(c: Card, spared = 0): void {
    const was = this.raw(c);
    [c.base, c.cost, c.mod, c.costMod] = [c.cost, c.base, Math.max(0, c.cost + c.costMod) - c.cost + spared, c.mod];
    c.distorts++;
    this.note(c, this.raw(c) - was, 'distort');
    this.player(c.owner).stats.distorts++;
  }

  /** Give a card another Cost and Power, as if they had been printed on it. Whatever it had gained or lost stays on top. */
  reprint(c: Card, cost: number, power: number): void { delete c.printed; c.cost = cost; c.base = power; c.log = c.log?.filter((x) => x.how !== 'print'); this.square(c, 'print'); this.emit('reprint', { uid: c.uid }); }

  /** Take a card out of the other side's deck and put it on your own side of a room. Its Unveil happens for you. */
  lure(c: Card, room: number, by: Card): void {
    const to = by.owner;
    if (!this.hasSpace(room, to)) return;
    this.lift(c); this.own(c, to);
    this.arrive(to, c, room);
  }
  /** Take some of the candles the other side has right now. */
  pinch(side: Side, n = 1): void {
    const from = this.player(other(side)), to = this.player(side);
    from.candles -= n; from.purse -= n; to.candles += n; to.purse += n;
    this.emit('candles', { side, n, when: 'stolen' });
  }
  /** Set how many candles a side has every hour, counted as the number it would have in this one. They go up by 1 an hour from there. */
  pace(side: Side, n: number): void {
    const p = this.player(side), by = n - this.s.hour - p.bonus;
    p.bonus += by;
    if (by) this.emit('candles', { side, n: by, when: 'always' });
  }

  steal(c: Card, by: Card): boolean {
    return by.owner !== c.owner && this.cross(c);
  }
  /** Move a card to the other side of its room, if there's space for it. */
  cross(c: Card): boolean {
    const room = c.room, to = other(c.owner);
    if (c.veiled) return false;
    if (room < 0 || !this.loose(c)) { this.emit('resist', { uid: c.uid }); return false; }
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
    if (c.room < 0 || room < 0 || c.owner === by.owner || c.veiled) return false;
    if (!this.loose(c) || (far && c.ice !== undefined)) { this.emit('resist', { uid: c.uid }); return false; }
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
    if (a.room < 0 || a.room !== b.room || a.owner === b.owner || a.veiled || b.veiled) return false;
    const stuck = [b, a].find((x) => !this.loose(x));
    if (stuck) { this.emit('resist', { uid: stuck.uid }); return false; }
    const room = a.room, sides: [Side, Side] = [b.owner, a.owner];
    this.lift(a); this.lift(b);
    [a, b].forEach((x, i) => { this.own(x, sides[i]); x.room = room; this.s.rooms[room].cards[sides[i]].push(x); });
    for (const x of [a, b]) this.emit('steal', { uid: x.uid, room });
    return true;
  }

  // ---- hidden information -----------------------------------------------------------------------

  /** Whether this side can look into the dark rooms. */
  charted(side: Side): boolean { return this.player(side).list.some((id) => CARDS[id]?.charts); }
  /** What one player is allowed to know. Bots plan on this, and a server would send it to a client. */
  viewFor(side: Side): State {
    const v = cloneState(this.s);
    const foe = v.players[other(side)];
    const hide = ({ gift, log, printed, extra, lent, claimed, turned, ice, wish, fused, armed, ...c }: Card): Card => ({ ...c, def: 'hidden', base: 0, mod: 0, cost: 0, costMod: 0, created: false, maker: '', wears: '', home: null, mark: 0, touched: false, progress: 0, pushed: 0, done: false, stone: false, dream: '', omens: '', free: 0, movedAt: 0, returns: 0, repaints: 0, distorts: 0, fights: 0, lostAt: 0, risen: false, once: false });
    foe.list = [];
    foe.hand = foe.hand.map(hide);
    // Who has a card in her care is plain to see. Which one it is isn't.
    foe.cradle = foe.cradle.map((c) => ({ ...hide(c), mark: c.mark }));
    foe.deck = foe.deck.map(hide).sort((a, b) => a.uid - b.uid); // in an order that says nothing about what’s on top
    // What was paid for a face-down card would give it away.
    for (const x of v.held) if (this.find(x.uid)?.owner !== side) x.paid = 0;
    for (const r of v.rooms) {
      for (const zone of [r.cards, r.sketches]) zone[other(side)] = zone[other(side)].map((c) => (c.revealed ? c : hide(c)));
      if (!r.open && !this.charted(side)) r.def = 'dark';
    }
    v.players[side].deck.sort((a, b) => a.def.localeCompare(b.def));
    v.rng = 0;
    return v;
  }
}

export type { Card, Room, Side, State };
