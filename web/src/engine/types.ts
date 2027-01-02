export type Side = 0 | 1;
export const other = (s: Side): Side => (s === 0 ? 1 : 0);

export const HOURS = 6;
export const DECK_SIZE = 12;
/** Cards a hand can hold, before anything on the table makes it bigger. */
export const HAND_LIMIT = 7;
export const ROOM_SPACES = 4;

/** One lasting change of a card's Power, and what was behind it. */
export interface Change {
  n: number;
  /** The id of a card, 'room.' and the id of a room, or the id of an enhancement for a `gift`. Empty if it was none of those. */
  by: string;
  /** The card did it to itself. */
  own?: true;
  /**
   * What kind of change it was, if it isn't simply Power gained or lost: an enhancement from a draft, the card's own augment, a Distort, other numbers
   * printed on it, or Power it holds on to although it's a different card now.
   */
  how?: 'gift' | 'extra' | 'distort' | 'print' | 'kept';
}

export interface Card {
  uid: number;
  def: string;
  owner: Side;
  /** Printed Power. A masked card keeps the one it had. */
  base: number;
  /** Lasting Power changes. They stay when it turns into another card. */
  mod: number;
  /** Where its Power comes from, one entry for each lasting change, oldest first. With what's printed on it they add up to its lasting Power. */
  log?: Change[];
  cost: number;
  costMod: number;
  /** How much of `mod` it was given in a draft, before the match. */
  gift?: number;
  /** The Cost and Power painted over the printed ones in a draft. They count as printed until it turns into another card. */
  printed?: [cost: number, power: number];
  /** The augment it was given in a draft. It stays with the card whatever becomes of it, and copies have it too. */
  extra?: string;
  /** On Tour has used its move, and Insured has paid out. */
  lent?: boolean;
  claimed?: boolean;
  /** Room index while on the table, otherwise -1. */
  room: number;
  revealed: boolean;
  /** True when the card did not start in its owner's deck. */
  created: boolean;
  /** What made it: the id of a card, 'room.' and the id of a room, or 'house' for the house rule. Empty for a card out of somebody's deck. */
  maker: string;
  /** The cards behind it, whose look it wears: the one that started it all first, and its own maker last. Only ever its owner's cards. */
  wears: string;
  /** Whose deck it started in, or null if it was made during the match. */
  home: Side | null;
  moves: number;
  /** Its place among all the moves of this match: the last card to have moved has the highest number, and one that hasn't moved has 0. */
  movedAt: number;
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
  /** Steps of that which another card gave it. One that counts what's there right now would lose them otherwise. */
  pushed: number;
  done: boolean;
  /** Turned to stone or silenced: it has lost its abilities. */
  stone: boolean;
  /** The card whose abilities it has instead of its own, or ''. */
  dream: string;
  /** The same one, if this has become one with it. Then it isn't dreaming. */
  fused?: string;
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
  /** It Distorted itself in your hand, and turns back when its reason to is gone. */
  turned?: boolean;
  /** Duels it has been in, won or not. */
  fights: number;
  /** Played, but kept face down until the end of the last hour. */
  veiled: boolean;
  /** A Trap that lies face up and hasn't gone off yet: when it came to the table, or became one. */
  armed?: number;
  /** How many cards its side had lost when this one was, itself included. The newest on the lost pile has the most. */
  lostAt: number;
  /** It has been Exhumed this match, however often. */
  risen: boolean;
  /** The thing it does just once per match has happened. */
  once: boolean;
  /** The Power it’s frozen at, for as long as a card like Yuki-onna or its room keeps it that way. */
  ice?: number;
  /** The wish it was asked for as it was played, and grants with its Unveil. */
  wish?: string;
}

