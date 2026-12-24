import { ARCANA, CARDS, COLLECTION, type Display, PAINTINGS, dreamt, stoned } from './cards';
import { DARK_ROOM, ROOMS } from './rooms';
import {
  type Card, type Clash, type EventType, type GameEvent, type Intent, type Notice, type Player, type Room, type Side, type State,
  DECK_SIZE, HAND_LIMIT, HOURS, ROOM_SPACES, other,
} from './types';

const newPlayer = (): Player => ({
  deck: [], hand: [], discard: [], destroyed: [], banished: [], candles: 0, purse: 0, bonus: 0, next: 0, finale: 0, taxHour: 0,
  raised: false, stats: { destroyed: 0, discarded: 0, moved: 0, returned: 0, unveils: 0, touches: 0, commissions: 0, sketches: 0, repaints: 0, distorts: 0 }, history: [],
  lastDisplay: '', hunt: 0, playedThisHour: 0, flatHour: 0, last: 0, vows: [], read: '',
});

const copyCards = (cs: Card[]): Card[] => cs.map((c) => ({ ...c }));

export function cloneState(s: State): State {
  const player = (p: Player): Player => ({
    ...p, deck: copyCards(p.deck), hand: copyCards(p.hand), discard: copyCards(p.discard),
    destroyed: copyCards(p.destroyed), banished: copyCards(p.banished), stats: { ...p.stats }, history: p.history.slice(), vows: p.vows.map((v) => ({ ...v })),
  });
  return {
    ...s,
    players: [player(s.players[0]), player(s.players[1])],
    rooms: s.rooms.map((r) => ({
      ...r, cards: [copyCards(r.cards[0]), copyCards(r.cards[1])],
      sketches: [copyCards(r.sketches[0]), copyCards(r.sketches[1])], played: [r.played[0], r.played[1]], line: [r.line[0].slice(), r.line[1].slice()],
      lock: [r.lock[0], r.lock[1]], mark: [r.mark[0], r.mark[1]],
    })),
    queue: s.queue.map((q) => ({ ...q })),
    result: s.result && { ...s.result },
  };
}

/** Power a side has in a room on top of its cards: `n` is added, and `by` multiplies the lot. */
export interface Bonus { from: Card | 'room'; n?: number; by?: number }

export interface Setup {
  seed: number;
  decks: [string[], string[]];
  rooms?: string[];
}

/**
 * The whole rule set. It is deterministic for a given seed and list of intents, and knows nothing
 * about the screen: every change is recorded as an event carrying a snapshot for the UI to play back.
 */
export class Game {
  events: GameEvent[] = [];
  /** Whose ability is running, so the screen can show where each effect comes from. */
  private actor: { src?: number; srcRoom?: number } = {};
  /** Whose Unveil abilities are happening right now, outermost first. */
  private trail: string[] = [];
  /** The room each card that left the table this hour was in. */
  private left = new Map<number, number>();

  constructor(public s: State, public recording = false) {}

  static create({ seed, decks, rooms }: Setup, recording = false): Game {
    const g = new Game({
      rng: seed >>> 0, nextUid: 1, hour: 0, players: [newPlayer(), newPlayer()], rooms: [],
      first: 0, stake: 1, pending: 0, queue: [], result: null,
    }, recording);
    const pool = g.shuffle(Object.keys(ROOMS));
    g.s.rooms = (rooms ?? pool.slice(0, 3)).map((def) => ({ def, open: false, cards: [[], []], sketches: [[], []], played: [0, 0], line: [[], []], lock: [0, 0], mark: [0, 0] }));
    for (const side of [0, 1] as Side[]) {
      if (decks[side].length !== DECK_SIZE) throw new Error(`A deck needs ${DECK_SIZE} cards.`);
      g.s.players[side].deck = g.shuffle(decks[side]).map((id) => g.make(side, id, false)); // shuffled first, so uids say nothing about the list
      // Some cards bring others along. Those are shuffled in with the rest.
      const p = g.s.players[side], extra = p.deck.flatMap((c) => CARDS[c.def].brings ?? []);
      if (extra.length) p.deck = g.shuffle([...p.deck, ...extra.map((id) => g.make(side, id))]);
      for (let i = 0; i < 3; i++) g.s.players[side].hand.push(g.s.players[side].deck.shift()!);
    }
    g.s.first = g.rnd() < 0.5 ? 0 : 1;
    g.startHour();
    return g;
  }

  clone(recording = false): Game { return new Game(cloneState(this.s), recording); }

  takeEvents(): GameEvent[] { const e = this.events; this.events = []; return e; }

