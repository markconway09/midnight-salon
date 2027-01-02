import { Game } from './game';
import { type Card, type EventType, type GameEvent, type Side, type State, ROOM_SPACES } from './types';

// Plain-text views of a match for the technical log and the tests. Nothing here changes a match.

export const tag = (c: Card) => `${c.def}#${c.uid}${c.dream ? `~${c.dream}` : ''}${c.extra ? `*${c.extra}` : ''}${c.omens ? `:${c.omens.split(' ')[0]}` : ''}`;
const signed = (n: number) => (n < 0 ? String(n) : `+${n}`);

/** "5 = printed 1, changes +3, lacemaker#12 +1" */
export function explain(g: Game, c: Card): string {
  const own = [`printed ${g.def(c).power}`], lasting = g.raw(c) - g.def(c).power;
  if (lasting) own.push(`changes ${signed(lasting)}`);
  return `${g.power(c)} = ${[...own, ...g.parts(c).map((p) => `${p.from === 'room' ? `room ${g.s.rooms[c.room].def}` : p.from === 'house' ? `house rule ${g.s.house}` : p.from === 'extra' ? c.extra : typeof p.from === 'string' ? p.from : p.from.uid === c.uid ? 'itself' : tag(p.from)} ${signed(p.n)}`)].join(', ')}`;
}

