import { CARDS, WISHES } from '../engine/cards';
import { ROOMS } from '../engine/rooms';
import { DECK_SIZE, type Intent, type Side } from '../engine/types';
import type { Packed } from './pack';

// What the game and the match server say to each other. Both are built from this file, and nothing in it may touch the screen.

/** How long an hour lasts against another person. */
export const TURN = 60_000;
/** How often the game says it's still there. The server answers without waking up. */
export const BEAT = 5_000;

/** Go up by one when the messages or the rules about stakes change in a way an older game or server can't live with. One it doesn't know is ignored. */
const PROTOCOL = 3;
/** Two games can only play each other by the same rules. This changes with any card, room or number, so the server has to be put online again too. */
export const RULES = (() => {
  let n = 2166136261;
  for (const c of JSON.stringify([PROTOCOL, TURN, Object.values(CARDS).map((d) => [d.id, d.cost, d.power, d.text]), Object.values(ROOMS).map((d) => [d.id, d.text])])) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return (n >>> 0).toString(36);
})();

/** Codes have no vowels, so they never spell anything, and no letters that look like numbers. */
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ', LENGTH = 5;
export const newCode = (rnd = Math.random): string => Array.from({ length: LENGTH }, () => LETTERS[Math.floor(rnd() * LETTERS.length)]).join('');
/** A code the way somebody typed it, or '' if it can't be one. */
export function readCode(typed: string): string {
  const code = typed.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return code.length === LENGTH && [...code].every((c) => LETTERS.includes(c)) ? code : '';
}

/** Twelve different cards that anybody can have. */
export const isDeck = (x: unknown): x is string[] =>
  Array.isArray(x) && x.length === DECK_SIZE && new Set(x).size === DECK_SIZE && x.every((id) => typeof id === 'string' && Object.hasOwn(CARDS, id) && !CARDS[id].token);

export type Refusal = 'unknown' | 'full' | 'version' | 'deck' | 'idle';
/** The other player, while no match is going on. */
export interface Guest { name: string; here: boolean; ready: boolean }

export type ToServer =
  /** Always the first message. `key` is secret and marks your seat, so you can come back to it. `have` is the last turn you've seen, or -1 if you've lost track. */
  | { t: 'hello'; rules: string; key: string; name: string; deck: string[]; have: number }
  /** Ready for a match, or for another one. Also changes the deck you're waiting with. */
  | { t: 'ready'; deck: string[] }
  /** Not ready after all, or busy with a deck. It means nothing once a match has begun. */
  | { t: 'wait' }
  | { t: 'turn'; n: number; intents: Intent[] }
  /** Take back the turn you sent for this hour. If the hour has already been played out, nothing happens. */
  | { t: 'undo'; n: number }
  /** The screen has finished showing the last hour. */
  | { t: 'seen'; n: number }
  | { t: 'raise' } | { t: 'retreat' } | { t: 'leave' };

/** Whether their turn is in is nobody's business but theirs. */
export type FoeIs = 'thinking' | 'away';
export type ToPlayer =
  | { t: 'no'; why: Refusal }
  | { t: 'room'; code: string; side: Side; foe: Guest | null }
  /** Everything that happened since the last decision. `opening` starts a new match. */
  | { t: 'turn'; n: number; opening: boolean; events: Packed }
  /** How things stand, for a player who comes back. */
  | { t: 'sync'; n: number; events: Packed }
  | { t: 'aside'; events: Packed }
  /** Your turn for this hour is yours again, as if you had never sent it. */
  | { t: 'back'; n: number }
  /** `left` is how many milliseconds are left, or null until both players have seen the last hour. */
  | { t: 'clock'; left: number | null; foe: FoeIs };

const whole = (x: unknown, max = 1e6): x is number => Number.isInteger(x) && (x as number) >= -1 && (x as number) <= max;
const isIntent = (x: unknown): x is Intent => {
  const i = x as Intent;
  return !!i && typeof i === 'object' && whole(i.uid) && (i.type === 'touch' || ((i.type === 'play' || i.type === 'move') && whole(i.room, 2))) && ((i as { wish?: unknown }).wish === undefined || (i.type === 'play' && typeof i.wish === 'string' && Object.hasOwn(WISHES, i.wish)));
};
/** Anything could arrive at the server. Whatever isn't one of the messages above is null. */
export function readMessage(raw: unknown): ToServer | null {
  if (typeof raw !== 'string' || raw.length > 6000) return null;
  let m: ToServer;
  try { m = JSON.parse(raw); } catch { return null; }
  if (!m || typeof m !== 'object') return null;
  switch (m.t) {
    case 'hello': return typeof m.rules === 'string' && typeof m.key === 'string' && m.key.length >= 16 && m.key.length <= 64 && typeof m.name === 'string' && whole(m.have) ? m : null;
    case 'turn': return whole(m.n) && Array.isArray(m.intents) && m.intents.length <= 60 && m.intents.every(isIntent) ? m : null;
    case 'seen': case 'undo': return whole(m.n) ? m : null;
    case 'ready': case 'wait': case 'raise': case 'retreat': case 'leave': return m;
    default: return null;
  }
}
