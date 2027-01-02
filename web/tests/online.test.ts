import { describe, expect, it } from 'vitest';
import { decide } from '../src/engine/bot';
import { CARDS } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { type GameEvent, type Side, other } from '../src/engine/types';
import { pack, redact, unpack } from '../src/net/pack';
import { isDeck, newCode, readCode, readMessage, RULES, type ToPlayer, type ToServer, TURN } from '../src/net/protocol';
import { GRACE, Referee, type Room } from '../src/net/referee';

const deck = (i: number) => STARTER_DECKS[i % STARTER_DECKS.length].cards;
const wire = <T>(x: T): T => JSON.parse(JSON.stringify(x));

describe('what goes over the wire', () => {
  it('unpacks to exactly what was packed, and is small', () => {
    let most = 0;
    for (let k = 0; k < 24; k++) {
      const g = Game.create({ seed: 31 * k + 5, decks: [deck(k), deck(5 * k + 3)] }, true);
      for (;;) {
        const events = redact(g.takeEvents(), (k % 2) as Side), sent = JSON.stringify(pack(events));
        most = Math.max(most, sent.length);
        expect(wire(unpack(JSON.parse(sent)))).toEqual(wire(events));
        if (g.s.result) break;
        if (g.s.hour === 3) g.raise(0);
        const [a, b] = ([0, 1] as Side[]).map((s) => decide(g.viewFor(s), s, 'visitor', k).intents);
        g.resolve([a, b]);
      }
    }
    expect(most).toBeLessThan(120_000);
  }, 60_000);
  it('gives every event a table of its own', () => {
    const g = Game.create({ seed: 1, decks: [deck(0), deck(1)] }, true), [a, b] = unpack(wire(pack(g.takeEvents())));
    a.snap.players[0].hand[0].mod = 99;
    expect(b.snap.players[0].hand[0].mod).toBe(0);
  });
  it('reads codes however they’re typed', () => {
    for (let i = 0; i < 50; i++) { const c = newCode(); expect(readCode(` ${c.slice(0, 2).toLowerCase()}-${c.slice(2)} `)).toBe(c); }
    for (const bad of ['', 'BCD', 'BCDFGH', 'BCDFA', 'BCDF1']) expect(readCode(bad)).toBe('');
  });
  it('only takes decks anybody could have, and messages that make sense', () => {
    expect(STARTER_DECKS.every((d) => isDeck(d.cards))).toBe(true);
    const token = Object.values(CARDS).find((c) => c.token)!.id;
    for (const bad of [null, 'x', deck(0).slice(1), [...deck(0).slice(1), deck(0)[1]], [...deck(0).slice(1), token], [...deck(0).slice(1), 'toString'], [...deck(0).slice(1), 7]]) expect(isDeck(bad)).toBe(false);
    for (const bad of [new ArrayBuffer(4), '', '[]', 'null', '{"t":"win"}', '{"t":"turn","n":1}', '{"t":"turn","n":1,"intents":[{"type":"play","uid":1,"room":3}]}', '{"t":"turn","n":1,"intents":[null]}', JSON.stringify({ t: 'ready', deck: 'x'.repeat(9000) })]) expect(readMessage(bad)).toBe(null);
    expect(readMessage('{"t":"turn","n":1,"intents":[{"type":"play","uid":4,"room":2},{"type":"touch","uid":9}]}')).toBeTruthy();
  });
});

/** Two players and a referee who is put away and picked up again between any two messages, as the real one may be. */
class Salon {
  time = 1_000_000;
  room: Room = Referee.open('BCDFG', this.time);
  heard: [ToPlayer[], ToPlayer[]] = [[], []];
  closed = false;
  constructor(both = true) { if (both) { this.enter(0); this.enter(1); } }
  private use<T>(f: (r: Referee) => T): T {
    const r = new Referee(wire(this.room), (side, m) => { if (this.room.seats[side]?.here ?? true) this.heard[side].push(wire(m)); }, () => this.time, () => 77);
    (this as { room: Room }).room = r.room;
    const out = f(r);
    this.closed ||= r.closed;
    return out;
  }
  hello(side: Side, have = 0, more: object = {}) { return { t: 'hello' as const, rules: RULES, key: `secret-of-player-${side}`, name: `Player ${side}`, deck: deck(side), have, ...more }; }
  enter(side: Side, have = 0, more: object = {}) { return this.use((r) => { const s = r.seat(this.hello(side, have, more)); if (typeof s === 'number') r.arrive(s, have); return s; }); }
  say(side: Side, m: ToServer) { this.use((r) => r.hear(side, m)); }
  drop(side: Side) { this.use((r) => r.gone(side)); }
  /** Let time go by, waking the referee whenever it asked to be. */
  pass(ms: number) {
    const until = this.time + ms;
    for (;;) { const next = this.use((r) => r.next); if (next > until || this.closed) break; this.time = Math.max(this.time, next); this.use((r) => r.tick()); }
    this.time = until;
  }
  seen(...sides: Side[]) { for (const s of sides) this.say(s, { t: 'seen', n: this.room.turn }); }
  turn(side: Side, intents = decide(new Game(this.room.state!).viewFor(side), side, 'visitor', 3).intents) { this.say(side, { t: 'turn', n: this.room.turn, intents }); }
  last<T extends ToPlayer['t']>(side: Side, t: T) { return this.heard[side].findLast((m) => m.t === t) as Extract<ToPlayer, { t: T }> | undefined; }
  get left() { return this.last(0, 'clock')?.left; }
  get result() { return this.room.state?.result; }
}

