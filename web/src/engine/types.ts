export type Side = 0 | 1;
export const other = (s: Side): Side => (s === 0 ? 1 : 0);

export const HOURS = 6;
export const DECK_SIZE = 12;
export const HAND_LIMIT = 7;
export const ROOM_SPACES = 4;

export interface Card {
  uid: number;
  def: string;
  owner: Side;
  /** Printed Power. A masked card keeps the one it had. */
  base: number;
  /** Lasting Power changes. They stay when it turns into another card. */
  mod: number;
  cost: number;
  costMod: number;
  /** Room index while on the table, otherwise -1. */
  room: number;
  revealed: boolean;
  /** True when the card did not start in its owner's deck. */
  created: boolean;
  /** Whose deck it started in, or null if it was made during the match. */
  home: Side | null;
  moves: number;
  /** Last hour the player moved it by hand. */
  movedHour: number;
  /** On Display ability has been put out. */
  snuffed: boolean;
  /** Free slot for per-card bookkeeping. */
  mark: number;
  /** Touch ability has been used. */
  touched: boolean;
  /** Commission steps so far, and whether it has paid out. */
  progress: number;
  done: boolean;
  /** Turned to stone or silenced: it has lost its abilities. */
  stone: boolean;
  /** The card whose abilities it has instead of its own, or ''. */
  dream: string;
  /** Tarot cards it has turned up this match, latest first, with spaces between. */
  omens: string;
  /** Hour during which it costs nothing. */
  free: number;
  /** Times it has gone back to its owner's hand. */
  returns: number;
  /** Times it has been painted over. */
  repaints: number;
  /** Times its Cost and Power have traded places. */
  distorts: number;
}

export interface Player {
  deck: Card[];
  hand: Card[];
  discard: Card[];
  destroyed: Card[];
  /** Sketches that have been used. Nothing leaves this pile unless a card says so. */
  banished: Card[];
  candles: number;
  /** Candles this hour began with. */
  purse: number;
  /** Permanent extra candles. */
  bonus: number;
  /** One-off change applied at the start of the next hour. */
  next: number;
  /** Extra candles held back for the final hour. */
  finale: number;
  /** Added to every card's Cost during the hour stored in taxHour. */
  taxHour: number;
  raised: boolean;
  stats: { destroyed: number; discarded: number; moved: number; returned: number; unveils: number; touches: number; commissions: number; sketches: number; repaints: number; distorts: number };
  /** Def ids of Unveil abilities triggered, oldest first. */
  history: string[];
  /** Def id of the last On Display card this side played. */
  lastDisplay: string;
  /** Wild Hunt Power that is waiting for space in the hand. */
  hunt: number;
  playedThisHour: number;
  /** Hour during which every card costs 4. */
  flatHour: number;
  /** The last card this side played that wasn’t a Sketch. */
  last: number;
  /**
   * What has been promised to the next card this side plays, oldest first, and which card promised it: 'stone', a tarot card,
   * or Power to gain. It's kept here because the promise holds even if that card is gone by then.
   */
  vows: { uid: number; what: string }[];
  /** The last tarot card this side read, for an ability that repeats it. */
  read: string;
}

export interface Room {
  def: string;
  open: boolean;
  cards: [Card[], Card[]];
  /** Sketches played here that haven't been used yet. They take no space. */
  sketches: [Card[], Card[]];
  /** Cards each side has played here this hour. */
  played: [number, number];
  /** Uids of the cards each side has played here all match, in the order they were turned over. */
  line: [number[], number[]];
  /** Hour during which each side cannot play here. */
  lock: [number, number];
  /** Free slots for per-side bookkeeping. */
  mark: [number, number];
}

export type Intent =
  | { type: 'play'; uid: number; room: number }
  | { type: 'move'; uid: number; room: number }
  | { type: 'touch'; uid: number };

export interface Result {
  winner: Side | null;
  florins: number;
  reason: 'rooms' | 'power' | 'draw' | 'retreat';
}

export interface State {
  rng: number;
  nextUid: number;
  hour: number;
  players: [Player, Player];
  rooms: Room[];
  /** Side that reveals first this hour. */
  first: Side;
  stake: number;
  /** Raises waiting to take effect. */
  pending: number;
  queue: { side: Side; uid: number; kind: 'play' | 'move' | 'touch'; paid?: number }[];
  result: Result | null;
}

export type EventType =
  | 'hour' | 'open' | 'draw' | 'lock' | 'reveal' | 'unveil' | 'blocked' | 'tick' | 'buff' | 'destroy'
  | 'discard' | 'move' | 'return' | 'summon' | 'give' | 'transform' | 'steal' | 'resist' | 'room'
  | 'candles' | 'stake' | 'snuff' | 'end' | 'touch' | 'ready' | 'progress' | 'commission'
  | 'start' | 'sketch' | 'banish' | 'stone' | 'cost' | 'assist' | 'promise' | 'repaint' | 'dream' | 'omen' | 'fate'
  | 'stow' | 'distort';

/** What a room, or an enemy card in it, would stop a card from doing. */
export interface Clash {
  what: 'unveil' | 'display' | 'hour' | 'touch' | 'sketch' | 'pinned' | 'stone' | 'change' | 'cross' | 'doom';
  text: string;
  /** The enemy card behind it, if it isn't the room itself. */
  by?: number;
}

/** Something a Commission can count. */
export interface Notice {
  kind: 'play' | 'destroy' | 'discard' | 'move' | 'grow' | 'unveil' | 'hour';
  card?: Card;
  /** Room it happened in, for plays. */
  room?: number;
  /** Candles spent, for plays. */
  n: number;
}

export interface GameEvent {
  t: EventType;
  uid?: number;
  /** Card whose ability caused this, or the room if no card did. */
  src?: number;
  srcRoom?: number;
  room?: number;
  side?: Side;
  n?: number;
  /** For 'blocked': which kind of ability was stopped. */
  what?: Clash['what'];
  /** For 'sketch': the other Sketch it repeats. For 'fate': the tarot card that comes true. For 'stow': the card that goes into the deck. */
  def?: string;
  /** For 'candles': when the change counts. */
  when?: 'now' | 'next' | 'always' | 'last';
  snap: State;
}

export type Archetype =
  | 'Embers' | 'Vanitas' | 'Wayfarers' | 'Fixtures' | 'Crowd' | 'Encore' | 'Patrons' | 'Forgers'
  | 'Blight' | 'Grand Works' | 'Solitude' | 'Nocturne' | 'Echo' | 'Gamblers' | 'Wardens' | 'Meddlers' | 'Commissions'
  | 'Still Lifes' | 'Wild Hunt' | 'Candlelight' | 'Sketchbook' | 'Pentimento' | 'Caprichos';