export interface Player {
  deck: Card[];
  hand: Card[];
  discard: Card[];
  destroyed: Card[];
  /** Sketches that have been used. Nothing leaves this pile unless a card says so. */
  banished: Card[];
  /** Cards that one on the table has taken into her care until the last hour. Each one's `mark` is the uid of the card that has it. */
  cradle: Card[];
  candles: number;
  /** Candles this hour began with. */
  purse: number;
  /** Permanent extra candles. */
  bonus: number;
  /** One-off change applied at the start of the next hour. */
  next: number;
  /** Extra candles held back for the final hour. */
  finale: number;
  /** Turn in which every card costs 1 more. Like every other field that says when something counts, it goes by `turn`, not by the number of the hour. */
  taxHour: number;
  raised: boolean;
  stats: { destroyed: number; discarded: number; moved: number; returned: number; unveils: number; touches: number; commissions: number; sketches: number; repaints: number; distorts: number; /** Duels its cards have won. */ duels: number; /** Power its cards have made enemy cards lose. */ drained: number; /** Hours in which it spent every candle. */ full: number };
  /** Def ids of Unveil abilities triggered, oldest first. */
  history: string[];
  /** Def id of the last On Display card this side played. */
  lastDisplay: string;
  /** More cards the hand can hold, for the rest of the match. */
  wide: number;
  /** Wild Hunt Power that is waiting for space in the hand. */
  hunt: number;
  playedThisHour: number;
  /** The last hour in which this side spent every candle. */
  fullHour: number;
  /** Hour during which every card costs 4. */
  flatHour: number;
  /** The last card this side played that wasn’t a Sketch, and the one before that. */
  last: number;
  before: number;
  /** Hour during which nothing destroys this side’s cards, and the card behind that. */
  safeHour: number;
  safeBy: number;
  /**
   * What has been promised to the next card this side plays, oldest first, and which card promised it: 'stone', 'burn', a tarot card,
   * or Power to gain. It's kept here because the promise holds even if that card is gone by then.
   */
  vows: { uid: number; what: string }[];
  /** The last tarot card this side read, for an ability that repeats it. */
  read: string;
  /** Def ids of the Senses this side has played, in that order. They count from then on, wherever the cards end up. */
  senses: string[];
  /** One of this side's cards may move by hand in this hour, to this room or `away` from it, and which card said so. */
  calls: { room: number; hour: number; by: number; away?: boolean }[];
  /** Def ids of the twelve cards its deck started with. The other side never gets to see this list. */
  list: string[];
  /** The last wish a card granted this side, for an ability that repeats it. */
  wished: string;
  /** It wins twice the florins, and loses none. */
  fortune: boolean;
}

export interface Room {
  def: string;
  open: boolean;
  /** The hour in which it opens, for a dark room that has traded places. The others open from left to right. */
  opens?: number;
  cards: [Card[], Card[]];
  /** Sketches played here that haven't been used yet. They take no space. */
  sketches: [Card[], Card[]];
  /** Cards each side has played here this hour. */
  played: [number, number];
  /** Uids of the cards each side has played here all match, in the order they were turned over. */
  line: [number[], number[]];
  /** Hour during which each side cannot play here. */
  lock: [number, number];
  /** The next card this side plays here in the last hour is destroyed, and the card behind that. */
  snares: { side: Side; by: number }[];
  /** Free slots for per-side bookkeeping. */
  mark: [number, number];
}

export type Intent =
  /** `wish` is what a card that grants wishes was asked for. */
  | { type: 'play'; uid: number; room: number; wish?: string }
  | { type: 'move'; uid: number; room: number }
  | { type: 'touch'; uid: number };

export interface Result {
  winner: Side | null;
  florins: number;
  /** A forfeit is what it's called when somebody lost the connection and didn't come back. */
  reason: 'rooms' | 'power' | 'draw' | 'retreat' | 'forfeit';
}

/** Whether a match went on until dawn. */
export const isPlayedOut = (r: Result | null | undefined): boolean => !!r && r.reason !== 'retreat' && r.reason !== 'forfeit';

export interface State {
  /** This is the testing room: cards can be played without the candles for them. */
  bench?: true;
  rng: number;
  nextUid: number;
  hour: number;
  players: [Player, Player];
  rooms: Room[];
  /** How many cards had been moved when this hour began, on both sides together, and how many of those in the hour before it. */
  wake?: { all: number; before: number };
  /** Side that reveals first this hour: whoever is winning when it's time to plan, or either of them if nobody is. */
  first: Side;
  stake: number;
  /** Raises waiting to take effect. They do as soon as both players are done planning. */
  pending: number;
  /** The stake has had the doubling of the last hour. */
  doubled?: boolean;
  /** Who raised this hour without an answer yet. They can't retreat until the hour is over, or until the other side raises too. */
  caller?: Side;
  queue: { side: Side; uid: number; kind: 'play' | 'move' | 'touch'; paid?: number }[];
  /** Cards that lie face down, in the order they were played: Traps, and those that something else keeps that way until the end of the last hour. `hour` is when they were laid, and `at` their place among the cards played in that room. */
  held: { uid: number; paid: number; hour: number; at: number }[];
  /** Hour during which every card played stays face down, and the card behind that. */
  veil: { hour: number; by: number };
  /** The house rule both players play by, or ''. */
  house: string;
  /** The last hour has started, and brought its extra candles. A room that ends the match early may still make way for another one. */
  late?: boolean;
  /** Hours so far that had the same number as the one before them, because the sun stood still. */
  stood?: number;
  /** The next hour will be one of those, or this one is. */
  still?: 'next' | 'now';
  /** The card that made this night an hour longer, if one has. It stays longer, whatever becomes of that card. */
  seventh?: number;
  result: Result | null;
}