describe('a match between two people', () => {
  it('starts once two people with the same code are ready', () => {
    const s = new Salon(false);
    expect(s.enter(0)).toBe(0);
    expect(s.last(0, 'room')).toMatchObject({ code: 'BCDFG', side: 0, foe: null });
    expect(s.room.playing).toBe(false);
    expect(s.enter(1)).toBe(1);
    expect(s.last(0, 'room')!.foe).toEqual({ name: 'Player 1', here: true, ready: true });
    for (const side of [0, 1] as Side[]) {
      const m = s.last(side, 'turn')!, [e] = unpack(m.events);
      expect(m).toMatchObject({ n: 1, opening: true });
      expect(e.snap.players[side].hand.every((c) => c.def !== 'hidden')).toBe(true);
      expect(e.snap.players[other(side)].hand.every((c) => c.def === 'hidden')).toBe(true);
      expect(e.snap.rng).toBe(0);
    }
  });
  it('turns people away who can’t play', () => {
    const s = new Salon();
    expect(s.enter(0, 0, { key: 'somebody-else-entirely' })).toBe('full');
    const t = new Salon(false);
    expect(t.enter(0, 0, { rules: 'older' })).toBe('version');
    expect(t.enter(0, 0, { deck: deck(0).slice(2) })).toBe('deck');
    expect(t.enter(0, 4)).toBe(0);
    expect(new Salon(false).enter(0, -1)).toBe('unknown');
  });
  it('plays through to the same result for both, without ever showing either the other’s cards', () => {
    const s = new Salon();
    for (let i = 0; i < 12 && !s.result; i++) { s.seen(0, 1); s.turn(1); s.turn(0); }
    expect(s.result).toBeTruthy();
    for (const side of [0, 1] as Side[]) {
      const turns = s.heard[side].filter((m) => m.t === 'turn'), all: GameEvent[] = turns.flatMap((m) => unpack(m.events));
      expect(turns.map((m) => m.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
      expect(all.at(-1)!.snap.result).toEqual(s.result);
      for (const { snap } of all) {
        const foe = snap.players[other(side)];
        expect([...foe.hand, ...foe.deck].every((c) => c.def === 'hidden')).toBe(true);
        for (const r of snap.rooms) expect([...r.cards[other(side)], ...r.sketches[other(side)]].every((c) => c.revealed || c.def === 'hidden')).toBe(true);
      }
    }
  });
  it('ignores turns that are late, sent twice, or against the rules', () => {
    const s = new Salon();
    s.say(0, { t: 'turn', n: 0, intents: [] }); expect(s.room.plans[0]).toBe(null);
    const theirs = s.room.state!.players[1].hand[0].uid;
    s.turn(0, [{ type: 'play', uid: theirs, room: 0 }, { type: 'move', uid: 9999, room: 1 }, { type: 'touch', uid: -1 }]);
    s.turn(0, []); expect(s.room.plans[0]).toHaveLength(3);
    s.turn(1, []);
    expect(s.room.turn).toBe(2);
    // Whatever a room brought when it opened is there, and nothing else.
    expect(s.room.state!.rooms.every((r) => r.cards.every((cs) => cs.every((c) => c.created)))).toBe(true);
  });
  it('gives a turn back for as long as the hour hasn’t been played out', () => {
    const s = new Salon(), undo = (n = s.room.turn) => s.say(0, { t: 'undo', n }), backs = () => s.heard[0].filter((m) => m.t === 'back').length;
    s.seen(0, 1); undo(); expect(backs()).toBe(0);
    s.turn(0); const silent = s.heard[1].length;
    undo(); undo(); expect(backs()).toBe(1);
    expect(s.room.plans[0]).toBe(null); expect(s.heard[1]).toHaveLength(silent);
    // The other player's turn doesn't end the hour now, but a new one does.
    s.turn(1); expect(s.room.turn).toBe(1);
    s.say(0, { t: 'raise' }); s.turn(0); expect(s.room.turn).toBe(2); expect(s.room.state!.stake).toBe(2);
    // Too late: the hour has gone, and so has the one after it from a message that took its time.
    undo(1); expect(backs()).toBe(1); s.turn(0); undo(1); expect(s.room.plans[0]).toBeTruthy();
  });
  it('still counts a turn that was taken back when no new one arrives in time', () => {
    const s = new Salon(); s.seen(0, 1); s.room.state!.players[0].candles = 6;
    const card = s.room.state!.players[0].hand.find((c) => new Game(s.room.state!).whyNotPlay(0, c, 0) === null)!;
    s.turn(0, [{ type: 'play', uid: card.uid, room: 0 }]); s.say(0, { t: 'undo', n: 1 });
    s.pass(TURN + GRACE); expect(s.room.turn).toBe(2); expect(s.room.spare).toEqual([null, null]);
    expect(s.room.state!.rooms[0].line[0].length + s.room.state!.players[0].banished.length).toBeGreaterThan(0);
  });
  it('passes on a raise at once, but not after your turn is in', () => {
    const s = new Salon();
    s.say(1, { t: 'raise' }); s.say(1, { t: 'raise' });
    expect(s.heard[0].filter((m) => m.t === 'aside')).toHaveLength(1);
    expect(unpack(s.last(0, 'aside')!.events)[0]).toMatchObject({ t: 'stake', side: 1 });
    s.turn(0); s.say(0, { t: 'raise' }); expect(s.room.state!.players[0].raised).toBe(false);
    s.turn(1); expect(s.room.state!.stake).toBe(2);
  });
  it('ends when somebody retreats, and can be played again', () => {
    const s = new Salon();
    s.turn(0); s.say(0, { t: 'retreat' });
    expect(s.result).toMatchObject({ winner: 1, reason: 'retreat' });
    expect(s.room.playing).toBe(false);
    s.say(1, { t: 'ready', deck: deck(4) }); expect(s.room.playing).toBe(false);
    expect(s.last(0, 'room')!.foe!.ready).toBe(true);
    s.say(0, { t: 'ready', deck: deck(5) }); expect(s.room.playing).toBe(true);
    expect(s.last(0, 'turn')).toMatchObject({ n: 3, opening: true });
    expect(s.room.state!.players[1].deck.concat(s.room.state!.players[1].hand).filter((c) => !c.created).map((c) => c.def).sort()).toEqual([...deck(4)].sort());
  });
  it('waits in the lobby while somebody changes their deck', () => {
    const s = new Salon(); s.say(1, { t: 'wait' }); expect(s.room.seats[1]!.ready).toBe(true); // Not in the middle of a match
    s.say(0, { t: 'retreat' });
    s.say(0, { t: 'ready', deck: deck(2) }); s.say(0, { t: 'wait' });
    expect(s.last(1, 'room')!.foe).toMatchObject({ here: true, ready: false });
    s.say(1, { t: 'ready', deck: deck(4) }); expect(s.room.playing).toBe(false);
    s.say(1, { t: 'ready', deck: deck(6) }); s.say(0, { t: 'ready', deck: deck(5) }); expect(s.room.playing).toBe(true);
    const all = (side: Side) => { const p = s.room.state!.players[side]; return [...p.deck, ...p.hand].filter((c) => !c.created).map((c) => c.def).sort(); };
    expect([all(0), all(1)]).toEqual([[...deck(5)].sort(), [...deck(6)].sort()]);
    expect(readMessage('{"t":"wait"}')).toEqual({ t: 'wait' });
  });
  it('closes when both have left, and frees a seat when one has', () => {
    const s = new Salon();
    s.say(0, { t: 'leave' }); expect(s.result).toMatchObject({ winner: 1, reason: 'retreat' });
    expect(s.last(1, 'room')!.foe).toBe(null); expect(s.closed).toBe(false);
    expect(s.enter(0, 0, { key: 'a-third-person-comes' })).toBe(0);
    s.say(1, { t: 'ready', deck: deck(1) }); expect(s.room.playing).toBe(true);
    s.say(0, { t: 'leave' }); s.say(1, { t: 'leave' }); expect(s.closed).toBe(true);
  });
  it('forgets a room nobody uses', () => {
    const s = new Salon(false); s.enter(0);
    s.pass(59 * 60_000); expect(s.closed).toBe(false);
    s.pass(2 * 60_000); expect(s.closed).toBe(true); expect(s.last(0, 'no')!.why).toBe('idle');
  });
});

describe('the clock', () => {
  it('starts when both have seen the last hour', () => {
    const s = new Salon();
    expect(s.left).toBe(null);
    s.seen(0); s.pass(9_000); expect(s.left).toBe(null);
    s.seen(1); expect(s.left).toBe(TURN);
  });
  it('doesn’t wait forever for somebody who’s still watching', () => {
    const s = new Salon();
    s.seen(0); s.pass(120_000 + 1); expect(s.left).toBe(TURN);
  });
  it('ends the hour after a minute with whatever has been sent', () => {
    const s = new Salon(); s.seen(0, 1);
    const card = s.room.state!.players[0].hand.find((c) => new Game(s.room.state!).whyNotPlay(0, c, 0) === null);
    s.turn(0, card ? [{ type: 'play', uid: card.uid, room: 0 }] : []);
    // Nothing tells the other player that a turn is in.
    expect(s.heard[1].filter((m) => m.t === 'clock')).toEqual(s.heard[0].filter((m) => m.t === 'clock'));
    s.pass(TURN); expect(s.room.turn).toBe(1);
    s.pass(GRACE); expect(s.room.turn).toBe(2);
    expect(s.result).toBe(null);
    if (card) expect(s.room.state!.rooms[0].line[0].length + s.room.state!.players[0].banished.length).toBeGreaterThan(0);
  });
  it('goes back to a full minute when somebody loses the connection, and they lose if they stay away', () => {
    const s = new Salon(); s.seen(0, 1);
    s.pass(50_000); s.drop(1);
    expect(s.last(0, 'clock')).toEqual({ t: 'clock', left: TURN, foe: 'away' });
    s.turn(0); expect(s.room.turn).toBe(1);
    s.pass(TURN - 1000); expect(s.result).toBe(null);
    s.pass(1000 + GRACE); expect(s.result).toMatchObject({ winner: 0, reason: 'forfeit', florins: 1 });
    expect(unpack(s.last(0, 'turn')!.events).at(-1)).toMatchObject({ t: 'end' });
    // They find out when they come back, whether or not the game was still open.
    s.heard[1] = []; s.enter(1, 1); expect(unpack(s.last(1, 'turn')!.events).at(-1)!.snap.result!.reason).toBe('forfeit');
    s.drop(1); s.heard[1] = []; s.enter(1, -1); expect(unpack(s.last(1, 'sync')!.events)[0].snap.result!.reason).toBe('forfeit');
  });
  it('lets them come back, and plays on at once if both turns were in', () => {
    const s = new Salon(); s.seen(0, 1);
    s.turn(1); s.drop(1); s.turn(0); s.pass(30_000);
    expect(s.room.turn).toBe(1);
    s.enter(1, 1); expect(s.room.turn).toBe(2); expect(s.result).toBe(null);
    expect(s.last(0, 'clock')!.foe).toBe('thinking');
  });
  it('is only set back once an hour for each player', () => {
    const s = new Salon(); s.seen(0, 1);
    s.pass(40_000); s.drop(1); s.pass(40_000); s.enter(1, 1); s.drop(1);
    expect(s.left).toBe(20_000);
    s.pass(10_000); s.enter(1, 1); s.drop(0); expect(s.last(1, 'clock')).toEqual({ t: 'clock', left: TURN, foe: 'away' });
  });
  it('starts for a player who’s gone before they’ve seen the hour', () => {
    const s = new Salon(); s.drop(1); expect(s.left).toBe(null);
    s.seen(0); expect(s.left).toBe(TURN);
    s.pass(TURN + GRACE); expect(s.result).toMatchObject({ winner: 0, reason: 'forfeit' });
  });
  it('goes against whoever left first when both are gone', () => {
    const s = new Salon(); s.seen(0, 1); s.drop(1); s.pass(5_000); s.drop(0); s.pass(90_000);
    expect(s.result).toMatchObject({ winner: 0, reason: 'forfeit' });
  });
  it('catches a player up who has started the game again', () => {
    const s = new Salon(); s.seen(0, 1); s.turn(0); s.turn(1); s.say(0, { t: 'raise' });
    s.drop(1); s.heard[1] = []; expect(s.enter(1, -1)).toBe(1);
    const m = s.last(1, 'sync')!, [e] = unpack(m.events);
    expect(m.n).toBe(2); expect(e).toMatchObject({ t: 'hour', n: 2 });
    expect(e.snap.players[0].raised).toBe(true); expect(e.snap.players[0].hand[0].def).toBe('hidden');
    expect(s.last(1, 'room')!.foe!.name).toBe('Player 0');
  });
});
