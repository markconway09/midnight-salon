import { cloneState, Game } from '../engine/game';
import type { Card, GameEvent, Side, State } from '../engine/types';

// Every event of a match carries the whole table as it was at that moment. Over a wire only the first one goes in full, and each of the others as what changed.

/** Strip anything the given side shouldn't know from a batch of events. */
export const redact = (events: GameEvent[], side: Side): GameEvent[] =>
  events.map((e) => ({ ...e, snap: new Game(e.snap).viewFor(side) }));

/** What's different: a new value in a list of one, an empty list if it's gone, or the parts that changed. */
type Change = [unknown?] | { [part: string]: Change };
type Parts = Record<string, unknown>;
export interface Packed { first: Parts; events: (Omit<GameEvent, 'snap'> & { now?: Change })[] }

const ZONES = ['deck', 'hand', 'discard', 'destroyed', 'banished', 'cradle'] as const;

/** Cards on their own, and only their numbers where they lie. A card that moves is then one number that moves. */
function apart(s: State): Parts {
  const all: Record<number, Card> = {}, ids = (cs: Card[]) => cs.map((c) => { all[c.uid] = c; return c.uid; });
  return {
    ...s, players: s.players.map((p) => ({ ...p, ...Object.fromEntries(ZONES.map((z) => [z, ids(p[z])])) })),
    rooms: s.rooms.map((r) => ({ ...r, cards: r.cards.map(ids), sketches: r.sketches.map(ids) })), all,
  };
}
function together({ all, ...rest }: Parts): State {
  const s = rest as unknown as State, find = (ids: unknown) => (ids as number[]).map((uid) => (all as Record<number, Card>)[uid]);
  return cloneState({
    ...s, players: s.players.map((p) => ({ ...p, ...Object.fromEntries(ZONES.map((z) => [z, find(p[z])])) })) as State['players'],
    rooms: s.rooms.map((r) => ({ ...r, cards: r.cards.map(find), sketches: r.sketches.map(find) })) as unknown as State['rooms'],
  });
}

const inside = (x: unknown): x is Parts => typeof x === 'object' && x !== null;
function changed(a: unknown, b: unknown): Change | null {
  if (Object.is(a, b)) return null;
  if (!inside(a) || !inside(b) || Array.isArray(a) !== Array.isArray(b) || (Array.isArray(a) && a.length !== (b as unknown as unknown[]).length)) return b === undefined ? [] : [b];
  const out: Record<string, Change> = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const c = changed(a[k], b[k]); if (c) out[k] = c; }
  return Object.keys(out).length ? out : null;
}
function change(a: unknown, by: Change): unknown {
  if (Array.isArray(by)) return by[0];
  const out = (Array.isArray(a) ? a.slice() : { ...(a as Parts) }) as Parts;
  for (const [k, c] of Object.entries(by)) if (Array.isArray(c) && !c.length) delete out[k]; else out[k] = change(out[k], c);
  return out;
}

export function pack(events: GameEvent[]): Packed {
  const first = apart(events[0].snap);
  let was = first;
  return { first, events: events.map(({ snap, ...e }) => { const is = apart(snap), now = changed(was, is); was = is; return now ? { ...e, now } : e; }) };
}
export function unpack({ first, events }: Packed): GameEvent[] {
  let is: unknown = first;
  return events.map(({ now, ...e }) => { if (now) is = change(is, now); return { ...e, snap: together(is as Parts) }; });
}