  emit(t: EventType, data: Partial<GameEvent> = {}): void {
    if (this.recording) this.events.push({ t, ...this.actor, ...data, snap: cloneState(this.s) });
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

  def(c: Card) { return c.stone ? stoned(c.def) : c.dream ? dreamt(c.def, c.dream) : CARDS[c.def]; }
  /** The card whose abilities this one has: itself, unless it's dreaming. */
  acts(c: Card): string { return c.dream || c.def; }
  /** Sketches have no Power, take no space and are banished once used. */
  isSketch(c: Card): boolean { return !!CARDS[c.def].sketch; }
  roomDef(r: number) { return ROOMS[this.s.rooms[r].def] ?? DARK_ROOM; }
  /** Room rule, or undefined while the room is still dark. */
  rule(r: number) { return this.s.rooms[r].open ? this.roomDef(r) : undefined; }
  player(side: Side): Player { return this.s.players[side]; }

  at(room: number, side: Side): Card[] { return this.s.rooms[room].cards[side].filter((c) => c.revealed); }
  table(side?: Side): Card[] {
    const out: Card[] = [];
    for (const r of this.s.rooms) {
      if (side !== 1) for (const c of r.cards[0]) if (c.revealed) out.push(c);
      if (side !== 0) for (const c of r.cards[1]) if (c.revealed) out.push(c);
    }
    return out;
  }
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
  strongest(cs: Card[]): Card | undefined {
    return cs.reduce<Card | undefined>((a, b) => (!a || this.power(b) > this.power(a) ? b : a), undefined);
  }
  /** The Cost abilities go by on the table: the printed one, whatever a card was discounted to. A Distorted card has a new Cost, so that one counts. */
  price(c: Card): number { return c.distorts % 2 ? Math.max(0, c.cost + c.costMod) : c.cost; }
  /** The highest-Cost card, and the strongest of those that share it. */
  costliest(cs: Card[]): Card | undefined {
    return cs.reduce<Card | undefined>((a, b) => (!a || this.price(b) > this.price(a) || (this.price(b) === this.price(a) && this.power(b) > this.power(a)) ? b : a), undefined);
  }
  /** Power a card would gain from being Distorted. Below 0, it would lose some. */
  gain(c: Card): number { return Math.max(0, c.cost + c.costMod) - this.raw(c); }
  /** Your card that was played here most recently, out of those still hanging here. */
  latest(c: Card): Card | undefined {
    const r = this.spot(c), here = this.allies(c);
    return r < 0 ? undefined : this.s.rooms[r].line[c.owner].map((uid) => here.find((x) => x.uid === uid)).filter(Boolean).at(-1);
  }
  weakest(cs: Card[]): Card | undefined {
    return cs.reduce<Card | undefined>((a, b) => (!a || this.power(b) < this.power(a) ? b : a), undefined);
  }

  sameCost(c: Card): string[] { return PAINTINGS.filter((d) => d.cost === c.cost && d.id !== c.def).map((d) => d.id); }
  oneCosts(): string[] { return COLLECTION.filter((d) => d.cost === 1).map((d) => d.id); }

  spaces(room: number): number { return this.rule(room)?.spaces ?? ROOM_SPACES; }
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
    let n = 1;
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
  /** Can this side's cards be touched by the opponent? */
  guarded(side: Side): boolean { return !!this.active('night-watch', side); }

  private settle(n: number, target: Card, from: Side | null): number {
    if (n >= 0) return n;
    const d = this.def(target);
    if (d.steady || (target.room >= 0 && this.rule(target.room)?.calm)) return 0;
    if (from !== null && from !== target.owner && this.guarded(target.owner)) return 0;
    return d.defiant ? -n : n;
  }

  /**
   * A card's Power right now. It's worked out afresh every time, so ongoing effects always count the cards that are there.
   * `tell` hears about each part beyond the card's own lasting Power, and which card or room it comes from.
   */
  power(c: Card, tell?: (n: number, from: Card | 'room') => void): number {
    let v = this.raw(c);
    if (c.room < 0 || !c.revealed) return v;
    const add = (n: number, from: Card | 'room') => { v += n; if (n) tell?.(n, from); };
    for (const src of this.table()) {
      const d = this.def(src).display;
      if (d?.power || d?.apes) for (const x of this.shown(src)) if (x.power) add(this.settle(x.power(this, src, c), c, src.owner), x.thanks?.(this, src) ?? src);
    }
    const rule = this.rule(c.room);
    if (rule?.power) add(this.settle(rule.power(this, c.room, c), c, null), 'room');
    const own = this.def(c).display;
    if (own?.mult || own?.apes) for (const x of this.shown(c)) if (x.mult) add(v * x.mult(this, c) - v, c);
    return v;
  }
  /** Everything ongoing that changes a card's Power, by where it comes from. */
  parts(c: Card): { n: number; from: Card | 'room' }[] {
    const out: { n: number; from: Card | 'room' }[] = [];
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

  costOf(c: Card, room?: number): number {
    if (c.free && c.free === this.s.hour) return 0;
    let v = c.cost + c.costMod + (this.def(c).costShift?.(this, c) ?? 0);
    if (this.player(c.owner).taxHour === this.s.hour) v += 1;
    v = Math.max(0, v);
    if (this.player(c.owner).flatHour === this.s.hour) v = 4;
    for (const x of this.discounts(c)) v = Math.min(v, Math.max(1, v + x.n));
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
    if (!this.isSketch(c) && !this.hasSpace(room, side)) return 'Your side of this room is full.';
    if (r.lock[side] === this.s.hour) return 'You’re kept out of this room this hour.';
    if (rule?.limit && r.played[side] >= rule.limit) return `${rule.name} only takes one card from you each hour.`;
    const catcher = this.player(side).playedThisHour ? this.active('lightning-catcher', side) : undefined;
    if (catcher) return `${CARDS[catcher.def].name} only lets you play one card each hour.`;
    if (this.def(c).needsEmpty && r.cards[side].length) return `${this.def(c).name} needs a room where you have no cards.`;
    const cost = this.costOf(c, room);
    if (cost <= 2 && this.active('gate-angel', other(side), room)) return 'The Gate Angel bars cards that cost 2 or less.';
    if (cost > this.player(side).candles) return `Costs ${cost} candles. You have ${this.player(side).candles}.`;
    return null;
  }

  /** What this card would lose if it were played there. Shown to the player before they let go of it. */
  clashes(c: Card, room: number): Clash[] {
    const own = this.def(c), hush = own.sketch || own.plain ? undefined : this.hush(c), d = hush ? stoned(c.def) : own;
    const rule = this.rule(room), foe = other(c.owner), out: Clash[] = [];
    const stop = (what: Clash['what'], text: string, by?: Card) => { out.push({ what, text, by: by?.uid }); };
    if (d.sketch) {
      const dog = this.active('cerberus', foe);
      if (dog) stop('sketch', 'Cerberus will stop this Sketch', dog);
      return out;
    }
    if (hush) stop('stone', `${CARDS[hush.def].name} will take its abilities`, hush);
    if (d.unveil) {
      const pump = this.active('vacuum-philosopher', foe, room);
      if (rule?.noUnveil) stop('unveil', 'Its Unveil won’t happen here');
      else if (pump) stop('unveil', 'The Vacuum Philosopher will stop its Unveil', pump);
    }
    if (rule?.noDisplay && d.display) stop('display', 'Its On Display won’t work here');
    if (rule?.noHour && d.hour) stop('hour', 'Its Hour’s end won’t happen here');
    if (rule?.noTouch && d.touch) stop('touch', 'You can’t use its Touch here');
    if (rule?.sealed && (d.mobile || d.shifts)) stop('pinned', d.mobile ? 'It won’t be able to leave' : 'Cards here can’t be moved or destroyed');
    if (rule?.forget && d.later) stop('stone', 'It will lose its abilities');
    if (rule?.swaps) stop('change', 'It will turn into another card');
    if (rule?.dooms?.(this, room, c.owner) && !this.ahead(c, room)) stop('doom', 'It will be destroyed');
    if (rule?.crosses?.(this, room, c.owner) && !this.ahead(c, room) && this.loose(c) && this.hasSpace(room, foe)) stop('cross', 'It will change sides');
    return out;
  }

  /** Is another of this side's cards already waiting here, face down, to be turned over before this one? */
  private ahead(c: Card, room: number): boolean {
    for (const q of this.s.queue) {
      if (q.uid === c.uid) return false;
      const x = q.side === c.owner && q.kind === 'play' ? this.find(q.uid) : undefined;
      if (x && !x.revealed && x.room === room && !this.isSketch(x)) return true;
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
      if (x && !x.revealed && !this.isSketch(x)) by = !by && this.def(x).hushes && !this.rule(x.room)?.noUnveil ? x : undefined;
    }
    return by;
  }

  canMoveAtAll(c: Card): boolean {
    if (!c.revealed || c.room < 0 || c.movedHour === this.s.hour || !this.loose(c)) return false;
    const d = this.def(c);
    return d.mobile === 'always' || (d.mobile === 'once' && c.mark === 0) || !!this.rule(c.room)?.mobile
      || this.allies(c).some((a) => this.plays(a, 'flying-carpet'));
  }
  /** Nothing pins this card in place. */
  loose(c: Card): boolean { return !this.def(c).anchored && !(c.room >= 0 && this.rule(c.room)?.sealed); }

  whyNotMove(c: Card, room: number): string | null {
    if (!this.canMoveAtAll(c)) return 'This card can’t move this hour.';
    if (room === c.room) return 'It is already here.';
    if (!this.hasSpace(room, c.owner)) return 'Your side of this room is full.';
    return null;
  }

  whyNotTouch(c: Card): string | null {
    if (!this.def(c).touch || !c.revealed || c.room < 0) return 'This card has nothing to touch.';
    if (this.rule(c.room)?.noTouch) return `Touch abilities don’t work in ${this.rule(c.room)!.name}.`;
    if (c.touched) return 'This card has already been touched.';
    if (this.s.queue.some((q) => q.kind === 'touch' && q.uid === c.uid)) return 'You’re already touching this card.';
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
      p.candles -= paid;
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

  retreat(side: Side): void {
    if (this.s.result) return;
    this.s.result = { winner: other(side), florins: this.s.stake, reason: 'retreat' };
    this.emit('end');
  }

  // ---- hour flow --------------------------------------------------------------------------------

  startHour(): void {
    const s = this.s;
    s.hour++;
    if (s.pending) { s.stake *= 2 ** s.pending; s.pending = 0; }
    s.queue = [];
    for (const r of s.rooms) r.played = [0, 0];
    s.first = this.leader() ?? s.first;
    for (const side of [0, 1] as Side[]) {
      const p = s.players[side];
      p.playedThisHour = 0;
      let c = s.hour + p.bonus + p.next + (s.hour === HOURS ? p.finale : 0);
      s.rooms.forEach((_, r) => { c += this.rule(r)?.candles?.(this, r, side) ?? 0; });
      p.candles = p.purse = Math.max(0, c);
      p.next = 0;
    }
    this.emit('hour', { n: s.hour });
    for (const p of s.players) for (const c of p.hand) if (this.def(c).tarot) { this.omen(c); this.emit('omen', { uid: c.uid }); }
    if (s.hour <= 3) {
      const r = s.hour - 1;
      if (!s.rooms[r].open) this.unlock(r);
    }
    for (const side of [0, 1] as Side[]) this.draw(side);
    for (const side of [s.first, other(s.first)]) for (const c of this.table(side)) {
      const f = this.def(c).start;
      if (!f || c.room < 0) continue;
      this.emit('start', { uid: c.uid });
      this.by(c, () => f(this, c));
    }
  }

  resolve(plans: [Intent[], Intent[]]): void {
    const s = this.s;
    if (s.result) return;
    this.left.clear();
    const order: Side[] = [s.first, other(s.first)];
    for (const side of order) for (const i of plans[side]) this.stage(side, i);
    this.emit('lock');
    const queue = s.queue.slice();
    for (const q of queue) if (q.kind === 'move') { const c = this.find(q.uid); if (c) this.afterMove(c); }
    for (const side of order) {
      for (const q of queue) {
        if (q.side !== side || q.kind === 'move') continue;
        const c = this.find(q.uid);
        if (!c || c.room < 0) continue;
        if (q.kind === 'touch') { if (c.owner === side && !c.touched) this.touch(c); }
        else if (!c.revealed) this.reveal(c, q.paid ?? 0);
      }
    }
    this.endHour(order);
    if (s.hour >= HOURS) this.finish(); else this.startHour();
  }

  private reveal(c: Card, paid: number): void {
    const room = c.room, side = c.owner, sketch = this.isSketch(c);
    c.revealed = true;
    this.emit('reveal', { uid: c.uid, room, side });
    if (!sketch) this.s.rooms[room].line[side].push(c.uid);
    // Taken now, so a promise this card makes itself is for the one after it.
    const vows = sketch ? [] : this.player(side).vows.splice(0);
    for (const v of vows) if (v.what === 'stone') this.keep(v, side, c, room);
    if (this.def(c).display && this.rule(room)?.noDisplay) this.as({ srcRoom: room }, () => this.emit('blocked', { uid: c.uid, what: 'display' }));
    if (sketch) this.use(c); else this.trigger(c);
    if (this.def(c).display) this.player(side).lastDisplay = this.acts(c);
    if (!sketch) this.player(side).last = c.uid;
    for (const a of this.table(side)) if (a.uid !== c.uid) this.by(a, () => this.def(a).onAllyPlayed?.(this, a, c, room));
    for (const v of vows) if (v.what !== 'stone') this.keep(v, side, c, room);
    for (const e of this.at(room, other(side))) this.by(e, () => this.def(e).onEnemyPlayed?.(this, e, c));
    const rule = this.rule(room);
    if (rule?.onPlayed && (sketch || c.room === room)) this.as({ srcRoom: room }, () => rule.onPlayed!(this, room, c));
    this.notice(side, { kind: 'play', card: c, room, n: paid });
  }

  /** Promise something to the next card this side plays. `mark` tells the card's info that it's still waiting. */
  vow(c: Card, what: string, mark = 1): void {
    const p = this.player(c.owner);
    p.vows.push({ uid: c.uid, what });
    if (this.vows(c)) c.mark = mark;
    if (ARCANA[what]) { p.read = what; this.emit('promise', { uid: c.uid, def: what }); }
    else this.emit('promise', { uid: c.uid, ...(what === 'stone' ? { what } : { n: mark }) });
  }
  /** Whether this card's `mark` says how a promise of its own is doing. */
  private vows(c: Card): boolean { return !!(this.def(c).tarot || this.def(c).hushes || this.acts(c) === 'young-listener'); }
  /** Keep a promise. The card that made it may be in the lost pile, back in hand or painted over by now. */
  private keep(v: { uid: number; what: string }, side: Side, c: Card, room: number): void {
    const from = this.find(v.uid);
    if (from?.mark && this.vows(from)) from.mark = this.def(from).tarot ? 2 : 0;
    this.as({ src: v.uid }, () => {
      if (v.what === 'stone') { if (!this.def(c).plain) this.petrify(c); return; }
      if (!ARCANA[v.what]) { this.buff(c, Number(v.what)); return; }
      this.emit('fate', { uid: c.uid, def: v.what });
      ARCANA[v.what].cast(this, side, c, room);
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
        this.emit('sketch', { uid: c.uid, ...(pupil && i ? { src: pupil.uid } : {}) });
        this.by(c, () => this.def(c).sketch!(this, c));
      }
    }
    const room = c.room;
    this.lift(c);
    p.banished.push(c);
    this.emit('banish', { uid: c.uid, room });
  }

  /** Use a card's Touch ability. */
  private touch(c: Card): void {
    c.touched = true;
    this.player(c.owner).stats.touches++;
    const f = this.def(c).touch;
    for (let i = this.rule(c.room)?.echoTouch ? 2 : 1; i > 0; i--) {
      this.emit('touch', { uid: c.uid });
      this.by(c, () => f?.(this, c));
    }
  }

  /** Run a card's Touch ability without using it up. */
  borrowTouch(c: Card): void {
    const f = this.def(c).touch;
    if (!f || c.room < 0) return;
    this.emit('touch', { uid: c.uid });
    this.by(c, () => f(this, c));
  }
  /** Move a Commission along without its goal happening. It pays out at the end of the hour as usual. */
  advance(c: Card): void {
    const job = this.def(c).commission;
    if (!job || c.done || c.progress >= job.goal) return;
    c.progress++;
    this.emit('progress', { uid: c.uid, n: c.progress });
  }
  /** Change what a card costs. */
  recost(c: Card | undefined, n: number): void {
    if (!c) return;
    c.costMod += n;
    this.emit('cost', { uid: c.uid, n });
  }
  /** The room this side is losing by the most, or winning by the least. */
  behind(side: Side, among: number[]): number | undefined {
    const gap = (r: number) => this.total(r, other(side)) - this.total(r, side);
    return among.reduce<number | undefined>((a, b) => (a === undefined || gap(b) > gap(a) ? b : a), undefined);
  }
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
      x.done = true;
      this.player(x.owner).stats.commissions++;
      this.emit('commission', { uid: x.uid });
      this.by(x, () => this.def(x).commission!.reward(this, x));
    }
  }

  /** Run a card's Unveil ability, honouring everything that blocks or repeats it. With `late`, it works even if the card has just left the table. */
  trigger(c: Card, late = false): void {
    const d = this.def(c), room = late ? this.spot(c) : c.room;
    if (!d.unveil || room < 0) return;
    const pump = this.active('vacuum-philosopher', other(c.owner), room);
    if (this.rule(room)?.noUnveil || pump) {
      this.as(pump ? { src: pump.uid } : { srcRoom: room }, () => this.emit('blocked', { uid: c.uid, what: 'unveil' }));
      return;
    }
    let times = 1 + (this.rule(room)?.echo ? 1 : 0);
    const priestess = this.allies(c).find((a) => a.mark !== this.s.hour && this.plays(a, 'priestess-of-fumes'));
    if (priestess) { priestess.mark = this.s.hour; times += this.repeats(priestess); }
    const p = this.player(c.owner);
    const id = this.acts(c);
    this.trail.push(id);
    for (let i = 0; i < times; i++) {
      p.stats.unveils++;
      this.emit('unveil', { uid: c.uid });
      this.by(c, () => d.unveil!(this, c));
      this.notice(c.owner, { kind: 'unveil', card: c, n: 1 });
    }
    this.trail.pop();
    if (id !== 'crystal-gazer') p.history.push(id);
  }

  /** Run a card's Hour's end ability. */
  tick(c: Card): void {
    const f = this.def(c).hour;
    if (!f || c.room < 0 || !c.revealed) return;
    if (this.rule(c.room)?.noHour) { this.as({ srcRoom: c.room }, () => this.emit('blocked', { uid: c.uid, what: 'hour' })); return; }
    for (let i = this.rule(c.room)?.echoHour ? 2 : 1; i > 0; i--) {
      this.emit('tick', { uid: c.uid });
      this.by(c, () => f(this, c));
    }
  }

  /** The end of an hour always runs in this order: rooms, then cards, then Commissions. */
  private endHour(order: Side[]): void {
    this.s.rooms.forEach((_, r) => this.as({ srcRoom: r }, () => this.rule(r)?.onHour?.(this, r)));
    for (const side of order) {
      for (const c of this.table(side)) this.tick(c);
      for (const c of this.player(side).hand.slice()) this.by(c, () => this.def(c).handHour?.(this, c));
    }
    for (const side of order) this.notice(side, { kind: 'hour', n: 1 });
    this.payCommissions(order);
  }

  /** Side winning more rooms, then more total Power. Null when level. */
  leader(): Side | null {
    let rooms = 0, power = 0;
    for (const [a, b] of this.totals()) { rooms += Math.sign(a - b); power += a - b; }
    const lead = rooms || power;
    return lead > 0 ? 0 : lead < 0 ? 1 : null;
  }

  private finish(): void {
    const s = this.s;
    s.stake *= 2 ** (s.pending + 1);
    s.pending = 0;
    let rooms = 0;
    for (const [a, b] of this.totals()) rooms += Math.sign(a - b);
    const winner = this.leader();
    s.result = { winner, florins: winner === null ? 0 : s.stake, reason: winner === null ? 'draw' : rooms ? 'rooms' : 'power' };
    this.emit('end');
  }

  // ---- effects ----------------------------------------------------------------------------------

  make(owner: Side, id: string, created = true): Card {
    const d = CARDS[id];
    return {
      uid: this.s.nextUid++, def: id, owner, base: d.power, mod: 0, cost: d.cost, costMod: 0, room: -1,
      revealed: false, created, home: created ? null : owner, moves: 0, movedHour: 0, snuffed: false, mark: 0, touched: false, progress: 0, done: false,
      stone: false, dream: '', omens: '', free: 0, returns: 0, repaints: 0, distorts: 0,
    };
  }
  /** Hand a card over to a side. */
  own(c: Card, side: Side): void { c.owner = side; c.created = c.home !== side; }
  /** Forget everything that happened to a card on the table. */
  private refresh(c: Card): void { c.snuffed = false; c.mark = 0; c.touched = false; c.progress = 0; c.done = false; c.stone = false; if (this.def(c).tarot) this.omen(c); }
  /** Turn up a tarot card this reader hasn't shown yet. */
  private omen(c: Card): void {
    const seen = c.omens ? c.omens.split(' ') : [], ids = Object.keys(ARCANA), left = ids.filter((id) => !seen.includes(id));
    c.omens = (left.length ? [this.pick(left)!, ...seen] : [this.pick(ids.filter((id) => id !== seen[0]))!]).join(' ');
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
    this.by(c, () => this.def(c).onMoved?.(this, c));
    for (const a of this.table(c.owner)) if (a.uid !== c.uid) this.by(a, () => this.def(a).onAllyMoved?.(this, a, c));
    this.notice(c.owner, { kind: 'move', card: c, n: 1 });
  }

  move(c: Card, room: number, by?: Card): boolean {
    if (c.room < 0 || room === c.room || room < 0 || room > 2) return false;
    if (!this.loose(c) || (by && by.owner !== c.owner && this.guarded(c.owner))) { this.emit('resist', { uid: c.uid }); return false; }
    if (!this.hasSpace(room, c.owner)) return false;
    this.shift(c, room);
    this.afterMove(c);
    return true;
  }
  moveRandom(c: Card, by?: Card): boolean {
    const to = this.pick(this.otherRooms(c.room).filter((r) => this.hasSpace(r, c.owner)));
    return to !== undefined && this.move(c, to, by);
  }

  buff(c: Card | undefined, n: number, by?: Card): void {
    if (!c || !n || this.isSketch(c)) return;
    const v = this.settle(n, c, by ? by.owner : null);
    if (!v) { this.emit('resist', { uid: c.uid }); return; }
    c.mod += v;
    this.emit('buff', { uid: c.uid, n: v });
    if (v <= 0) return;
    this.notice(c.owner, { kind: 'grow', card: c, n: v });
    if (c.room < 0 || !c.revealed) return;
    for (const a of this.table(c.owner)) {
      const more = a.uid === c.uid || !this.def(a).display ? 0 : this.shown(a).reduce((sum, x) => sum + (x.grow ?? 0), 0);
      if (!more) continue;
      c.mod += more;
      this.by(a, () => this.emit('buff', { uid: c.uid, n: more }));
    }
  }
  setPower(c: Card, v: number): void {
    const n = v - this.raw(c);
    c.mod += n;
    this.emit('buff', { uid: c.uid, n });
  }

  /** The Wild Hunt gathers: every copy grows, wherever it is. If none is in play, one joins the hand. */
  gather(side: Side, n: number): void {
    const p = this.player(side), hunts = (cs: Card[]) => cs.filter((c) => c.def === 'wild-hunt');
    const live = hunts([...this.s.rooms.flatMap((r) => r.cards[side]), ...p.hand, ...p.deck]);
    for (const c of [...live, ...hunts([...p.discard, ...p.destroyed])]) this.buff(c, n);
    if (live.length) return;
    p.hunt += n;
    if (p.hand.length >= HAND_LIMIT) return;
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

  destroy(c: Card | undefined, by?: Card): boolean {
    if (!c || c.room < 0) return false;
    const room = c.room;
    if (this.def(c).steady || this.rule(room)?.sealed || (by && by.owner !== c.owner && this.guarded(c.owner))) {
      this.emit('resist', { uid: c.uid });
      return false;
    }
    if (this.def(c).slips) { this.by(c, () => this.repaint(c)); return false; }
    const p = this.player(c.owner);
    this.lift(c);
    p.destroyed.push(c);
    p.stats.destroyed++;
    this.emit('destroy', { uid: c.uid, room });
    this.by(c, () => this.def(c).onDestroyed?.(this, c, room));
    for (const a of this.table(c.owner)) this.by(a, () => this.def(a).onAllyDestroyed?.(this, a, c));
    this.s.rooms.forEach((_, r) => this.as({ srcRoom: r }, () => this.rule(r)?.onLost?.(this, r, c)));
    this.notice(c.owner, { kind: 'destroy', card: c, n: 1 });
    return true;
  }

  discard(c: Card | undefined): boolean {
    if (!c) return false;
    const p = this.player(c.owner);
    if (!p.hand.includes(c)) return false;
    this.lift(c);
    p.discard.push(c);
    p.stats.discarded++;
    this.emit('discard', { uid: c.uid, side: c.owner });
    this.by(c, () => this.def(c).onDiscarded?.(this, c));
    for (const a of this.table(c.owner)) this.by(a, () => this.def(a).onAllyDiscarded?.(this, a, c));
    this.s.rooms.forEach((_, r) => this.as({ srcRoom: r }, () => this.rule(r)?.onLost?.(this, r, c)));
    this.notice(c.owner, { kind: 'discard', card: c, n: 1 });
    return true;
  }

  draw(side: Side, card?: Card): Card | undefined {
    const p = this.player(side);
    const c = card ?? p.deck[0];
    if (!c || p.hand.length >= HAND_LIMIT) return undefined;
    this.lift(c);
    if (this.def(c).tarot && !c.omens) this.omen(c);
    p.hand.push(c);
    this.emit('draw', { side, uid: c.uid });
    for (const a of this.table(side)) this.by(a, () => this.def(a).onAllyDrawn?.(this, a, c));
    return c;
  }

  /** Open a room. */
  private unlock(r: number): void {
    this.s.rooms[r].open = true;
    this.emit('open', { room: r });
    this.as({ srcRoom: r }, () => this.roomDef(r).onOpen?.(this, r));
  }
  /** Turn a room into a random one that isn't part of this match. The cards stay where they are. */
  redecorate(r: number): void {
    const def = this.pick(Object.keys(ROOMS).filter((id) => !this.s.rooms.some((x) => x.def === id)));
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
    if (p.hand.length >= HAND_LIMIT) return undefined;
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
    return n;
  }

  returnToHand(c: Card | undefined, costMod = 0, by?: Card): boolean {
    if (!c || c.room < 0) return false;
    if (!this.loose(c) || (by && by.owner !== c.owner && this.guarded(c.owner))) { this.emit('resist', { uid: c.uid }); return false; }
    const p = this.player(c.owner);
    if (p.hand.length >= HAND_LIMIT) return false;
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
  summon(side: Side, what: string | Card, room: number): Card | undefined {
    if (!this.hasSpace(room, side)) return undefined;
    const c = typeof what === 'string' ? this.make(side, what) : what;
    if (c.def === 'hidden') { const d = CARDS[this.guess(c)]; c.def = d.id; c.base = d.power; c.cost = d.cost; }
    if (this.isSketch(c)) return undefined;
    this.lift(c);
    c.room = room; c.revealed = true;
    if (this.def(c).tarot && !c.omens) this.omen(c);
    this.s.rooms[room].cards[side].push(c);
    this.emit('summon', { uid: c.uid, room });
    return c;
  }

  /**
   * Put a card onto the table through another card's effect. Its Unveil happens, unless something there stops it.
   * An Unveil can't set itself off again this way, or a card that brings a copy of itself would fill the museum.
   */
  arrive(side: Side, what: string | Card, room: number): Card | undefined {
    const c = this.summon(side, what, room);
    if (!c) return undefined;
    this.settleIn(c, !this.trail.includes(this.acts(c)));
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
    if (keep === 'nothing') c.mod = 0;
    c.costMod = 0;
    this.emit('transform', { uid: c.uid });
    return true;
  }
  /** Become another card for good and use its Unveil. Power changes stay. */
  pose(c: Card, id: string): void {
    this.transform(c, id);
    if (c.room >= 0) this.settleIn(c, !this.trail.includes(id));
  }
  /** Take on another card's abilities and use its Unveil. Name, art, Cost and Power stay its own. */
  learn(c: Card, id: string): void {
    c.dream = id;
    this.refresh(c);
    this.emit('dream', { uid: c.uid });
    if (c.room >= 0) this.settleIn(c, !this.trail.includes(id));
  }
  private become(c: Card, id: string): void {
    c.def = id; c.cost = CARDS[id].cost; c.created = true; c.home = null; c.dream = ''; c.omens = ''; c.distorts = 0;
    this.refresh(c);
  }

  /** A card in hand dreams it's another one that costs the same, and has that card's abilities from now on. */
  dream(c: Card): boolean {
    const d = this.pick(PAINTINGS.filter((x) => x.cost === c.cost && !x.plain && !x.brings && x.id !== c.def && x.id !== this.acts(c)));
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
   * With `sameCost`, it can still be played for what it cost before.
   */
  repaint(c: Card | undefined, sameCost = false): boolean {
    if (!c || this.isSketch(c)) return false;
    const d = this.pick(PAINTINGS.filter((x) => x.cost === c.cost + 1));
    if (!d) { this.emit('resist', { uid: c.uid }); return false; }
    this.become(c, d.id);
    c.base = d.power;
    if (sameCost) c.costMod--;
    c.repaints++;
    this.player(c.owner).stats.repaints++;
    this.emit('repaint', { uid: c.uid });
    if (c.room >= 0 && c.revealed) this.settleIn(c, this.trail.length < 12);
    return true;
  }

  /**
   * A card's Cost and Power trade places, along with everything that has changed them, so a second time puts it back.
   * Bonuses from other cards aren't part of it. Whatever can't lose Power is left as it is.
   */
  distort(c: Card | undefined, by?: Card): boolean {
    if (!c || this.isSketch(c)) return false;
    const cost = Math.max(0, c.cost + c.costMod), n = cost - this.raw(c), v = this.settle(n, c, by ? by.owner : null);
    if ((n < 0 && !v) || (by && by.owner !== c.owner && this.guarded(c.owner))) { this.emit('resist', { uid: c.uid }); return false; }
    [c.base, c.cost, c.mod, c.costMod] = [c.cost, c.base, cost - c.cost + v - n, c.mod];
    c.distorts++;
    this.player(c.owner).stats.distorts++;
    this.emit('distort', { uid: c.uid });
    return true;
  }

  steal(c: Card, by: Card): boolean {
    if (by.owner === c.owner) return false;
    if (this.guarded(c.owner)) { this.emit('resist', { uid: c.uid }); return false; }
    return this.cross(c);
  }
  /** Move a card to the other side of its room, if there's space for it. */
  cross(c: Card): boolean {
    const room = c.room, to = other(c.owner);
    if (room < 0 || !this.loose(c)) { this.emit('resist', { uid: c.uid }); return false; }
    if (!this.hasSpace(room, to)) return false;
    this.lift(c);
    this.own(c, to); c.room = room;
    this.s.rooms[room].cards[to].push(c);
    this.emit('steal', { uid: c.uid, room });
    return true;
  }

  /** Two cards in the same room change sides. The first one is the card whose ability this is. */
  trade(a: Card, b: Card): boolean {
    if (a.room < 0 || a.room !== b.room || a.owner === b.owner) return false;
    const stuck = !this.loose(b) || this.guarded(b.owner) ? b : !this.loose(a) ? a : null;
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
    const hide = (c: Card): Card => ({ ...c, def: 'hidden', base: 0, mod: 0, cost: 0, costMod: 0, created: false, home: null, mark: 0, touched: false, progress: 0, done: false, stone: false, dream: '', omens: '', free: 0, returns: 0, repaints: 0, distorts: 0 });
    foe.hand = foe.hand.map(hide);
    foe.deck = foe.deck.map(hide).sort((a, b) => a.uid - b.uid); // in an order that says nothing about what’s on top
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