/** The whole table, one line per card. */
export function board(g: Game): string[] {
  const out: string[] = [];
  g.s.rooms.forEach((r, i) => {
    out.push(`room ${i + 1} ${r.def}${r.open ? '' : ' (dark)'}: ${g.total(i, 0)} to ${g.total(i, 1)}`);
    for (const side of [0, 1] as Side[]) {
      let sum = 0;
      for (const c of r.cards[side]) {
        if (c.revealed) sum += g.power(c);
        out.push(`  p${side} ${tag(c)} ${c.revealed ? explain(g, c) : 'face down'}${c.snuffed ? ', put out' : ''}${c.stone ? ', stone' : ''}${c.touched ? ', touched' : ''}${c.progress ? `, progress ${c.progress}` : ''}`);
      }
      for (const c of r.sketches[side]) out.push(`  p${side} ${tag(c)} sketch, not used yet`);
      if (g.total(i, side) !== sum) out.push(`  p${side} room bonus ${signed(g.total(i, side) - sum)}`);
    }
  });
  for (const side of [0, 1] as Side[]) {
    const p = g.s.players[side], list = (cs: Card[]) => cs.map((c) => `${tag(c)}(${g.costOf(c)}/${g.raw(c)})`).join(' ') || 'none';
    out.push(`p${side} candles ${p.candles}, deck ${p.deck.length}, hand ${list(p.hand)}`);
    if (p.vows.length) out.push(`p${side} next card gets ${p.vows.map((v) => `${v.what} from #${v.uid}`).join(', ')}`);
    if (p.banished.length) out.push(`p${side} banished ${p.banished.map(tag).join(' ')}`);
    if (p.cradle.length) out.push(`p${side} in care ${p.cradle.map((c) => `${tag(c)} of #${c.mark}`).join(' ')}`);
    if (p.discard.length || p.destroyed.length) out.push(`p${side} discarded ${p.discard.map(tag).join(' ') || 'none'}, destroyed ${p.destroyed.map(tag).join(' ') || 'none'}`);
  }
  return out;
}

/** Things that must never be true of a match. An empty list means the state is sound. `t` is what has just happened, if that's known. */
export function problems(s: State, t?: EventType): string[] {
  const out: string[] = [], seen = new Set<number>(), g = new Game(s);
  const meet = (c: Card) => { if (seen.has(c.uid)) out.push(`${tag(c)} is in two places`); seen.add(c.uid); };
  s.rooms.forEach((r, i) => r.cards.forEach((cs, side) => {
    if (cs.length > ROOM_SPACES) out.push(`room ${i + 1} has ${cs.length} cards on side ${side}`);
    for (const c of cs) {
      meet(c);
      if (g.isSketch(c)) out.push(`${tag(c)} is a Sketch but hangs on the wall`);
      if (c.room !== i) out.push(`${tag(c)} is in room ${i + 1} but thinks it's in ${c.room + 1}`);
      if (c.owner !== side) out.push(`${tag(c)} is on side ${side} but belongs to ${c.owner}`);
      const v = g.power(c);
      if (!Number.isFinite(v)) out.push(`${tag(c)} has Power ${v}`);
      else if (c.revealed && g.raw(c) + g.parts(c).reduce((n, p) => n + p.n, 0) !== v) out.push(`${tag(c)} has Power that doesn't add up`);
    }
  }));
  s.rooms.forEach((r, i) => r.sketches.forEach((cs, side) => {
    for (const c of cs) {
      meet(c);
      if (c.room !== i || c.owner !== side) out.push(`${tag(c)} is a Sketch in the wrong place`);
      // Another card can play a Sketch at any moment, so it's only when nothing is going on that none may be left.
      if (c.revealed && (!t || t === 'hour' || t === 'lock' || t === 'end')) out.push(`${tag(c)} was used but never banished`);
    }
  }));
  s.players.forEach((p, side) => {
    // A full hand stays full when the card that made it bigger leaves, but nothing can join it then.
    if (t && ['draw', 'give', 'return'].includes(t) && p.hand.length > g.holds(side as Side)) out.push(`side ${side} holds ${p.hand.length} cards`);
    for (const zone of [p.hand, p.deck, p.discard, p.destroyed, p.banished, p.cradle]) for (const c of zone) {
      meet(c);
      if (c.room !== -1) out.push(`${tag(c)} is off the table but thinks it's in room ${c.room + 1}`);
      if (c.owner !== side) out.push(`${tag(c)} is held by side ${side} but belongs to ${c.owner}`);
    }
  });
  return out;
}

/** Cards whose list of changes doesn't come to the Power they have. */
export function untold(s: State): string[] {
  const g = new Game(s), sum = (c: Card) => g.print(c) + (c.log ?? []).reduce((n, x) => n + x.n, 0);
  return [...s.rooms.flatMap((r) => r.cards.flat()), ...s.players.flatMap((p) => [p.hand, p.deck, p.discard, p.destroyed, p.banished, p.cradle].flat())]
    .filter((c) => !g.isSketch(c) && c.def !== 'hidden' && sum(c) !== g.raw(c)).map((c) => `${tag(c)} has ${g.raw(c)} Power of its own but its list of changes says ${sum(c)}`);
}

/** Turns a stream of events into log lines, adding every Power change each one caused. */
export class Tracer {
  private last = new Map<number, string>();
  private count = 0;
  constructor(private seat: Side) {}

  lines(e: GameEvent): string[] {
    const g = new Game(e.snap), c = e.uid === undefined ? undefined : g.find(e.uid), src = e.src === undefined ? undefined : g.find(e.src);
    const bits = [c && tag(c), c && `p${c.owner}`, e.side !== undefined && !c && `p${e.side}`, e.room !== undefined && `room ${e.room + 1}`, e.n !== undefined && `n ${e.n}`, e.def,
      src && `by ${tag(src)}`, !src && e.srcRoom !== undefined && `by room ${e.snap.rooms[e.srcRoom].def}`];
    const out = [`${String(++this.count).padStart(4)} ${[e.t, ...bits.filter(Boolean)].join(' ')}`];
    const now = new Map<number, string>();
    // What the player is shown has to agree with the real match.
    const seen = new Game(g.viewFor(this.seat));
    for (const x of g.table()) {
      const why = explain(g, x), was = this.last.get(x.uid);
      now.set(x.uid, why);
      if (was !== why) out.push(`       power ${tag(x)} ${was ? `${was.split(' ')[0]} -> ` : ''}${why}`);
      const shown = seen.power(seen.find(x.uid)!);
      if (shown !== g.power(x)) out.push(`  WARN ${tag(x)} is ${g.power(x)} but the player is told ${shown}`);
    }
    this.last = now;
    for (const p of [...problems(e.snap, e.t), ...untold(e.snap)]) out.push(`  WARN ${p}`);
    return out;
  }
}