export type EventType =
  | 'hour' | 'open' | 'draw' | 'lock' | 'reveal' | 'unveil' | 'blocked' | 'tick' | 'buff' | 'destroy'
  | 'discard' | 'move' | 'return' | 'summon' | 'give' | 'transform' | 'steal' | 'resist' | 'room'
  | 'candles' | 'stake' | 'snuff' | 'end' | 'touch' | 'ready' | 'progress' | 'commission'
  | 'start' | 'sketch' | 'banish' | 'stone' | 'cost' | 'assist' | 'promise' | 'repaint' | 'dream' | 'omen' | 'fate'
  | 'stow' | 'distort' | 'duel' | 'full' | 'veil' | 'first' | 'bury' | 'exhume' | 'sense' | 'call' | 'snare' | 'due' | 'widen' | 'reprint' | 'extra' | 'safe' | 'mend'
  | 'still' | 'seventh' | 'trade' | 'merge' | 'wish' | 'frost' | 'trap' | 'cradle';

/** What a room, or an enemy card in it, would stop a card from doing. */
export interface Clash {
  what: 'unveil' | 'display' | 'sketch' | 'pinned' | 'stone' | 'change' | 'back' | 'cross' | 'doom' | 'veil' | 'spared' | 'duel';
  text: string;
  /** The enemy card behind it, if it isn't the room itself. */
  by?: number;
}

/** Something a Commission can count. */
export interface Notice {
  kind: 'play' | 'destroy' | 'discard' | 'move' | 'grow' | 'unveil' | 'hour' | 'duel';
  card?: Card;
  /** Room it happened in, for plays and duels. */
  room?: number;
  /** Candles spent, for plays. */
  n: number;
}

export interface GameEvent {
  t: EventType;
  /** Which step of the match this belongs to. Everything one card or room sets off has the same number. */
  beat: number;
  uid?: number;
  /** Card whose ability caused this, or the room if no card did. */
  src?: number;
  srcRoom?: number;
  room?: number;
  side?: Side;
  n?: number;
  /** For 'blocked': which kind of ability was stopped. */
  what?: Clash['what'] | 'tie';
  /** For 'sketch': the other Sketch it repeats. For 'fate': the tarot card that comes true. For 'stow': the card that goes into the deck. For 'wish': the wish that's granted. */
  def?: string;
  /** For 'give' and 'summon': the card this one is a copy of, if both players know where that is. For 'merge': the card that has become one with it, if it was on the table. */
  of?: number;
  /** For 'duel': the card on the other side, if there was one, and the Power each of them fought with. `n` is above 0 when the card itself won. */
  foe?: number;
  odds?: [number, number];
  /** For 'call': the card can move away from the room, not to it. */
  away?: boolean;
  /** For 'candles': when the change counts. A stolen one counts now, and comes from the other side. */
  when?: 'now' | 'next' | 'always' | 'last' | 'stolen';
  snap: State;
}

export type Archetype =
  | 'Embers' | 'Vanitas' | 'Wayfarers' | 'Fixtures' | 'Crowd' | 'Encore' | 'Patrons' | 'Forgers'
  | 'Blight' | 'Grand Works' | 'Solitude' | 'Nocturne' | 'Echo' | 'Gamblers' | 'Wardens' | 'Meddlers' | 'Commissions'
  | 'Still Lifes' | 'Wild Hunt' | 'Candlelight' | 'Sketchbook' | 'Pentimento' | 'Caprichos' | 'Duels' | 'Procession' | 'Golden Ratio'
  | 'Revenants' | 'Sanguine';

/** The newest card on the lost pile, or nothing. */
export const lastLost = (s: State, side: Side): Card | undefined => {
  const { discard, destroyed } = s.players[side], a = discard.at(-1), b = destroyed.at(-1);
  return a && b ? (a.lostAt > b.lostAt ? a : b) : a ?? b;
};
