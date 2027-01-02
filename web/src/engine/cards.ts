import { tr, trn } from '../lang';
import { AUGMENTS } from './augments';
import type { Game } from './game';
import { type Archetype, type Card, type Notice, type Player, type Side, ROOM_SPACES, other } from './types';

/** What a card does for as long as it's on the table. */
export interface Display {
  power?(g: Game, self: Card, target: Card): number;
  mult?(g: Game, self: Card): number;
  room?(g: Game, self: Card, room: number): number;
  /** Multiplies everything your side has in a room. */
  times?(g: Game, self: Card, room: number): number;
  /** Changes the Cost of a card in your hand, though never to less than 1. */
  cost?(g: Game, self: Card, target: Card): number;
  /** Extra Power whenever another of your cards on the table gains some. */
  grow?: number;
  /** Has the On Display abilities of every enemy card instead of one of its own, or of your other cards here that cost 3 or less. */
  apes?: true | 'near';
  /** Power each of your cards gains from a duel it’s about to start, so others can say beforehand how it will go. */
  duel?: number;
  /** Your side wins the room it's in, whatever the Power there. */
  claims?(g: Game, self: Card): boolean;
  /** Cards you play in its room stay face down until the end of the last hour. */
  veils?: boolean;
  /** More cards your hand can hold. */
  hand?: number;
  /** You win ties, in rooms and in duels. */
  ties?: boolean;
  /** Your other cards Drink this much more. */
  drink?: number;
  /** Your Power in all three rooms is added up and shared out evenly. */
  evens?: boolean;
  /** Whatever Power a card has lost, it loses once more. */
  plague?: boolean;
  /** Enemy cards in its room keep the Power they have, and can't move. */
  freezes?: boolean;
  /** When another card on its side of the room loses Power for good, the enemy card opposite that one loses as much. */
  passes?: boolean;
}

/** What a Trap listens for: an enemy card that's played in its room, a card of its own side destroyed there, a card the other side discards or buries, or the start of an hour, once both sides have their candles. One that only watches looks at the table before every step. */
export type TrapKind = 'play' | 'ruin' | 'loss' | 'hour' | 'watch';
export interface Trap {
  on: TrapKind;
  /** Whether this is what it was waiting for. `x` is the card it's about, and `unveiled` the card whose Unveil has just happened. */
  when(g: Game, c: Card, x?: Card, unveiled?: string): boolean;
  then(g: Game, c: Card, x?: Card, unveiled?: string): void;
  /** Something to remember from the moment it's laid, in its own mark. */
  laid?(g: Game, c: Card): void;
}

export interface CardDef {
  id: string;
  name: string;
  cost: number;
  power: number;
  text: string;
  tags: Archetype[];
  /** It has the Animal tag. The list is at the end of this file. */
  animal?: boolean;
  /** It has the Dragon tag. That list is there too. */
  dragon?: boolean;
  token?: boolean;
  /** Runs once when the card is turned face up. */
  unveil?(g: Game, c: Card): void;
  /** Makes the card a Trap: it's played face down, and turns over once, when this happens. */
  trap?: Trap;
  /** Works for as long as the card is on the table. */
  display?: Display;
  /** Makes the card a Sketch: this happens when it's played, then it is banished. */
  sketch?(g: Game, c: Card): void;
  /** Runs at the start of every hour while on the table. */
  start?(g: Game, c: Card): void;
  /** Used once per match by tapping the card on the table, on any hour after it was played. */
  touch?(g: Game, c: Card): void;
  /** A goal that counts up while the card is on the table, then pays out once. */
  commission?: { goal: number; count(g: Game, self: Card, what: Notice): number; reward(g: Game, c: Card): void };
  /** Runs at the end of every hour while on the table. */
  hour?(g: Game, c: Card): void;
  /** You drew this card from your deck, or it’s in your opening hand. */
  onDrawn?(g: Game, c: Card): void;
  handHour?(g: Game, c: Card): void;
  /** While it's in hand, it's Distorted for as long as this is true. */
  handWhen?(g: Game, c: Card): boolean;
  /** Runs at the start of every hour while in hand, once you've drawn. */
  handStart?(g: Game, c: Card): void;
  onMoved?(g: Game, c: Card): void;
  onDestroyed?(g: Game, c: Card, room: number): void;
  onDiscarded?(g: Game, c: Card): void;
  onReturned?(g: Game, c: Card): void;
  /** Another of your cards was destroyed, in this room. It may be back on the table by now. */
  onAllyDestroyed?(g: Game, self: Card, lost: Card, room: number): void;
  onAllyDiscarded?(g: Game, self: Card, lost: Card): void;
  /** Another of your cards was played, in any room. Sketches count, and are already banished by now. */
  onAllyPlayed?(g: Game, self: Card, played: Card, room: number): void;
  onAllyMoved?(g: Game, self: Card, moved: Card): void;
  /** You drew a card from your deck. */
  onAllyDrawn?(g: Game, self: Card, drawn: Card): void;
  /** A card joined your hand from anywhere but your deck. */
  onAllyGiven?(g: Game, self: Card, given: Card): void;
  onEnemyPlayed?(g: Game, self: Card, played: Card): void;
  /** An enemy card has moved to this card's room from another one. */
  onEnemyMoved?(g: Game, self: Card, moved: Card): void;
  /** An enemy card has moved, to any room. It may have moved on since. */
  onRivalMoved?(g: Game, self: Card, moved: Card): void;
  /** One of your cards, this one included, has taken Power from an enemy card by Drinking. */
  onAllyDrank?(g: Game, self: Card, drinker: Card): void;
  /** Another card has been destroyed, on either side. */
  onAnyDestroyed?(g: Game, self: Card, lost: Card): void;
  /** Runs once after the last hour, just before the rooms are counted, while it's on the table. */
  finale?(g: Game, c: Card): void;
  /** The other side played a card in any room, this one included. Its Unveil has happened, and it may have left the table since. */
  onRivalPlayed?(g: Game, self: Card, played: Card): void;
  /** This card has gained this much Power for good, on the table. */
  onGrow?(g: Game, self: Card, n: number): void;
  /** The card that gets the Power this one would gain, if there is one. */
  heir?(g: Game, self: Card): Card | undefined;
  /** It duels cards you play in its room. This says how that would go for one of them: its own Power first, then the other card's. */
  greets?(g: Game, self: Card, c: Card, room: number): [number, number];
  /** A card on either side has lost Power for good, or has been Repainted, wherever it is. */
  onAnyWeakened?(g: Game, self: Card, weakened: Card): void;
  onAnyRepainted?(g: Game, self: Card, painted: Card): void;
  /** You've played a Sketch in this room, and it has been banished. This one reaches the card wherever it is: in your hand, your deck or your lost pile. */
  onSketchUsed?(g: Game, self: Card, used: Card, room: number): void;
  /** This card, or another of yours, has been Exhumed. Its Unveil comes first. */
  onExhumed?(g: Game, c: Card): void;
  onAllyExhumed?(g: Game, self: Card, risen: Card): void;
  /** One of your cards, this one included, has made an enemy card lose Power for good. */
  onEnemyWeakened?(g: Game, self: Card, weakened: Card): void;
  /** Runs at the end of every hour while it's in the lost pile, and once after the last one, just before the rooms are counted. */
  lostHour?(g: Game, c: Card): void;
  lostEnd?(g: Game, c: Card): void;
  /** Exhumes something, so bots know what a good card in the lost pile is worth to them. */
  digs?: boolean;
  /** This card won or lost a duel, whoever started it. */
  onDuel?(g: Game, self: Card, won: boolean): void;
  /**
   * How things stand for this card right now, in a sentence, for its info. While you hold it, every room says it for that room. It only counts
   * what its player can see. `at` is a card it's about.
   */
  outlook?(g: Game, c: Card, room: number): { text: string; good?: boolean; at?: number } | undefined;
  /**
   * Whether what this card asks for is true right now, if it's played in that room. In your hand it then stands in blue candlelight.
   * A card without this that has an `outlook` goes by whether that one is good.
   */
  met?(g: Game, c: Card, room: number): boolean;
  /** For cards that grow with something you count: the Power it would gain right now. Shown on it while it's in your hand. */
  gains?(g: Game, c: Card): number;
  costShift?(g: Game, c: Card): number;
  /** When its player can move it by hand: one time, every hour, or in the hour after they Gather. */
  mobile?: 'once' | 'always' | 'gathered';
  /** Can't be moved or returned to hand. */
  anchored?: boolean;
  /** Can't be destroyed, but can lose Power. */
  undying?: boolean;
  /** Gains Power whenever it would lose it. */
  defiant?: boolean;
  /** When an enemy card would make it lose Power or move, that happens to the enemy card instead. */
  rebounds?: boolean;
  needsEmpty?: boolean;
  /** Can only be played in a room its player is winning. */
  needsLead?: boolean;
  /** Can only be played in the hour after one in which a card was moved, on either side. */
  needsWake?: boolean;
  /** The wishes it can grant. Its player picks one while playing it. */
  wishes?: string[];
  /** When another of your cards with less Power duels, this one's Power counts instead. */
  stands?: boolean;
  /** Nothing but a lack of candles or space keeps its player from playing it, or from moving it. */
  errant?: boolean;
  /** Whoever starts a match with it in their deck can see what the dark rooms are. */
  charts?: boolean;
  /** Its Unveil makes the next Sketch you play happen in every room. Its own mark says that's still to come. */
  triples?: boolean;
  /** Its Unveil takes the abilities of the next card you play. */
  hushes?: boolean;
  /** It promises Power to the next card you play, and its own mark says how much is still waiting. */
  pledges?: boolean;
  /** It’s waiting to destroy the next card you play, for as long as its own mark is set. */
  burns?: boolean;
  /** Shows a tarot card, a new one each hour while it's in hand. */
  tarot?: boolean;
  /** The tarot card it's showing. */
  omen?: string;
  /** The card whose abilities it borrows. */
  dreams?: string;
  /** Would be destroyed: gets repainted instead. */
  slips?: boolean;
  /** Cards shuffled into its owner's deck before the match. */
  brings?: string[];
  /** What happens to each of those before it's shuffled in. */
  brought?(g: Game, x: Card): void;
  /** Never turns up by chance, because it's nothing without the cards it brings. */
  kept?: boolean;
  /** Always in its owner's opening hand. */
  opens?: boolean;
  /** The hour in which its owner always draws it. */
  due?: number;
  /** Counts the hours in which you spent every candle. */
  thrift?: boolean;
  /** Moves cards out of its own room or to its other side, or returns them, so a sealed room stops it. */
  shifts?: boolean;
  /** Its ability destroys your own other cards, which Saint Florian won't have in his room. */
  upsets?: boolean;
  /** Worked out from the rules above: no abilities at all, and abilities that go on after its Unveil. */
  plain?: boolean;
  later?: boolean;
  /** The augment it has on top of all that. */
  extra?: string;
}

const list: CardDef[] = [];
const card = (id: string, name: string, cost: number, power: number, tags: Archetype[], text: string, rules: Partial<CardDef> = {}) => {
  list.push({ id, name, cost, power, tags, text, ...rules, ...kind(rules) });
};
const token = (id: string, name: string, cost: number, power: number, text: string, rules: Partial<CardDef> = {}) => {
  list.push({ id, name, cost, power, tags: [], text, token: true, ...rules, ...kind(rules) });
};
/** A one-use card without Power. */
const sketch = (id: string, name: string, cost: number, tags: Archetype[], text: string, use: CardDef['sketch'], rules: Partial<CardDef> = {}) =>
  card(id, name, cost, 0, ['Sketchbook', ...tags], text, { sketch: use, ...rules });
const kind = (rules: Partial<CardDef>) => {
  const keys = Object.keys(rules);
  return { plain: !keys.length, later: keys.some((k) => !['unveil', 'sketch', 'shifts', 'costShift', 'needsEmpty', 'needsLead', 'brings', 'hushes', 'pledges', 'handStart', 'handHour', 'handWhen', 'tarot', 'opens', 'due', 'onDrawn', 'outlook', 'met', 'gains', 'digs', 'kept', 'brought', 'needsWake', 'wishes', 'charts', 'triples'].includes(k)) };
};

/** Promise Power to the next card you play. A second promise from the same card adds to the first. */
const pledge = (g: Game, c: Card, n: number) => { if (n > 0) g.vow(c, String(n), c.mark + n); };
const alone = (g: Game, c: Card) => c.room >= 0 && g.count(c.room, c.owner) === 1;
/** How many other cards there are in its room: on its own side, or on both. Face-down ones count. */
const company = (g: Game, c: Card, both = false) => { const r = g.spot(c); return r < 0 ? 0 : g.count(r, both ? undefined : c.owner) - (c.room < 0 ? 0 : 1); };
const hand = (g: Game, c: Card) => g.player(c.owner).hand;
/** Cards in hand that have Power. */
const paintings = (g: Game, c: Card) => hand(g, c).filter((x) => !g.isSketch(x));
const cheapest = (g: Game, c: Card) => g.one(g.least(hand(g, c), (x) => g.costOf(x)));
const dearest = (g: Game, c: Card) => g.one(g.most(hand(g, c), (x) => g.costOf(x)));
/** Your paintings that were discarded or destroyed. */
const lost = (g: Game, c: Card) => { const p = g.player(c.owner); return [...p.discard, ...p.destroyed].filter((x) => !g.isSketch(x)); };
/** The enemy cards played beside this one this hour that are still there. Nobody counts as long as one of them has to be revealed. */
const newcomers = (g: Game, c: Card): Card[] => {
  const foe = other(c.owner), r = g.s.rooms[c.room], mine = new Set(g.s.queue.filter((q) => q.kind === 'play' && q.side === foe).map((q) => q.uid));
  return [...r.cards[foe], ...r.sketches[foe]].some((x) => mine.has(x.uid) && !x.revealed && !x.veiled) ? [] : g.at(c.room, foe).filter((x) => mine.has(x.uid) && r.line[foe].includes(x.uid));
};
/** The last card a side has played in a room, out of those still hanging there face up. */
const lastHere = (g: Game, room: number, side: Side): Card | undefined => { const here = g.at(room, side); return g.s.rooms[room].line[side].map((uid) => here.find((x) => x.uid === uid)).filter(Boolean).at(-1); };
/** What a card would Exhume right now. Those that tie are all named, since it takes one of them at random. */
const grave = (cs: Card[]) => ({ text: cs.length ? tr('Would exhume {card}', { card: named(cs) }) : tr('Nothing to exhume yet'), good: cs.length > 0 });
/** How many cards there are to Exhume. */
const heap = (g: Game, c: Card) => { const n = g.graves(c.owner).length; return { text: trn(n, '{n} lost card to exhume', '{n} lost cards to exhume'), good: n > 0 }; };
/** Your strongest lost cards. */
const best = (g: Game, c: Card, fits: (x: Card) => boolean = () => true) => { const cs = g.graves(c.owner).filter((x) => x.uid !== c.uid && fits(x)); return cs.length ? g.strongest(cs) : []; };
/** Destroy these cards and gain all their Power. */
const devour = (g: Game, c: Card, cs: Card[]) => { for (const x of cs) { const n = g.power(x); if (g.destroy(x, c)) g.buff(c, n); } };
/** Do it to every one of them, and get back the ones it worked on. */
const discardAll = (g: Game, cs: Card[]) => cs.filter((x) => g.discard(x));
const destroyAll = (g: Game, cs: Card[], c: Card) => cs.filter((x) => g.destroy(x, c));
/** Each card arrives in a random room other than this one, while there's space for it. */
const scatter = (g: Game, c: Card, cs: Card[]) => cs.filter((x) => {
  const r = g.pick(g.otherRooms(g.spot(c)).filter((i) => g.hasSpace(i, c.owner)));
  return r !== undefined && g.arrive(c.owner, x, r);
});
/** Exhume a card that has just been lost, in any room with space for it. The one it left counts too. */
const rise = (g: Game, c: Card): boolean => { const r = g.pick([0, 1, 2].filter((x) => g.hasSpace(x, c.owner))); return r !== undefined && g.exhume(c, r); };
const mine = (g: Game, c: Card) => g.at(g.spot(c), c.owner);
/** The strongest cards on this card's side in the rooms other than this one. */
const strongestElsewhere = (g: Game, c: Card, room: number) => { const cs = g.table(c.owner).filter((x) => x.room !== room && x.uid !== c.uid); return cs.length ? g.strongest(cs) : []; };
/** What these cards are called, each of them once. */
const named = (cs: Card[]) => [...new Set(cs.map((x) => CARDS[x.def].name))].join(' / ');
/** The cards a side's deck started with. Someone planning ahead doesn't know them, and in the testing room there aren't any. Then it can be anything. */
const startOf = (g: Game, side: Side): string[] => { const { list } = g.player(side); return list.length ? list : STRAYS.map((d) => d.id); };
/** How often the stakes have been raised: each player can do it once. */
const raises = (g: Game) => g.s.players.filter((p) => p.raised).length;
const isDisplay = (g: Game, c: Card) => !!g.def(c).display;
/** The tag belongs to the painting, so a dragon that has turned to stone or dreams of something else is still one. */
const isDragon = (c: Card) => !!CARDS[c.def].dragon;
const dragons = (g: Game, side: Side) => g.table(side).filter(isDragon);
/** Burn the candles that are left this hour. They count as spent. */
const burn = (g: Game, c: Card): number => {
  const p = g.player(c.owner), n = p.candles;
  p.candles = 0;
  if (n) g.emit('candles', { side: c.owner, n: -n, when: 'now' });
  g.spend(c.owner);
  return n;
};
/** The table as it would be when this card is turned over in a room, with your cards that go before it already face up. What their abilities do isn't known yet. */
const soon = (g: Game, c: Card, room: number): Game => {
  // In the testing room, a card straight from the cabinet isn't anywhere in the match yet.
  const t = g.clone(), x = t.find(c.uid) ?? { ...c };
  for (const q of t.s.queue) {
    if (q.uid === c.uid) break;
    const a = q.side === c.owner && q.kind === 'play' ? t.find(q.uid) : undefined;
    if (a && !a.veiled && a.room >= 0 && !t.isSketch(a) && !t.veiler(a, a.room)) a.revealed = true;
  }
  if (x.room >= 0 && !t.isSketch(x)) x.revealed = true; else if (room >= 0) t.summon(c.owner, x, room);
  return t;
};
/** The last card you'll have played in a room by the time this one is turned over there. */
const last = (g: Game, c: Card, room: number): Card | undefined => {
  let x = g.s.rooms[room].line[c.owner].map((uid) => g.find(uid)).filter((a) => a && a.revealed && a.room === room && a.owner === c.owner).at(-1);
  for (const q of g.s.queue) {
    if (q.uid === c.uid) break;
    const a = q.side === c.owner && q.kind === 'play' ? g.find(q.uid) : undefined;
    if (a && !a.revealed && a.room === room && !g.isSketch(a) && !g.veiler(a, room)) x = a;
  }
  return x;
};

/** What most Traps wait for: a card the other side has just played here, and that's still there on its side. */
const visits: Trap['when'] = (_, c, x) => !!x && x.room === c.room && x.owner !== c.owner;
const hasRoom = (g: Game, side: Side) => g.player(side).hand.length < g.holds(side);

// ---- Cost 1 ---------------------------------------------------------------------------------------

card('lamp-keeper', 'Lamp Keeper', 1, 2, ['Candlelight', 'Grand Works', 'Meddlers'], '**Touch:** You have +1 candle next hour.', {
  touch: (g, c) => { g.candles(c.owner, 1); },
});
card('goose-girl', 'Goose Girl', 1, 2, ['Crowd'], '**Unveil:** Send a 1-Power Goose to another random room.', {
  unveil: (g, c) => {
    const r = g.pick(g.otherRooms(g.spot(c)).filter((x) => g.hasSpace(x, c.owner)));
    if (r !== undefined) g.arrive(c.owner, 'goose', r);
  },
});
card('reverend-on-ice', 'Reverend on Ice', 1, 3, ['Wayfarers'], 'You can move this once.', { mobile: 'once' });
card('street-urchin', 'Street Urchin', 1, 1, ['Crowd', 'Echo'], '**Unveil:** +1 Power for each other card you have here.', {
  unveil: (g, c) => g.buff(c, company(g, c)),
});
card('bubble-blower', 'Bubble Blower', 1, 6, ['Nocturne', 'Encore'], '**Hour’s end:** −1 Power.', { hour: (g, c) => g.buff(c, -1) });
card('fifer', 'The Fifer', 1, 2, ['Crowd', 'Fixtures'], '**On Display:** Your other 1-Cost cards here have +1 Power.', {
  display: { power: (g, s, t) => (t.owner === s.owner && t.room === s.room && t.uid !== s.uid && g.price(t) === 1 ? 1 : 0) },
});
card('young-hare', 'Young Hare', 1, 2, ['Wayfarers'], 'When this moves, +2 Power.', { onMoved: (g, c) => g.buff(c, 2) });
card('emperor-moth', 'Emperor Moth', 1, 2, ['Vanitas'], 'When this is discarded, it flies to a random room with +3 Power.', {
  onDiscarded: (g, c) => {
    const r = g.pick([0, 1, 2].filter((x) => g.hasSpace(x, c.owner)));
    if (r !== undefined && g.arrive(c.owner, c, r)) g.buff(c, 3);
  },
});
card('winter-crow', 'Winter Crow', 1, 3, ['Vanitas'], 'Whenever you discard a card, +1 Power.', { onAllyDiscarded: (g, c) => g.buff(c, 1) });
card('flea-wraith', 'Flea Wraith', 1, 1, ['Embers'], '**Unveil:** Destroy your weakest other card here. If you did, +4 Power.', {
  unveil: (g, c) => { for (const _ of destroyAll(g, g.one(g.weakest(g.allies(c))), c)) g.buff(c, 4); },
});
card('ember-blower', 'Ember Blower', 1, 2, ['Embers', 'Candlelight'], 'When this is destroyed, you have +2 candles next hour.', {
  onDestroyed: (g, c) => g.candles(c.owner, 2),
});
card('palm-reader', 'Palm Reader', 1, 1, ['Encore', 'Echo'], '**Unveil:** +4 Power if your opponent also plays a card here this hour.', {
  unveil: (g, c) => { if (g.s.rooms[g.spot(c)].played[other(c.owner)]) g.buff(c, 4); },
});
card('milkmaid', 'Milkmaid', 1, 1, ['Patrons', 'Echo'], '**Unveil:** Give a random card in your hand +3 Power.', {
  unveil: (g, c) => g.buff(g.pick(paintings(g, c)), 3),
});
card('butterfly-hunter', 'Butterfly Hunter', 1, 2, ['Forgers', 'Crowd', 'Encore'], '**Unveil:** Add a random 1-Cost card to your hand.', {
  unveil: (g, c) => { g.give(c.owner, g.pick(COLLECTION.filter((d) => d.cost === 1 && d.id !== c.def))!.id); },
});
card('smiling-spider', 'Smiling Spider', 1, 2, ['Blight'], '**Unveil:** Send a −2-Power Crying Spider to your opponent’s side here.', {
  unveil: (g, c) => { g.arrive(other(c.owner), 'crying-spider', g.spot(c)); },
});
card('hooded-friar', 'Hooded Friar', 1, 2, ['Solitude', 'Fixtures'], '**On Display:** +3 Power if this is your only card here.', {
  display: { power: (g, s, t) => (t.uid === s.uid && alone(g, s) ? 3 : 0) },
});
card('ape-forger', 'Ape Forger', 1, 1, ['Forgers'], '**Unveil:** Add a 1/1 copy of a random card from your opponent’s starting deck to your hand.', {
  unveil: (g, c) => { g.give(c.owner, g.redone(g.make(c.owner, g.pick(startOf(g, other(c.owner)))!), 1, 1)); },
});
card('chained-goldfinch', 'Chained Goldfinch', 1, 4, ['Wardens', 'Fixtures'], 'Can’t be moved or returned to hand.', { anchored: true });
card('understudy', 'The Understudy', 1, 2, ['Encore'], 'When this returns to your hand, +3 Power.', { onReturned: (g, c) => g.buff(c, 3) });

// ---- Cost 2 ---------------------------------------------------------------------------------------

card('cardsharp', 'Cardsharp', 2, 2, ['Gamblers', 'Fixtures'], '**On Display:** +4 Power if either player has raised the stakes.', {
  display: { power: (g, s, t) => (t.uid === s.uid && raises(g) ? 4 : 0) },
});
card('court-fool', 'Court Fool', 2, 2, ['Nocturne', 'Gamblers'], '**Hour’s end:** +2 Power if you’re losing this room.', {
  hour: (g, c) => { if (g.winning(g.spot(c)) === other(c.owner)) g.buff(c, 2); },
});
card('bookworm', 'Bookworm', 2, 1, ['Fixtures', 'Forgers'], '**On Display:** +1 Power for each card in your hand.', {
  display: { power: (g, s, t) => (t.uid === s.uid ? hand(g, s).length : 0) },
});
card('philtre-maker', 'Philtre Maker', 2, 2, ['Blight', 'Echo'], '**Unveil:** Give the strongest enemy card here −3 Power.', {
  unveil: (g, c) => g.buffEach(g.one(g.strongest(g.enemies(c))), -3, c),
});
card('blind-caller', 'The Blind Caller', 2, 5, ['Vanitas'], '**Unveil:** Discard your lowest-Cost card.', {
  unveil: (g, c) => { discardAll(g, cheapest(g, c)); },
});
card('desperate-man', 'The Desperate Man', 2, 4, ['Vanitas'], '**Unveil:** Discard a random card. Gain Power equal to its Cost.', {
  unveil: (g, c) => { const x = g.pick(hand(g, c)); if (x) { const n = x.cost; if (g.discard(x)) g.buff(c, n); } },
});
card('pomegranate-queen', 'Pomegranate Queen', 2, 1, ['Embers', 'Vanitas', 'Candlelight'], 'When this is destroyed or discarded, **Exhume** it in a random room, and you have +1 candle next hour. When this is **Exhumed**, +2 Power.', {
  onDestroyed: (g, c) => { rise(g, c); g.candles(c.owner, 1); },
  onDiscarded: (g, c) => { rise(g, c); g.candles(c.owner, 1); },
  onExhumed: (g, c) => g.buff(c, 2),
});
card('ferryman', 'The Ferryman', 2, 3, ['Wayfarers'], '**Unveil:** Move your strongest card(s) in the other rooms here.', {
  // If there's more of them than space, it's up to chance who gets a seat.
  unveil: (g, c) => { for (const a of g.shuffle(strongestElsewhere(g, c, g.spot(c)))) g.move(a, g.spot(c)); },
  outlook: (g, c, room) => {
    if (room < 0 || c.revealed) return undefined;
    const t = soon(g, c, room), cs = strongestElsewhere(t, c, room);
    if (!cs.length) return { text: tr('No card in the other rooms yet') };
    return t.hasSpace(room, c.owner) ? { text: tr('Would move {card} here', { card: named(cs) }), good: true } : { text: tr('There’s no space left for anyone else here') };
  },
});
card('girl-on-the-swing', 'Girl on the Swing', 2, 5, ['Wayfarers', 'Nocturne'], '**Hour’s end:** Swings to another random room.', {
  hour: (g, c) => { g.moveRandom(c); },
});
card('astronomer', 'The Astronomer', 2, 3, ['Grand Works'], '**Unveil:** Draw your highest-Cost card.', {
  unveil: (g, c) => { for (const x of g.one(g.most(g.player(c.owner).deck, (d) => d.cost))) g.draw(c.owner, x); },
});
card('lute-player', 'Lute Player', 2, 5, ['Encore'], '**Unveil:** Return your weakest other card(s) here to your hand. They cost 1 less.', {
  unveil: (g, c) => { for (const a of g.weakest(g.allies(c))) g.returnToHand(a, -1); },
});
card('smoking-skull', 'Smoking Skull', 2, 4, ['Embers'], 'Whenever another of your cards is destroyed, +2 Power.', { onAllyDestroyed: (g, c) => g.buff(c, 2) });
card('lacemaker', 'The Lacemaker', 2, 2, ['Crowd', 'Fixtures'], '**On Display:** Your other cards here have +1 Power.', {
  display: { power: (_, s, t) => (t.owner === s.owner && t.room === s.room && t.uid !== s.uid ? 1 : 0) },
});
card('pearl', 'The Pearl', 2, 3, ['Patrons'], '**Hour’s start:** If you’re winning here, give each card in your hand +1 Power.', {
  start: (g, c) => { if (g.winning(g.spot(c)) === c.owner) for (const x of hand(g, c)) g.buff(x, 1); },
});
card('laughing-cavalier', 'Laughing Cavalier', 2, 1, ['Gamblers', 'Echo'], '**Unveil:** +4 Power if you’re winning this room.', {
  unveil: (g, c) => { if (g.winning(g.spot(c)) === c.owner) g.buff(c, 4); },
});
card('owl-crone', 'Owl Crone', 2, 3, ['Blight', 'Forgers'], '**Unveil:** Add a Hex to your opponent’s hand. It weakens the cards around it.', {
  unveil: (g, c) => { g.give(other(c.owner), 'hex'); },
});
card('conjurer', 'The Conjurer', 2, 4, ['Forgers'], 'When you draw this, it copies the text of the highest-Cost card in your opponent’s hand.', {
  onDrawn: (g, c) => {
    // A Sketch, a card without abilities and another Conjurer have nothing he could use, so he takes the next one down.
    const fits = g.player(other(c.owner)).hand.filter((x) => x.def !== 'hidden' && !g.isSketch(x) && !g.def(x).plain && !g.def(x).brings && !g.def(x).onDrawn);
    for (const x of g.one(g.most(fits, (a) => g.costOf(a)))) g.learn(c, g.acts(x));
  },
});
card('drowning-dog', 'Drowning Dog', 2, 8, ['Solitude', 'Fixtures'], '**On Display:** −1 Power for each other card here, on both sides.', {
  display: { power: (g, s, t) => (t.uid === s.uid ? -company(g, s, true) : 0) },
});
card('narcissus', 'Narcissus', 2, 4, ['Solitude', 'Patrons', 'Fixtures'], '**On Display:** Double this card’s Power if it’s your only card here.', {
  display: { mult: (g, s) => (alone(g, s) ? 2 : 1) },
});
card('knight-errant', 'Knight-Errant', 2, 4, ['Wayfarers'], 'You can move this once. Nothing can stop you from playing or moving this.', { mobile: 'once', errant: true });
card('threatened-swan', 'Threatened Swan', 2, 2, ['Wardens'], 'When your opponent plays a card here, +3 Power.', { onEnemyPlayed: (g, c) => g.buff(c, 3) });
card('idle-philosopher', 'Idle Philosopher', 2, 2, ['Nocturne', 'Solitude'], '**Hour’s end:** +2 Power if you played no more than one card this hour.', {
  hour: (g, c) => { if (g.player(c.owner).playedThisHour < 2) g.buff(c, 2); },
});
card('sower', 'The Sower', 2, 2, ['Candlelight', 'Grand Works'], '**Unveil:** You have +2 candles in the final hour.', {
  unveil: (g, c) => { g.player(c.owner).finale += 2; g.emit('candles', { side: c.owner, n: 2, when: 'last' }); },
});
card('night-watch', 'The Night Watch', 2, 2, ['Wardens'], '**Hour’s start:** Each of your cards on the table that has less Power than printed goes back to its printed Power.', {
  // Those that show their Power in red. What an ongoing effect takes from them isn't lost, so it can't be given back.
  start: (g, c) => { for (const x of g.table(c.owner).filter((a) => g.power(a) < printedOn(a)[1])) g.buff(x, Math.max(0, printedOn(x)[1] - g.raw(x))); },
});

// ---- Cost 3 ---------------------------------------------------------------------------------------

card('orrery-master', 'Orrery Master', 5, 5, ['Candlelight', 'Grand Works', 'Patrons'], '**Unveil:** Sets your candles to this card’s Power. They go up by 1 every hour from there.', {
  unveil: (g, c) => g.pace(c.owner, g.power(c)),
  outlook: (g, c) => {
    if (c.revealed || g.s.hour >= g.dawn) return undefined;
    const p = g.player(c.owner), n = Math.max(0, g.power(c)) + 1;
    return { text: trn(n, 'You’d get {n} candle next hour', 'You’d get {n} candles next hour'), good: n > g.s.hour + 1 + p.bonus };
  },
});
card('anatomist', 'The Anatomist', 3, 8, ['Embers'], '**Unveil:** Repeat the Unveil abilities of your other cards here, then destroy each card that was repeated.', {
  unveil: (g, c) => {
    // Another Anatomist or a Gazer would only point back here, for ever.
    // One of them may well destroy the Anatomist. The lesson goes on without him.
    const done = g.allies(c).filter((a) => { const again = a.room === g.spot(c) && !!g.def(a).unveil && !['anatomist', 'crystal-gazer'].includes(g.acts(a)); if (again) g.trigger(a); return again; });
    for (const a of done) if (a.room === g.spot(c)) g.destroy(a, c);
  },
});
card('bonfire-king', 'Bonfire King', 3, 4, ['Embers', 'Meddlers'], '**Touch:** After you play your next card, destroy it. This gains its Power.', {
  burns: true, touch: (g, c) => g.vow(c, 'burn'),
});
card('river-bride', 'River Bride', 1, 1, ['Embers'], 'When this is destroyed, give your other cards on the table +1 Power.', {
  onDestroyed: (g, c) => { for (const a of g.table(c.owner)) g.buff(a, 1); },
});
card('the-librarian', 'The Librarian', 3, 3, ['Fixtures'], '**On Display:** Your other On Display cards have +1 Power.', {
  display: { power: (g, s, t) => (t.owner === s.owner && t.uid !== s.uid && isDisplay(g, t) ? 1 : 0) },
});
card('two-ambassadors', 'Two Ambassadors', 3, 2, ['Fixtures', 'Solitude'], '**On Display:** You have +3 Power in each room where you have two or three cards.', {
  display: { room: (g, s, r) => ([2, 3].includes(g.count(r, s.owner)) ? 3 : 0) },
});
card('snake-charmer', 'Snake Charmer', 3, 5, ['Wardens', 'Echo'], '**Unveil:** Lure the strongest enemy card here to another random room.', {
  unveil: (g, c) => { for (const e of g.one(g.strongest(g.enemies(c)))) g.moveRandom(e); },
});
card('alchemist', 'The Alchemist', 3, 3, ['Echo', 'Crowd'], '**Unveil:** Set your weakest other card(s) here to 6 Power if they have less.', {
  unveil: (g, c) => { for (const a of g.weakest(g.allies(c))) if (g.raw(a) < 6) g.setPower(a, 6); },
});
card('nightmare', 'The Nightmare', 5, 8, ['Blight', 'Wardens'], '**Unveil:** Your opponent’s cards cost 1 more next hour, up to 6.', {
  unveil: (g, c) => { g.player(other(c.owner)).taxHour = g.turn + 1; },
});
card('vacuum-philosopher', 'Vacuum Philosopher', 3, 5, ['Wardens', 'Fixtures'], '**On Display:** Unveil abilities don’t happen here, on either side.', { display: {} });
card('priestess-of-fumes', 'Priestess of Fumes', 3, 4, ['Echo', 'Fixtures'], '**On Display:** Your first Unveil ability here each hour happens twice.', { display: {} });
card('duelling-pierrot', 'Duelling Pierrot', 3, 3, ['Duels', 'Blight', 'Wardens'], '**Trap:** When your opponent plays a card here, give it −4 Power, then **duel** it. If this loses, lay the Trap again.', {
  trap: { on: 'play', when: visits, then: (g, c, x) => { g.buff(x, -4, c); if (g.duel(c, x) < 0) g.rearm(c); } },
});
card('castaway', 'The Castaway', 3, 4, ['Solitude', 'Fixtures'], '**On Display:** +2 Power for each empty space on your side here.', {
  display: { power: (g, s, t) => (t.uid === s.uid ? 2 * Math.max(0, g.spaces(s.room) - g.count(s.room, s.owner)) : 0) },
});
card('lady-adrift', 'The Lady Adrift', 3, 3, ['Wayfarers', 'Nocturne'], '**Hour’s end:** Drifts one room to the right. +2 Power whenever this moves.', {
  hour: (g, c) => { g.move(c, c.room + 1); }, onMoved: (g, c) => g.buff(c, 2),
});
card('rhinoceros', 'Armoured Rhinoceros', 3, 5, ['Wardens'], '**Trap:** When all the cards your opponent played here this hour are revealed, each one moves to another random room.', {
  trap: { on: 'watch', when: (g, c) => newcomers(g, c).some((x) => g.free(x)), then: (g, c) => { const from = c.room; for (const x of newcomers(g, c)) if (x.room === from) g.moveRandom(x); } }, shifts: true,
});
card('banner-stitcher', 'Banner Stitcher', 3, 1, ['Nocturne', 'Crowd'], '**Hour’s end:** Give your weakest card(s) here +2 Power.', {
  hour: (g, c) => g.buffEach(g.weakest(mine(g, c)), 2),
});
card('birds-of-joy-and-sorrow', 'Birds of Joy and Sorrow', 3, 3, ['Vanitas', 'Echo'], '**Unveil:** Draw two cards, then discard a random card.', {
  unveil: (g, c) => { g.draw(c.owner); g.draw(c.owner); g.discard(g.pick(hand(g, c))); },
});
card('poor-poet', 'The Poor Poet', 3, 4, ['Vanitas'], 'When this is discarded, give your weakest card(s) in each room +3 Power.', {
  onDiscarded: (g, c) => { for (const r of [0, 1, 2]) g.buffEach(g.weakest(g.at(r, c.owner)), 3); },
});
card('wounded-angel', 'Wounded Angel', 3, 5, ['Wardens', 'Blight'], 'If this would lose Power, it gains that much instead.', { defiant: true });
card('wanderer', 'Wanderer Above the Fog', 3, 4, ['Wayfarers', 'Sketchbook'], 'When you play a Sketch in another room, this moves there and gains +1 Power.', {
  onAllyPlayed: (g, c, x, room) => { if (g.isSketch(x) && room !== c.room && g.move(c, room)) g.buff(c, 1); },
});
card('gale-maiden', 'Gale Maiden', 3, 5, ['Wardens', 'Echo'], '**Unveil:** Pull a random enemy card that costs 1 or 2 from another room to here.', {
  unveil: (g, c) => { const e = g.pick(g.table(other(c.owner)).filter((x) => x.room !== g.spot(c) && [1, 2].includes(g.price(x)))); if (e) g.move(e, g.spot(c)); },
});
card('flying-carpet', 'Flying Carpet', 3, 4, ['Nocturne', 'Encore', 'Patrons'], 'At the end of each hour, if this is in your hand, it arrives in a random room.', {
  handHour: (g, c) => { const r = g.pick([0, 1, 2].filter((x) => g.hasSpace(x, c.owner))); if (r !== undefined) g.arrive(c.owner, c, r); },
});
card('prima-ballerina', 'Prima Ballerina', 3, 5, ['Encore', 'Echo'], '**Unveil:** +3 Power for each time your cards returned to your hand this game.', {
  unveil: (g, c) => g.buff(c, 3 * g.player(c.owner).stats.returned),
});
card('ballet-master', 'Ballet Master', 3, 6, ['Encore'], '**Unveil:** Return your other cards here to your hand. They cost 1 less.', {
  unveil: (g, c) => { for (const a of g.allies(c)) g.returnToHand(a, -1); },
});
card('moneylender', 'The Moneylender', 3, 3, ['Patrons', 'Echo'], '**Unveil:** Give the strongest card in your hand +4 Power.', {
  unveil: (g, c) => g.buffEach(g.one(g.strongest(paintings(g, c))), 4),
});
card('copyist', 'The Copyist', 3, 4, ['Forgers', 'Echo'], '**Unveil:** Add a copy of the last other card you played to your hand.', {
  unveil: (g, c) => { const p = g.player(c.owner), x = g.find(p.last === c.uid ? p.before : p.last); if (x) g.give(c.owner, g.copyOf(x, c.owner)); },
  outlook: (g, c) => {
    if (c.revealed) return undefined;
    let x = g.find(g.player(c.owner).last);
    for (const q of g.s.queue) {
      if (q.uid === c.uid) break;
      const a = q.side === c.owner && q.kind === 'play' ? g.find(q.uid) : undefined;
      if (a && !a.revealed && !g.isSketch(a) && !g.veiler(a, a.room)) x = a;
    }
    return x ? { text: tr('Would copy {card}', { card: CARDS[x.def].name }), good: true } : { text: tr('You haven’t played another card yet') };
  },
});
card('connoisseur', 'The Connoisseur', 3, 2, ['Forgers', 'Fixtures'], '**On Display:** Your cards that didn’t start in your deck have +2 Power.', {
  display: { power: (_, s, t) => (t.owner === s.owner && t.created ? 2 : 0) },
});
card('collector', 'The Collector', 3, 2, ['Grand Works', 'Fixtures'], '**On Display:** Your cards that cost 5 or more have +3 Power.', {
  display: { power: (g, s, t) => (t.owner === s.owner && g.price(t) >= 5 ? 3 : 0) },
});
card('madame-in-black', 'Madame in Black', 3, 9, ['Solitude'], 'You can only play this in a room where you have no cards.', { needsEmpty: true });

// ---- Cost 4 ---------------------------------------------------------------------------------------

card('gravedigger', 'The Gravedigger', 4, 6, ['Vanitas', 'Embers', 'Echo'], '**Unveil:** **Exhume** your strongest lost card, here.', {
  digs: true, outlook: (g, c) => (c.revealed ? undefined : grave(best(g, c))),
  unveil: (g, c) => { g.exhume(g.one(best(g, c))[0], g.spot(c)); },
});
card('golden-helmet', 'The Golden Helmet', 4, 3, ['Fixtures', 'Crowd'], '**On Display:** Your cards in other rooms have +1 Power.', {
  display: { power: (_, s, t) => (t.owner === s.owner && t.room !== s.room ? 1 : 0) },
});
card('mad-meg', 'Mad Meg', 4, 6, ['Embers', 'Echo'], '**Unveil:** +2 Power for each card destroyed this game.', {
  unveil: (g, c) => g.buff(c, 2 * (g.s.players[0].stats.destroyed + g.s.players[1].stats.destroyed)),
});
card('magic-circle', 'The Magic Circle', 4, 7, ['Wardens', 'Echo'], '**Unveil:** Your opponent can’t play cards here next hour.', {
  unveil: (g, c) => { g.s.rooms[g.spot(c)].lock[other(c.owner)] = g.turn + 1; g.emit('room', { room: g.spot(c) }); },
});
card('pestilence', 'Pestilence', 5, 7, ['Blight', 'Fixtures'], '**On Display:** Every loss of Power counts twice, on both sides.', { display: { plague: true } });
card('the-widow', 'The Widow', 4, 6, ['Wardens', 'Echo'], '**Unveil:** Destroy the strongest enemy card here with 4 or less Power.', {
  unveil: (g, c) => { destroyAll(g, g.one(g.strongest(g.enemies(c).filter((e) => g.power(e) <= 4))), c); },
});
card('candle-snuffer', 'Candle Snuffer', 4, 7, ['Wardens'], '**Unveil:** Put out enemy On Display abilities here for the rest of the game.', {
  unveil: (g, c) => { for (const e of g.enemies(c)) if (isDisplay(g, e) && !e.snuffed) { e.snuffed = true; g.emit('snuff', { uid: e.uid }); } },
});
card('crystal-gazer', 'Crystal Gazer', 4, 5, ['Echo'], '**Unveil:** Repeat the last other Unveil ability you triggered.', {
  unveil: (g, c) => { CARDS[g.player(c.owner).history.at(-1) ?? '']?.unveil?.(g, c); },
});
card('the-double', 'The Double', 4, 1, ['Forgers', 'Echo'], '**Unveil:** Match the Power of the strongest enemy card here.', {
  unveil: (g, c) => { const [e] = g.strongest(g.enemies(c)); if (e && g.power(e) > g.raw(c)) g.setPower(c, g.power(e)); },
});
card('sorceress', 'Sorceress with a Cup', 4, 3, ['Wardens', 'Blight', 'Echo'], '**Unveil:** Turn the strongest enemy card here into a 3-Power Pig.', {
  unveil: (g, c) => { for (const e of g.one(g.strongest(g.enemies(c)))) if (g.power(e) > 3) g.transform(e, 'pig', 'nothing'); },
});
card('cantina-dancer', 'Cantina Dancer', 4, 4, ['Echo', 'Encore', 'Fixtures'], '**On Display:** +1 Power for each Unveil ability you’ve triggered this game.', {
  display: { power: (g, s, t) => (t.uid === s.uid ? g.player(s.owner).stats.unveils : 0) },
});
card('allegory-of-painting', 'Allegory of Painting', 4, 3, ['Patrons', 'Echo'], '**Unveil:** Double the Power of the strongest card in your hand.', {
  unveil: (g, c) => { for (const x of g.one(g.strongest(paintings(g, c)))) g.buff(x, Math.max(0, g.raw(x))); },
});
card('golden-procession', 'Golden Procession', 4, 3, ['Patrons', 'Echo'], '**Unveil:** Give every card in your hand and deck +2 Power.', {
  unveil: (g, c) => { for (const x of g.player(c.owner).deck) if (!g.isSketch(x)) g.imbue(x, 2); for (const x of hand(g, c)) g.buff(x, 2); },
});
card('insolent-letter', 'The Insolent Letter', 4, 5, ['Gamblers', 'Fixtures'], '**On Display:** Double this card’s Power if you and your opponent have both raised the stakes.', {
  display: { mult: (g) => (raises(g) === 2 ? 2 : 1) },
});
card('memento-mori', 'Memento Mori', 4, 5, ['Vanitas', 'Fixtures'], '**On Display:** +2 Power for each card you’ve discarded this game.', {
  display: { power: (g, s, t) => (t.uid === s.uid ? 2 * g.player(s.owner).stats.discarded : 0) },
});
card('morning-star', 'The Morning Star', 4, 11, ['Grand Works', 'Solitude'], '**Unveil:** You have 2 fewer candles next hour.', {
  unveil: (g, c) => { g.candles(c.owner, -2); },
});
card('monarch-of-the-glen', 'Monarch of the Glen', 4, 7, ['Solitude', 'Patrons', 'Fixtures'], '**On Display:** +3 Power while no other card here has more Power, not counting bonuses.', {
  display: { power: (g, s, t) => (t.uid === s.uid && [...g.at(s.room, 0), ...g.at(s.room, 1)].every((x) => g.raw(x) <= g.raw(s)) ? 3 : 0) },
});

// ---- Cost 5 ---------------------------------------------------------------------------------------

card('harvest-king', 'Harvest King', 5, 4, ['Fixtures', 'Crowd'], '**On Display:** +2 Power for each different Cost among your cards on the table.', {
  display: { power: (g, s, t) => (t.uid === s.uid ? 2 * new Set(g.table(s.owner).map((x) => g.price(x))).size : 0) },
});
card('great-wave', 'The Great Wave', 5, 7, ['Wayfarers', 'Wardens', 'Echo'], '**Unveil:** Sweep every other card here into random rooms.', {
  unveil: (g, c) => { for (const x of [...g.allies(c), ...g.enemies(c)]) g.moveRandom(x); },
});
card('general-at-the-pass', 'General at the Pass', 5, 4, ['Wayfarers', 'Fixtures'], '**On Display:** Your cards that have moved this game have +3 Power.', {
  display: { power: (_, s, t) => (t.owner === s.owner && t.moves > 0 ? 3 : 0) },
});
card('the-infanta', 'The Infanta', 5, 2, ['Crowd', 'Fixtures', 'Caprichos'], '**On Display:** Your 1-Cost cards have +2 Power.', {
  display: { power: (g, s, t) => (t.owner === s.owner && g.price(t) === 1 ? 2 : 0) },
});
card('grey-eyed-strategist', 'Grey-Eyed Strategist', 4, 8, ['Fixtures', 'Grand Works', 'Solitude'], '**On Display:** No card or room can stop you from playing your cards anywhere.', { display: {} });
card('seated-demon', 'The Seated Demon', 5, 10, ['Vanitas', 'Echo'], '**Unveil:** Discard your hand.', {
  unveil: (g, c) => { discardAll(g, hand(g, c).slice()); },
});
card('three-riders', 'Three Riders', 5, 3, ['Echo', 'Solitude'], '**Unveil:** Give your strongest card(s) in each other room +4 Power.', {
  unveil: (g, c) => { for (const r of g.otherRooms(g.spot(c))) g.buffEach(g.strongest(g.at(r, c.owner)), 4); },
});
card('wheel-of-fortune', 'Wheel of Fortune', 5, 3, ['Gamblers', 'Crowd', 'Echo'], '**Unveil:** Give each of your cards here 0 to 4 Power at random.', {
  unveil: (g, c) => { for (const a of g.at(g.spot(c), c.owner)) g.buff(a, g.int(5)); },
});
card('the-beguiler', 'The Beguiler', 3, 4, ['Wardens', 'Forgers', 'Echo'], '**Unveil:** The top card of your opponent’s deck arrives on your side here.', {
  // Sketches can't hang on a wall, so it's the first one that can.
  unveil: (g, c) => { const x = g.player(other(c.owner)).deck.find((d) => !g.isSketch(d)); if (x) g.lure(x, g.spot(c), c); else g.emit('resist', { uid: c.uid }); },
});
card('gate-angel', 'The Gate Angel', 5, 9, ['Wardens', 'Fixtures'], '**On Display:** Your opponent can’t play cards that cost 2 or less here.', { display: {} });
card('father-time', 'Father Time', 5, 7, ['Nocturne', 'Echo'], '**Unveil:** Trigger all your Hour’s end abilities.', {
  unveil: (g, c) => { for (const a of g.table(c.owner)) g.tick(a); },
});

// ---- Cost 6 ---------------------------------------------------------------------------------------

card('cloud-dragon', 'Cloud Dragon', 6, 9, ['Wayfarers'], 'Costs 1 less for each time your cards moved this game.', {
  costShift: (g, c) => -g.player(c.owner).stats.moved,
});
card('red-dragon', 'The Red Dragon', 6, 16, ['Embers', 'Grand Works', 'Echo'], '**Unveil:** Destroy your other cards here.', {
  unveil: (g, c) => { for (const x of g.allies(c)) g.destroy(x, c); },
});
card('bone-spectre', 'The Bone Spectre', 6, 7, ['Vanitas', 'Embers', 'Echo'], '**Unveil:** Raise a 3-Power Skeleton in a random room for each card you’ve discarded or had destroyed.', {
  unveil: (g, c) => {
    const { discarded, destroyed } = g.player(c.owner).stats;
    for (let i = 0; i < discarded + destroyed; i++) {
      const r = g.pick([0, 1, 2].filter((x) => g.hasSpace(x, c.owner)));
      if (r === undefined) break;
      g.arrive(c.owner, 'skeleton', r);
    }
  },
});
card('pale-horse', 'Death on a Pale Horse', 6, 7, ['Embers', 'Echo'], '**Unveil:** +3 Power for each of your cards destroyed this game.', {
  unveil: (g, c) => g.buff(c, 3 * g.player(c.owner).stats.destroyed),
});
card('the-colossus', 'The Colossus', 6, 8, ['Grand Works', 'Blight', 'Fixtures'], '**On Display:** Enemy cards in the other rooms have −1 Power.', {
  display: { power: (_, s, t) => (t.owner !== s.owner && t.room !== s.room ? -1 : 0) },
});

// ---- Touch: tap a card on the table to use it, once -------------------------------------------------

card('young-listener', 'Wide-Eyed Boy', 1, 1, ['Meddlers', 'Patrons'], '**Touch:** The next card you play gains +3 Power.', {
  pledges: true,
  touch: (g, c) => pledge(g, c, 3),
});
card('spanish-singer', 'Street Singer', 2, 3, ['Meddlers', 'Crowd'], '**Touch:** Give your other cards here +2 Power.', {
  touch: (g, c) => { for (const a of g.allies(c)) g.buff(a, 2); },
});
card('lantern-girls', 'Lantern Girls', 2, 2, ['Meddlers', 'Candlelight'], '**Touch:** You have +2 candles next hour.', {
  touch: (g, c) => { g.candles(c.owner, 2); },
});
card('card-players', 'The Card Players', 2, 2, ['Meddlers', 'Gamblers'], '**Touch:** Gain 1 to 6 Power at random.', { touch: (g, c) => g.buff(c, 1 + g.int(6)) });
card('storm-tiger', 'Tiger in the Storm', 3, 3, ['Meddlers', 'Wayfarers', 'Wardens'], '**Touch:** Leap to another random room and give the strongest enemy card there −4 Power.', {
  touch: (g, c) => { if (g.moveRandom(c)) g.buffEach(g.one(g.strongest(g.enemies(c))), -4, c); },
});
card('thumbs-down', 'Thumbs Down', 3, 4, ['Meddlers', 'Wardens', 'Embers'], '**Touch:** Destroy the weakest other card here, whoever owns it.', {
  touch: (g, c) => { destroyAll(g, g.one(g.weakest([...g.enemies(c), ...g.allies(c)])), c); },
});
card('map-maker', 'The Map-Maker', 1, 3, ['Wayfarers', 'Wardens'], 'If this is in your deck when the match starts, you can look at dark rooms to see what they are.', { charts: true });
card('sleeper', 'Desert Sleeper', 4, 5, ['Meddlers', 'Patrons'], '**Touch:** Double this card’s Power.', {
  touch: (g, c) => g.buff(c, Math.max(0, g.raw(c))),
});
card('stolen-seascape', 'The Stolen Seascape', 4, 6, ['Meddlers', 'Forgers'], '**Touch:** Add a copy of the strongest enemy card here to your hand. It costs 3 less.', {
  touch: (g, c) => { for (const e of g.one(g.strongest(g.enemies(c)))) { const n = g.copyOf(e, c.owner); n.costMod -= 3; g.give(c.owner, n); } },
});
card('music-master', 'The Music Master', 4, 5, ['Meddlers'], '**Touch:** In each other room, use the Touch ability of one of your cards at random, without spending it.', {
  touch: (g, c) => { for (const r of g.otherRooms(g.spot(c))) { const a = g.pick(g.at(r, c.owner).filter((x) => g.def(x).touch && !g.touching(x))); if (a) g.borrowTouch(a); } },
});
card('accolade', 'The Accolade', 5, 6, ['Meddlers', 'Fixtures'], '**On Display:** Your cards that have been touched have +3 Power.', {
  display: { power: (_, s, t) => (t.owner === s.owner && t.touched ? 3 : 0) },
});
card('raft', 'The Raft', 5, 6, ['Meddlers', 'Solitude'], '**Touch:** +5 Power for each room you’re losing.', {
  touch: (g, c) => g.buff(c, 5 * [0, 1, 2].filter((r) => g.winning(r) === other(c.owner)).length),
});

// ---- Commissions: reach the goal while the card is on the table ------------------------------------

card('gleaners', 'The Gleaners', 1, 2, ['Commissions', 'Vanitas', 'Embers'], '**Commission:** Have 2 of your cards discarded or destroyed. **Reward:** Your strongest discarded or destroyed card goes back to your hand. It costs 2 less.', {
  commission: { goal: 2, count: (_, __, w) => (w.kind === 'discard' || w.kind === 'destroy' ? 1 : 0), reward: (g, c) => { for (const x of g.one(g.strongest(lost(g, c)))) if (g.give(c.owner, x)) g.recost(x, -2); } },
});
card('single-sculler', 'The Lone Sculler', 2, 2, ['Commissions', 'Wayfarers'], '**Commission:** Move your other cards 3 times. **Reward:** +7 Power.', {
  commission: { goal: 3, count: (_, __, w) => (w.kind === 'move' ? 1 : 0), reward: (g, c) => g.buff(c, 7) },
});
card('floor-scrapers', 'The Floor Scrapers', 2, 2, ['Commissions', 'Crowd'], '**Commission:** Fill your side here. **Reward:** Give your cards here +2 Power.', {
  commission: {
    goal: ROOM_SPACES,
    // It keeps count of the places you've filled right now. In a smaller room, the last one there is counts for the rest.
    count: (g, c) => (g.hasSpace(c.room, c.owner) ? Math.min(ROOM_SPACES - 1, g.count(c.room, c.owner)) : ROOM_SPACES) + c.pushed - c.progress,
    reward: (g, c) => { for (const a of g.at(g.spot(c), c.owner)) g.buff(a, 2); },
  },
});
card('sailing-party', 'The Sailing Party', 2, 3, ['Commissions', 'Candlelight'], '**Commission:** Play a card in all 3 rooms. **Reward:** You have +1 candle every hour for the rest of the game.', {
  commission: {
    goal: 3,
    count: (_, c, w) => {
      const bit = 1 << (w.room ?? 0);
      if (w.kind !== 'play' || c.mark & bit) return 0;
      c.mark |= bit;
      return 1;
    },
    reward: (g, c) => { g.player(c.owner).bonus++; g.emit('candles', { side: c.owner, n: 1, when: 'always' }); },
  },
});
card('barge-haulers', 'The Barge Haulers', 3, 3, ['Commissions', 'Crowd'], '**Commission:** Spend 8 candles. **Reward:** Give all your cards on the table +2 Power.', {
  commission: { goal: 8, count: (_, __, w) => (w.kind === 'play' ? w.n : 0), reward: (g, c) => { for (const a of g.table(c.owner)) g.buff(a, 2); } },
});
card('patient-knight', 'The Patient Knight', 3, 3, ['Commissions', 'Patrons'], '**Commission:** Your other cards gain Power 4 times. **Reward:** +9 Power.', {
  commission: { goal: 4, count: (_, __, w) => (w.kind === 'grow' ? 1 : 0), reward: (g, c) => g.buff(c, 9) },
});
card('painter-at-work', 'Painter at Work', 4, 5, ['Commissions', 'Echo'], '**Commission:** Trigger an Unveil ability. **Reward:** A random 5-Cost card joins you in another random room.', {
  commission: {
    goal: 1, count: (_, __, w) => (w.kind === 'unveil' ? 1 : 0),
    reward: (g, c) => {
      const r = g.pick(g.otherRooms(g.spot(c)).filter((x) => g.hasSpace(x, c.owner)));
      if (r !== undefined) g.arrive(c.owner, g.pick(PAINTINGS.filter((d) => d.cost === 5))!.id, r);
    },
  },
});
card('dragon-slayer', 'The Dragon Slayer', 4, 6, ['Commissions', 'Wardens'], '**Commission:** Be winning this room at the end of 2 hours. **Reward:** Destroy the strongest enemy card here. If it was a Dragon, +5 Power.', {
  commission: {
    goal: 2, count: (g, c, w) => (w.kind === 'hour' && g.winning(c.room) === c.owner ? 1 : 0),
    reward: (g, c) => { for (const e of g.one(g.strongest(g.enemies(c)))) { const prey = isDragon(e); if (g.destroy(e, c) && prey) g.buff(c, 5); } },
  },
});
card('siren-flock', 'Flock of Sirens', 5, 8, ['Commissions', 'Wardens'], '**Commission:** Play a 6-Cost card. **Reward:** Lure the strongest enemy card in each other room to here.', {
  commission: {
    goal: 1, count: (_, __, w) => (w.kind === 'play' && w.card!.cost === 6 ? 1 : 0),
    reward: (g, c) => { for (const r of g.otherRooms(g.spot(c))) for (const e of g.one(g.strongest(g.at(r, other(c.owner))))) g.move(e, g.spot(c)); },
  },
});

// ---- Hour's end -----------------------------------------------------------------------------------

card('evening-prayer', 'Evening Bell', 2, 3, ['Nocturne', 'Solitude'], '**Hour’s end:** +1 Power for each candle you didn’t spend.', {
  hour: (g, c) => g.buff(c, g.player(c.owner).candles),
});
card('potato-supper', 'Potato Supper', 3, 3, ['Nocturne', 'Crowd'], '**Hour’s end:** If your side here is full, give your cards here +1 Power.', {
  hour: (g, c) => { if (!g.hasSpace(g.spot(c), c.owner)) for (const a of g.at(g.spot(c), c.owner)) g.buff(a, 1); },
});
card('mother-bear', 'Morning Bear', 3, 4, ['Nocturne', 'Crowd'], '**Hour’s end:** A 1-Power Cub arrives here. If there’s no space, +1 Power.', {
  hour: (g, c) => { if (!g.arrive(c.owner, 'cub', g.spot(c))) g.buff(c, 1); },
});
card('twin-ladies', 'The Twin Ladies', 3, 3, ['Crowd', 'Echo', 'Forgers'], '**Unveil:** A copy of this arrives in another random room. The copy doesn’t bring another.', {
  unveil: (g, c) => { const r = g.pick(g.otherRooms(g.spot(c)).filter((x) => g.hasSpace(x, c.owner))); if (r !== undefined) g.arrive(c.owner, g.copyOf(c, c.owner), r); },
});
card('rose-banquet', 'Banquet of Roses', 4, 5, ['Nocturne', 'Blight'], '**Hour’s end:** Give a random enemy card here −2 Power.', {
  hour: (g, c) => g.buff(g.pick(g.enemies(c)), -2, c),
});
card('writing-on-the-wall', 'Writing on the Wall', 5, 6, ['Nocturne', 'Blight'], '**Hour’s end:** Give the strongest enemy card in each room −1 Power.', {
  hour: (g, c) => { for (const r of [0, 1, 2]) g.buffEach(g.one(g.strongest(g.at(r, other(c.owner)))), -1, c); },
});

// ---- Still Lifes: cards with no abilities, and the cards that love them -----------------------------

card('wild-strawberries', 'Wild Strawberries', 1, 3, ['Still Lifes'], 'Picked this morning.');
card('old-shoes', 'Old Shoes', 1, 3, ['Still Lifes'], 'They have walked enough.');
card('lemons-and-rose', 'Lemons and a Rose', 2, 4, ['Still Lifes'], 'Arranged, and never touched again.');
card('hanging-quince', 'The Hanging Quince', 3, 6, ['Still Lifes'], 'It has been about to fall since 1602.');
card('sunflowers', 'Sunflowers', 4, 8, ['Still Lifes'], 'Yellow, and proud of it.');
card('drinking-horn', 'Lobster and Drinking Horn', 5, 11, ['Still Lifes'], 'Dinner is served. Nobody came.');
card('great-bouquet', 'The Great Bouquet', 6, 14, ['Still Lifes', 'Grand Works'], 'No two of these bloom in the same month.');
card('fruit-boy', 'Boy with a Basket', 2, 2, ['Still Lifes', 'Patrons'], '**Unveil:** Give each card with no abilities in your hand +2 Power.', {
  unveil: (g, c) => { for (const x of hand(g, c)) if (g.def(x).plain) g.buff(x, 2); },
});
card('liberty', 'Liberty at the Barricade', 3, 2, ['Still Lifes', 'Crowd', 'Fixtures'], '**On Display:** Your cards with no abilities have +2 Power.', {
  display: { power: (g, s, t) => (t.owner === s.owner && g.def(t).plain ? 2 : 0) },
});
card('young-bacchus', 'Young Bacchus', 4, 5, ['Still Lifes', 'Forgers'], '**Unveil:** Add two random cards with no abilities to your hand. They cost 1 less.', {
  unveil: (g, c) => { for (let i = 0; i < 2; i++) { const n = g.make(c.owner, g.pick(PAINTINGS.filter((d) => d.plain && d.cost <= 6))!.id); n.costMod--; g.give(c.owner, n); } },
});
card('medusa', 'The Gorgon', 4, 6, ['Wardens', 'Blight', 'Still Lifes'], '**Unveil:** Turn the strongest enemy card with abilities here to stone. It loses its abilities.', {
  unveil: (g, c) => { for (const e of g.one(g.strongest(g.enemies(c).filter((x) => !g.def(x).plain)))) g.petrify(e); },
});

// ---- The Wild Hunt: one rider that grows every time you Gather ---------------------------------------

card('hunt-hounds', 'Hounds on the Leash', 1, 1, ['Wild Hunt'], '**Unveil:** **Gather 2.**', { unveil: (g, c) => g.gather(c.owner, 2) });
card('danse-macabre', 'Dance of the Dead', 1, 3, ['Vanitas', 'Revenants'], '**Unveil:** Discard the rightmost card in your hand.', { unveil: (g, c) => { g.discard(hand(g, c).at(-1)); } });
card('wolf-rider', 'The Wolf Rider', 2, 2, ['Wild Hunt', 'Crowd'], 'After you play another card here, **Gather 2.**', {
  onAllyPlayed: (g, c, _, room) => { if (room === c.room) g.gather(c.owner, 2); },
});
card('headless-horseman', 'The Headless Horseman', 3, 1, ['Wild Hunt'], '**Unveil:** **Gather 2** for each room you’re losing.', {
  unveil: (g, c) => { for (const r of [0, 1, 2]) if (g.winning(r) === other(c.owner)) g.gather(c.owner, 2); },
});
card('night-rider', 'Night on Her Black Horse', 2, 2, ['Wild Hunt', 'Nocturne'], '**Hour’s end:** **Gather 2.**', { hour: (g, c) => g.gather(c.owner, 2) });
card('triumph-of-death', 'The Triumph of Death', 4, 4, ['Wild Hunt', 'Echo'], '**Unveil:** **Gather 1** for each enemy card on the table.', {
  unveil: (g, c) => g.gather(c.owner, g.crowd(other(c.owner))),
});
card('hunt-leader', 'Leader of the Hunt', 6, 5, ['Wild Hunt', 'Echo'], '**Unveil:** **Gather 2.** Then gain Power equal to all your Wild Hunts, on the table and in your hand.', {
  unveil: (g, c) => { g.gather(c.owner, 2); g.buff(c, theHunts(g, c.owner).reduce((n, h) => n + g.raw(h), 0)); },
});
card('erlking', 'The Erlking', 5, 1, ['Wild Hunt', 'Forgers', 'Echo'], '**Unveil:** **Gather 2.** Then 1 copy of your strongest Wild Hunt arrives in another random room.', {
  unveil: (g, c) => {
    g.gather(c.owner, 2);
    // Only ever one, even if several are just as strong. It has gathered like the one it's copied from, so it can move next hour too.
    const h = g.pick(g.strongest(theHunts(g, c.owner)));
    if (h) scatter(g, c, [Object.assign(g.copyOf(h, c.owner), { mark: h.mark })]);
  },
});

// ---- Candlelight: more candles than the hour allows, and cards nobody else can afford ------------------

card('night-vigil', 'Night Vigil', 2, 2, ['Candlelight', 'Nocturne'], '**Hour’s end:** If you didn’t spend all your candles this hour, you have +1 candle next hour.', {
  hour: (g, c) => { if (g.player(c.owner).candles > 0) g.candles(c.owner, 1); },
});
card('fire-thief', 'The Fire Thief', 2, 3, ['Candlelight'], '**Unveil:** You have +2 candles next hour. Your opponent has +1.', {
  unveil: (g, c) => { g.candles(c.owner, 2); g.candles(other(c.owner), 1); },
});
card('firebird', 'The Firebird', 2, 1, ['Candlelight'], '**Hour’s start:** +1 Power for each candle you have above the number of the hour.', {
  start: (g, c) => g.buff(c, Math.max(0, g.player(c.owner).purse - g.s.hour)),
});
card('night-market', 'Market by Candlelight', 4, 4, ['Candlelight', 'Echo'], '**Unveil:** +1 Power for each candle you began this hour with.', {
  unveil: (g, c) => g.buff(c, g.player(c.owner).purse),
});
card('mammon', 'Mammon', 4, 5, ['Candlelight', 'Solitude'], '**Unveil:** Burn the candles you have left. +3 Power for each.', {
  unveil: (g, c) => g.buff(c, 3 * burn(g, c)),
});
card('sun-chariot', 'Chariot of the Sun', 7, 18, ['Candlelight', 'Grand Works', 'Still Lifes'], 'Seven candles is a lot to ask. It knows.');
card('olympian', 'The Olympian', 8, 9, ['Candlelight', 'Grand Works', 'Fixtures'], '**On Display:** You have +5 Power in each other room.', {
  display: { room: (_, s, r) => (r !== s.room ? 5 : 0) },
});

// ---- Sketchbook: cards that care about Sketches -------------------------------------------------------

card('schoolboy', 'Boy with a Drawing', 1, 2, ['Sketchbook', 'Echo'], '**Unveil:** Add a random Sketch to your hand.', {
  unveil: (g, c) => { g.give(c.owner, g.pick(SKETCHES)!.id); },
});
card('rune-wanderer', 'The One-Eyed Wanderer', 2, 2, ['Sketchbook'], '**Hour’s start:** Add a random Rune to your hand.', {
  start: (g, c) => { g.give(c.owner, g.pick(RUNES)!); },
});
card('saint-luke', 'The Painter’s Sitting', 2, 1, ['Sketchbook'], 'After you play a Sketch, +2 Power.', {
  onAllyPlayed: (g, c, x) => { if (g.isSketch(x)) g.buff(c, 2); },
});
card('draughtsman', 'The Young Draughtsman', 3, 3, ['Sketchbook', 'Fixtures', 'Echo'], '**On Display:** Your first Sketch each hour happens twice.', { display: {} });
card('cup-enchantress', 'The Jealous Enchantress', 3, 3, ['Sketchbook'], '**Hour’s start:** Add a random Sketch to your hand, maybe one that only another card can bring. It costs nothing this hour.', {
  start: (g, c) => { const n = g.make(c.owner, g.pick(EVERY_SKETCH)!.id); n.free = g.turn; g.give(c.owner, n); },
});
card('print-collector', 'The Print Collector', 4, 2, ['Sketchbook', 'Fixtures'], '**On Display:** +2 Power for each Sketch you’ve played this game.', {
  display: { power: (g, s, t) => (t.uid === s.uid ? 2 * g.player(s.owner).stats.sketches : 0) },
});
card('royal-conjurer', 'The Royal Conjurer', 5, 6, ['Sketchbook', 'Echo'], '**Unveil:** Play your last 2 banished Sketches again, here.', {
  unveil: (g, c) => { for (const x of g.player(c.owner).banished.slice(-2)) g.sketchHere(c, x); },
});

// ---- Sketches: used once, take no space, then banished. One for every strategy --------------------------

sketch('scholars-vision', 'The Scholar’s Vision', 1, [], 'Repeat the last other Sketch you used, in this room. Then give your weakest card here +2 Power.', (g, c) => {
  const last = g.player(c.owner).banished.filter((x) => x.def !== 'scholars-vision').at(-1);
  if (last) { g.emit('sketch', { uid: c.uid, def: last.def }); CARDS[last.def].sketch!(g, c); }
  g.buffEach(g.one(g.weakest(mine(g, c))), 2);
});
sketch('strike-a-light', 'Study by Candlelight', 1, ['Candlelight'], 'You have +1 candle next hour.', (g, c) => g.candles(c.owner, 1));
sketch('call-the-hounds', 'The Hunter’s Vision', 1, ['Wild Hunt'], '**Gather 3.**', (g, c) => g.gather(c.owner, 3));
sketch('sleep-of-reason', 'The Sleep of Reason', 2, ['Blight'], 'Give each enemy card here −2 Power.', (g, c) => { for (const e of g.enemies(c)) g.buff(e, -2, c); });
sketch('way-of-flying', 'A Way of Flying', 1, ['Wayfarers'], 'Move your weakest card here to another random room and give it +3 Power.', (g, c) => {
  for (const a of g.one(g.weakest(mine(g, c)))) if (g.moveRandom(a)) g.buff(a, 3);
}, { shifts: true });
sketch('piece-of-turf', 'A Piece of Turf', 6, ['Crowd', 'Still Lifes'], 'Give your cards here +2 Power. This costs 2 less for each card with no abilities on the table, on either side.', (g, c) => g.buffEach(mine(g, c), 2), {
  costShift: (g) => -2 * g.table().filter((x) => g.def(x).plain).length,
});
sketch('lone-shell', 'The Lone Shell', 1, ['Solitude'], 'If you have exactly one card here, give it +5 Power.', (g, c) => { if (g.count(g.spot(c), c.owner) === 1) g.buff(mine(g, c)[0], 5); });
sketch('abduction', 'The Abduction', 4, ['Wardens'], 'Return the weakest enemy card here to its owner’s hand. It costs 1 more.', (g, c) => {
  for (const e of g.one(g.weakest(g.enemies(c)))) g.returnToHand(e, 1);
}, { shifts: true });
sketch('watching-eye', 'The Watching Eye', 2, ['Wardens'], 'Your opponent can’t play cards here next hour. Give your weakest card(s) here +3 Power.', (g, c) => {
  g.s.rooms[g.spot(c)].lock[other(c.owner)] = g.turn + 1; g.emit('room', { room: g.spot(c) });
  g.buffEach(g.weakest(mine(g, c)), 3);
});
sketch('last-sword', 'The Last Sword', 2, ['Embers', 'Blight'], 'Destroy your strongest card here. A random enemy card here loses as much Power as yours had.', (g, c) => {
  for (const a of g.one(g.strongest(mine(g, c)))) { const n = g.power(a); if (g.destroy(a, c) && n > 0) g.buff(g.pick(g.enemies(c)), -n, c); }
});
sketch('calavera', 'Calavera', 2, ['Embers', 'Revenants', 'Vanitas'], '**Exhume** a random card you’ve lost, here.', (g, c) => { g.exhume(g.pick(g.graves(c.owner)), g.spot(c)); }, {
  digs: true, outlook: (g, c, room) => (g.hasSpace(room, c.owner) ? heap(g, c) : { text: tr('No space to exhume a card here') }),
});
sketch('curtain-call', 'Curtain Call', 1, ['Encore'], 'Return your weakest card here to your hand with +2 Power.', (g, c) => {
  for (const a of g.one(g.weakest(mine(g, c)))) if (g.returnToHand(a)) g.buff(a, 2);
}, { shifts: true });
sketch('proportions', 'Study in Proportion', 2, ['Forgers'], 'A copy of your weakest card here arrives in another random room.', (g, c) => {
  scatter(g, c, g.one(g.weakest(mine(g, c))).map((a) => g.copyOf(a, c.owner)));
});
sketch('nemesis', 'Nemesis', 1, ['Gamblers'], 'Give a random card you have here 2 to 5 Power at random.', (g, c) => g.buff(g.pick(mine(g, c)), 2 + g.int(4)));
sketch('black-cat', 'The Black Cat', 1, ['Nocturne'], 'Trigger the Hour’s end abilities of your cards here.', (g, c) => { for (const a of mine(g, c)) g.tick(a); });
sketch('praying-hands', 'Study of Two Hands', 1, ['Meddlers'], 'You can use the Touch ability of a random card you have here again.', (g, c) => {
  const a = g.pick(mine(g, c).filter((x) => x.touched)); if (a) { a.touched = false; g.emit('ready', { uid: a.uid }); }
});
sketch('giant-crossbow', 'Plan for a Giant Crossbow', 1, ['Commissions'], 'Each Commission you have on the table moves 1 step closer.', (g, c) => { for (const a of g.table(c.owner)) g.advance(a); });
sketch('the-scream', 'The Scream', 2, ['Echo'], 'Repeat the Unveil ability of a random card you have here.', (g, c) => {
  const a = g.pick(mine(g, c).filter((x) => g.def(x).unveil)); if (a) g.trigger(a);
});
sketch('melencolia', 'Melencolia', 1, ['Patrons'], 'Give a random card in your hand +4 Power.', (g, c) => g.buff(g.pick(paintings(g, c)), 4));
sketch('cenotaph', 'The Great Sphere', 1, ['Grand Works'], 'The leftmost card in your hand gains +2 Power and costs 1 less.', (g, c) => { const [x] = hand(g, c); g.buff(x, 2); g.recost(x, -1); });
sketch('point-of-view', 'Point of View', 2, ['Fixtures', 'Forgers'], 'A random card you have here without **On Display** gets the text of a random card you have here with it, instead of its own.', (g, c) => {
  const [from, to] = [true, false].map((x) => g.pick(mine(g, c).filter((a) => isDisplay(g, a) === x)));
  if (from && to) g.learn(to, g.acts(from), false);
}, {
  outlook: (g, c, room) => {
    if (room < 0) return undefined;
    const here = soon(g, c, room).at(room, c.owner), shown = here.filter((a) => isDisplay(g, a)).length;
    return shown && shown < here.length ? { text: tr('There’s a text to copy here, and a card to give it to'), good: true } : { text: shown ? tr('Needs a card here without On Display') : tr('Needs a card here with On Display') };
  },
});
sketch('stone-hercules', 'The Stone Hero', 1, ['Still Lifes'], 'Turn your weakest card here to stone. It loses its abilities and gains +4 Power.', (g, c) => {
  for (const a of g.one(g.weakest(mine(g, c)))) { g.petrify(a); g.buff(a, 4); }
});

// ---- Creatures and legends, for every strategy ---------------------------------------------------------

card('phoenix', 'The Phoenix', 2, 4, ['Embers'], 'When this is destroyed, **Exhume** it in a random room. It gains +3 Power.', {
  onDestroyed: (g, c) => { if (rise(g, c)) g.buff(c, 3); },
});
card('hydra', 'The Hydra', 3, 4, ['Embers', 'Crowd'], 'When this is destroyed, two copies of it arrive in random rooms. They keep its Power changes.', {
  onDestroyed: (g, c) => {
    for (let i = 0; i < 2; i++) { const r = g.pick([0, 1, 2].filter((x) => g.hasSpace(x, c.owner))); if (r !== undefined) g.arrive(c.owner, g.copyOf(c, c.owner), r); }
  },
});
card('broken-pitcher', 'The Broken Pitcher', 2, 6, ['Duels'], '**Unveil:** Your opponent draws a card.', {
  unveil: (g, c) => { g.draw(other(c.owner)); },
});
card('ragpicker', 'The Ragpicker', 2, 3, ['Vanitas', 'Forgers'], '**Unveil:** Discard your lowest-Cost card. If you did, add a random card that costs 1 more than it to your hand.', {
  unveil: (g, c) => { for (const x of discardAll(g, cheapest(g, c))) g.give(c.owner, g.pick(STRAYS.filter((d) => d.cost === Math.min(6, g.price(x) + 1)))!.id); },
});
card('miser', 'The Miser', 3, 5, ['Vanitas', 'Meddlers', 'Candlelight'], '**Touch:** Discard your lowest-Cost card. If you did, you have +2 candles next hour.', {
  touch: (g, c) => { const n = discardAll(g, cheapest(g, c)).length; if (n) g.candles(c.owner, 2 * n); },
});
card('vulcan', 'Vulcan', 2, 3, ['Embers', 'Patrons'], '**Unveil:** Destroy your weakest other card here. If you did, cards in your hand gain +1 Power.', {
  unveil: (g, c) => { const n = destroyAll(g, g.one(g.weakest(g.allies(c))), c).length; g.buffEach(paintings(g, c), n); },
});
card('hungry-lion', 'The Hungry Lion', 4, 4, ['Embers', 'Solitude'], '**Unveil:** Destroy your other cards here and gain all their Power.', {
  unveil: (g, c) => devour(g, c, g.allies(c)),
});
card('david', 'David', 3, 2, ['Embers', 'Solitude'], '**Unveil:** Destroy your highest-Cost other card here and gain its Power.', {
  unveil: (g, c) => devour(g, c, g.one(g.most(g.allies(c), (x) => g.price(x)))),
});
card('ogre', 'The Ogre', 3, 5, ['Embers', 'Wardens'], '**Unveil:** Destroy every other 1-Cost card here, on both sides.', {
  unveil: (g, c) => { for (const x of [...g.allies(c), ...g.enemies(c)]) if (g.price(x) === 1) g.destroy(x, c); },
});
card('sardanapalus', 'Sardanapalus', 4, 6, ['Embers', 'Echo'], '**Unveil:** Destroy all your other cards that do something when they’re destroyed, in every room.', {
  unveil: (g, c) => { for (const x of g.table(c.owner)) if (x.uid !== c.uid && (g.def(x).onDestroyed || g.def(x).slips || (g.has(x, 'insured') && !x.claimed))) g.destroy(x, c); },
});
sketch('reaper', 'The Reaper', 1, ['Embers', 'Crowd'], 'A 3-Power Skeleton arrives here.', (g, c) => { g.arrive(c.owner, 'skeleton', g.spot(c)); }, {
  outlook: (g, c, room) => (room < 0 || g.hasSpace(room, c.owner) ? undefined : { text: tr('No space for a Skeleton here') }),
});
card('falling-icarus', 'The Fall of Icarus', 3, 9, ['Vanitas'], '**Unveil:** Discard your highest-Cost card.', {
  unveil: (g, c) => { discardAll(g, dearest(g, c)); },
});
card('ship-of-fools', 'Ship of Fools', 4, 5, ['Vanitas', 'Nocturne'], '**Hour’s end:** Discard a random card. If you did, +3 Power.', {
  hour: (g, c) => { if (g.discard(g.pick(hand(g, c)))) g.buff(c, 3); },
});
card('centaur-forge', 'Centaur at the Forge', 3, 4, ['Wayfarers'], 'Whenever another of your cards moves, it gains +1 Power.', { onAllyMoved: (g, _, x) => g.buff(x, 1) });
card('flying-dutchman', 'The Flying Dutchman', 4, 7, ['Wayfarers', 'Nocturne'], '**Hour’s end:** Sails to the room where you’re furthest behind.', {
  hour: (g, c) => {
    const to = g.behind(c.owner, [0, 1, 2].filter((r) => r === g.spot(c) || g.hasSpace(r, c.owner)))!;
    if (to !== c.room) g.move(c, to);
  },
});
card('sphinx', 'The Riddling Sphinx', 4, 7, ['Fixtures', 'Solitude'], '**On Display:** +5 Power while both sides have the same number of cards here.', {
  display: { power: (g, s, t) => (t.uid === s.uid && g.count(s.room, 0) === g.count(s.room, 1) ? 5 : 0) },
});
card('fairy-court', 'Midsummer Court', 3, 6, ['Forgers', 'Echo'], '**Unveil:** The cards in your hand turn into random cards from your opponent’s starting deck. They cost 1 less.', {
  unveil: (g, c) => {
    const ids = g.shuffle(startOf(g, other(c.owner)));
    hand(g, c).slice().forEach((x, i) => { g.transform(x, ids[i % ids.length]); g.recost(x, -1); });
  },
});
card('old-troll', 'The Forest Troll', 3, 3, ['Crowd', 'Echo'], '**Unveil:** +1 Power for each other card you have on the table.', { unveil: (g, c) => g.buff(c, g.crowd(c.owner) - (c.room < 0 ? 0 : 1)) });
card('valkyrie', 'The Valkyrie', 2, 3, ['Crowd', 'Encore', 'Sketchbook'], 'After you play another card here, +1 Power.', {
  onAllyPlayed: (g, c, _, room) => { if (room === c.room) g.buff(c, 1); },
});
card('echo-nymph', 'The Nymph Echo', 3, 5, ['Encore', 'Fixtures'], '**On Display:** Your cards that have been back to your hand have +2 Power.', {
  display: { power: (_, s, t) => (t.owner === s.owner && t.returns > 0 ? 2 : 0) },
});
card('wisp', 'Will-o’-the-Wisp', 1, 2, ['Encore'], '**Hour’s start:** Returns to your hand with +1 Power.', { start: (g, c) => { if (g.returnToHand(c)) g.buff(c, 1); } });
card('hesperides', 'Keepers of the Apples', 3, 5, ['Patrons', 'Nocturne'], '**Hour’s end:** Give every card in your hand with less Power than this +1 Power.', {
  hour: (g, c) => { const n = g.power(c); for (const x of paintings(g, c)) if (g.raw(x) < n) g.buff(x, 1); },
});
card('flora', 'Flora', 3, 4, ['Patrons', 'Fixtures', 'Nocturne'], '**On Display:** Whenever another of your cards on the table gains Power, it gains 1 more.', { display: { grow: 1 } });
card('changeling', 'The Changeling', 2, 0, ['Pentimento', 'Nocturne', 'Forgers'], '**Hour’s end:** **Repaint** this. The new card has this ability instead of its own.', {
  hour: (g, c) => { g.repaint(c, false, 'changeling'); },
});
card('masked-lady', 'The Lady with the Mask', 3, 2, ['Fixtures', 'Forgers'], '**Unveil:** Becomes a copy of the last On Display card you played, but keeps its own Power.', {
  unveil: (g, c) => { const id = g.player(c.owner).lastDisplay; if (id && id !== c.def) g.transform(c, id, 'all'); },
});
card('nokken', 'The Water Spirit', 3, 4, ['Blight', 'Wardens', 'Sanguine'], '**Trap:** When your opponent plays a card here, **Drink 3** from it.', { trap: { on: 'play', when: visits, then: (g, c, x) => { g.drink(c, 3, x); } } });
card('thunder-god', 'The Thunder God', 5, 6, ['Blight', 'Echo'], '**Unveil:** Give each enemy card here −2 Power.', { unveil: (g, c) => { for (const e of g.enemies(c)) g.buff(e, -2, c); } });
card('carnival-crowd', 'Carnival Crowd', 6, 6, ['Crowd', 'Embers', 'Echo'], '**Unveil:** Fill your side of both other rooms with 2-Power Revellers.', {
  unveil: (g, c) => { for (const r of g.otherRooms(g.spot(c))) while (g.arrive(c.owner, 'reveller', r)); },
});
card('typhoeus', 'Typhoeus', 6, 10, ['Grand Works'], 'Costs 1 less for each card you have on the table that costs 4 or more.', {
  costShift: (g, c) => -g.table(c.owner).filter((x) => g.price(x) >= 4).length,
});
card('rocs-egg', 'The Roc’s Egg', 3, 4, ['Grand Works', 'Commissions'], '**Commission:** Play a card that costs 5 or more. **Reward:** Hatches into a 10-Power Roc that keeps its Power changes.', {
  commission: { goal: 1, count: (_, __, w) => (w.kind === 'play' && w.card!.cost >= 5 ? 1 : 0), reward: (g, c) => { g.transform(c, 'roc'); } },
});
card('minotaur', 'The Minotaur', 4, 10, ['Solitude', 'Embers'], '**Hour’s end:** Destroys your weakest other card here. If it did, +1 Power.', {
  hour: (g, c) => { for (const _ of destroyAll(g, g.one(g.weakest(g.allies(c))), c)) g.buff(c, 1); },
});
card('unicorn', 'The Captive Unicorn', 3, 4, ['Solitude', 'Nocturne'], '**Hour’s end:** +2 Power if this is your only card here.', { hour: (g, c) => { if (alone(g, c)) g.buff(c, 2); } });
card('night-witch', 'The Witch in the Mortar', 3, 3, ['Nocturne', 'Blight', 'Sanguine'], '**Hour’s end:** **Drink 1**.', { hour: (g, c) => { g.drink(c, 1); } });
card('orpheus', 'Orpheus', 4, 7, ['Echo', 'Crowd'], '**Unveil:** Repeat the Unveil abilities of your 1-Cost cards here.', { unveil: (g, c) => { for (const a of g.allies(c)) if (g.price(a) === 1) g.trigger(a); } });
card('golden-stairs', 'The Golden Stairs', 6, 6, ['Echo', 'Fixtures', 'Meddlers', 'Nocturne'],
  '**Unveil:** In each room, give +3 Power to one of your other cards with Unveil, one with On Display, one with Touch and one with Hour’s end.', {
    unveil: (g, c) => {
      for (const r of [0, 1, 2]) for (const k of ['unveil', 'display', 'touch', 'hour'] as const) g.buff(g.pick(g.at(r, c.owner).filter((x) => x.uid !== c.uid && g.def(x)[k])), 3);
    },
  });
/** What a card that grants wishes can do. The one who plays it picks one of them. */
export interface Wish { name: string; text: string; grant(g: Game, c: Card): void }
/** Your cards in the other rooms. */
const abroad = (g: Game, c: Card) => g.otherRooms(g.spot(c)).flatMap((r) => g.at(r, c.owner));
export const WISHES: Record<string, Wish> = {
  freedom: { name: 'Freedom', text: 'Your cards in the other rooms gain +3 Power. The Genie is destroyed.', grant: (g, c) => { g.buffEach(abroad(g, c), 3); g.destroy(c, c); } },
  might: { name: 'Might', text: 'Triple the Genie’s Power. Your cards in the other rooms lose 1 Power.', grant: (g, c) => { g.buff(c, 2 * Math.max(0, g.raw(c))); g.buffEach(abroad(g, c), -1, c); } },
  fortune: { name: 'Fortune', text: 'If you win this match, you win twice the florins. If you lose, you lose none.', grant: (g, c) => { g.player(c.owner).fortune = true; } },
};
card('genie', 'The Genie', 6, 6, ['Gamblers', 'Echo'], '**Unveil:** Grants your wish.', {
  wishes: Object.keys(WISHES),
  unveil: (g, c) => {
    // Nobody asks him anything when he turns up by himself, so then it's up to chance. A card that only repeats this grants the last wish again.
    const p = g.player(c.owner), him = g.acts(c) === 'genie', id = c.wish || (!him && p.wished) || g.pick(Object.keys(WISHES))!;
    if (him) c.wish = id;
    p.wished = id;
    g.emit('wish', { uid: c.uid, def: id });
    WISHES[id].grant(g, c);
  },
});
card('ace-up-sleeve', 'Ace up the Sleeve', 2, 5, ['Gamblers', 'Fixtures', 'Golden Ratio', 'Duels'], '**On Display:** You win ties, in rooms and in duels.', { display: { ties: true } });
card('cerberus', 'Cerberus', 3, 6, ['Wardens', 'Fixtures'], '**On Display:** Your opponent’s Sketches do nothing.', { display: {} });
card('pandora', 'Pandora', 4, 5, ['Gamblers', 'Sketchbook', 'Echo'], '**Unveil:** Your cards can’t be destroyed this hour. Play 3 random Sketches here.', {
  unveil: (g, c) => { g.shelter(c); for (let i = 0; i < 3; i++) g.sketchHere(c, g.pick(SKETCHES)!.id); },
});
card('galatea', 'Galatea', 3, 3, ['Meddlers', 'Echo'], '**Touch:** Use the Touch abilities of your other cards here without spending them.', {
  touch: (g, c) => { for (const a of g.allies(c)) if (!g.touching(a)) g.borrowTouch(a); },
});
card('hercules', 'The Labours', 4, 4, ['Commissions', 'Grand Works'], '**Commission:** Play cards with 3 different Costs. **Reward:** +10 Power.', {
  commission: {
    goal: 3,
    count: (_, c, w) => { const bit = 1 << (w.card?.cost ?? 0); if (w.kind !== 'play' || c.mark & bit) return 0; c.mark |= bit; return 1; },
    reward: (g, c) => g.buff(c, 10),
  },
});
card('penelope', 'Penelope at the Loom', 1, 3, ['Forgers', 'Echo'], '**Unveil:** Add a random 2-Cost card to your hand.', { unveil: (g, c) => { g.give(c.owner, g.pick(g.ofCost(2))!); } });

const theHunts = (g: Game, side: Side) => [...g.player(side).hand, ...g.table(side)].filter((x) => x.def === 'wild-hunt');

// ---- Tokens ---------------------------------------------------------------------------------------

// ---- Pentimento: paint a card over, and a costlier one looks out ------------------------------------------

card('caterpillar', 'Merian’s Caterpillar', 1, 1, ['Pentimento'], '**Hour’s start:** **Repaint** this twice.', { start: (g, c) => { g.repaint(c); g.repaint(c); } });
card('daphne', 'Daphne', 2, 4, ['Pentimento', 'Embers'], 'If this would be destroyed, **Repaint** it instead.', { slips: true });
card('fox-wife', 'The Fox Wife', 2, 3, ['Pentimento', 'Echo'], '**Unveil:** **Repaint** the lowest-Cost card in your hand. It still costs the same.', {
  unveil: (g, c) => { for (const x of g.one(g.least(paintings(g, c), (a) => g.costOf(a)))) g.repaint(x, true); },
});
card('ovid', 'Ovid among the Scythians', 3, 4, ['Pentimento', 'Fixtures'], '**On Display:** Your cards that have been repainted have +2 Power.', {
  display: { power: (_, s, t) => (t.owner === s.owner && t.repaints ? 2 : 0) },
});
card('proteus', 'Proteus', 3, 4, ['Pentimento', 'Crowd'], 'After you play another card here, **Repaint** it.', {
  onAllyPlayed: (g, c, played, room) => { if (room === c.room && played.room === room) g.repaint(played); },
});
card('puck', 'Puck', 4, 5, ['Pentimento', 'Nocturne'], '**Hour’s end:** **Repaint** your weakest other card here.', {
  hour: (g, c) => { for (const a of g.one(g.weakest(g.allies(c)))) if (a.room === g.spot(c)) g.repaint(a); },
});
card('medea', 'Medea', 5, 6, ['Pentimento', 'Echo', 'Crowd'], '**Unveil:** **Repaint** your other cards here and give them +1 Power.', { unveil: (g, c) => { for (const a of g.allies(c)) if (a.room === g.spot(c)) { g.repaint(a); g.buff(a, 1); } } });
card('white-bull', 'The White Bull', 5, 5, ['Pentimento', 'Fixtures'], '**On Display:** +2 Power for each time your cards have been repainted this game.', {
  display: { power: (g, s, t) => (t.uid === s.uid ? 2 * g.player(s.owner).stats.repaints : 0) },
});
sketch('second-thoughts', 'Second Thoughts', 1, ['Pentimento'], '**Repaint** your weakest card(s) here.', (g, c) => { for (const a of g.weakest(mine(g, c))) if (a.room === g.spot(c)) g.repaint(a); });

// ---- Silence, dreams and tarot ---------------------------------------------------------------------------

card('silence', 'Silence', 1, 4, ['Still Lifes', 'Solitude'], '**Unveil:** The next card you play loses its abilities.', {
  hushes: true,
  unveil: (g, c) => g.vow(c, 'stone'),
});
card('night-and-sleep', 'Night and Sleep', 3, 3, ['Pentimento', 'Forgers'], '**Unveil:** Each card in your hand swaps its abilities for those of a random card with the same Cost.', {
  unveil: (g, c) => { for (const x of paintings(g, c)) g.dream(x); },
});

/** What a tarot card does for the next card you play: Power it gives that card before its Unveil, and the rest once everything about playing it has happened. */
export interface Arcanum { name: string; text: string; power?: number; cast?(g: Game, side: Side, played: Card, room: number): void }
/** The tarot cards a reader can show. */
export const ARCANA: Record<string, Arcanum> = {
  magician: { name: 'The Magician', text: 'After you play your next card, trigger its Unveil again.', cast: (g, _, p) => g.trigger(p, true) },
  chariot: { name: 'The Chariot', text: 'The next card you play gains +3 Power. After its Unveil, it moves to another random room.', power: 3, cast: (g, _, p) => { if (p.room >= 0) g.moveRandom(p); } },
  justice: { name: 'Justice', text: 'After you play your next card, give the strongest enemy card there −4 Power.', cast: (g, side, p, room) => g.buffEach(g.one(g.strongest(g.at(room, other(side)))), -4, p) },
  wheel: { name: 'The Wheel of Fortune', text: 'After you play your next card, **Repaint** it.', cast: (g, _, p) => { g.repaint(p); } },
  strength: { name: 'Strength', text: 'The next card you play gains +4 Power, before its Unveil.', power: 4 },
  hanged: { name: 'The Hanged Man', text: 'After you play your next card, return it to your hand. It costs 2 less.', cast: (g, _, p) => { g.returnToHand(p, -2); } },
  death: { name: 'Death', text: 'After you play your next card, destroy it. You have +3 candles next hour.', cast: (g, side, p) => { g.destroy(p); g.candles(side, 3); } },
  moon: { name: 'The Moon', text: 'After you play your next card, add a copy of it to your hand.', cast: (g, side, p) => { g.give(side, g.copyOf(p, side)); } },
};
card('card-reader', 'The Card Reader', 1, 2, ['Echo', 'Pentimento', 'Encore'], 'Shows a different tarot card every hour while in your hand. **Unveil:** That tarot card comes true for the next card you play.', {
  tarot: true,
  // Another card repeating this Unveil has no tarot card of its own, so it reads the same one again.
  unveil: (g, c) => { const omen = c.omens.split(' ')[0] || g.player(c.owner).read; if (omen) g.vow(c, omen); },
});

// ---- Late arrivals: cards from the deck and the hand, rubble, borrowed abilities and rooms that change ----------

/** Cards still in the deck that could hang on a wall. */
const spare = (g: Game, c: Card) => g.player(c.owner).deck.filter((x) => !g.isSketch(x));
const costing = (min: number, max = min) => STRAYS.filter((d) => d.cost >= min && d.cost <= max).map((d) => d.id);

card('stonebreaker', 'The Stonebreaker', 1, 2, ['Blight'], '**Unveil:** Shuffle a Rubble into your opponent’s deck.', {
  unveil: (g, c) => { g.stow(other(c.owner), 'rubble'); },
});
card('koschei', 'Koschei the Deathless', 1, 2, ['Embers'], 'When this is destroyed, it returns to your hand with double its Power.', {
  onDestroyed: (g, c) => { if (g.give(c.owner, c)) g.buff(c, Math.max(0, g.raw(c))); },
});
card('polyphemus', 'Polyphemus', 2, 4, ['Embers'], '**Unveil:** Destroy your other cards here. +2 Power for each.', {
  unveil: (g, c) => { for (const a of g.allies(c)) if (g.destroy(a, c)) g.buff(c, 2); },
});
card('picture-dealer', 'The Picture Dealer', 2, 3, ['Blight'], '**Unveil:** Put two Unsold Canvases in your opponent’s hand.', {
  unveil: (g, c) => { for (let i = 0; i < 2; i++) g.give(other(c.owner), 'unsold-canvas'); },
});
card('morgan-le-fay', 'Morgan le Fay', 2, 5, ['Wardens', 'Echo'], '**Unveil:** Turn this room into a different one, at random.', { unveil: (g, c) => g.redecorate(g.spot(c)) });
card('unknown-woman', 'The Unknown Woman', 2, 3, ['Forgers', 'Grand Works'], '**Unveil:** Add a random 6-Cost card to your hand. It costs 2 less.', {
  unveil: (g, c) => { const x = g.make(c.owner, g.pick(costing(6))!); x.costMod = -2; g.give(c.owner, x); },
});
card('standard-bearer', 'The Standard-Bearer', 2, 3, ['Forgers', 'Commissions', 'Grand Works'],
  '**Unveil:** Add a random card that costs 4, 5 or 6 to your hand. **Commission:** Be winning this room at the end of 2 hours. **Reward:** That card costs 4 less.', {
    unveil: (g, c) => { const x = g.give(c.owner, g.pick(costing(4, 6))!); if (x) c.mark = x.uid; },
    commission: {
      goal: 2, count: (g, c, w) => (w.kind === 'hour' && g.winning(c.room) === c.owner ? 1 : 0),
      reward: (g, c) => g.recost(hand(g, c).find((x) => x.uid === c.mark), -4),
    },
  });
card('merchant', 'The Merchant of Danzig', 2, 3, ['Forgers', 'Fixtures', 'Candlelight'], '**On Display:** Cards in your hand that didn’t start in your deck cost 1 less, down to 1.', {
  display: { cost: (_, __, t) => (t.created ? -1 : 0) },
});
card('three-fates', 'The Three Fates', 3, 4, ['Echo', 'Crowd'], '**Unveil:** Give your other cards on the table that cost 3 +2 Power.', {
  unveil: (g, c) => { for (const a of g.table(c.owner)) if (a.uid !== c.uid && g.price(a) === 3) g.buff(a, 2); },
});
card('lightning-catcher', 'The Lightning Catcher', 3, 3, ['Candlelight', 'Grand Works', 'Fixtures'], '**Unveil:** You have +2 candles every hour for the rest of the game. **On Display:** You can only play one card each hour.', {
  display: {},
  unveil: (g, c) => { g.player(c.owner).bonus += 2; g.emit('candles', { side: c.owner, n: 2, when: 'always' }); },
});
card('tax-gatherers', 'The Tax Gatherers', 3, 6, ['Candlelight', 'Wardens', 'Grand Works'], '**Unveil:** Next hour, every card in both players’ hands costs 4.', {
  unveil: (g) => { for (const p of g.s.players) p.flatHour = g.turn + 1; },
});
card('samson', 'Samson', 3, 5, ['Blight', 'Wardens'], '**Unveil:** Rubble falls on both sides of each other room.', {
  unveil: (g, c) => { for (const r of g.otherRooms(g.spot(c))) for (const side of [other(c.owner), c.owner]) g.arrive(side, 'rubble', r); },
});
card('anubis', 'Anubis', 3, 5, ['Wardens', 'Blight', 'Echo'], '**Unveil:** Weigh every other card here, on both sides. Each goes back to the Power printed on it.', {
  unveil: (g, c) => { for (const x of [...g.enemies(c), ...g.allies(c)]) g.buff(x, printedOn(x)[1] - g.raw(x), c); },
});
card('tanuki', 'The Tanuki', 3, 1, ['Forgers', 'Echo'], '**Unveil:** Becomes a copy of a random card in your opponent’s hand, and uses its Unveil.', {
  unveil: (g, c) => {
    const x = g.pick(g.player(other(c.owner)).hand.filter((h) => !g.isSketch(h) && h.def !== c.def));
    if (x) { g.pose(c, g.guess(x)); } else g.emit('resist', { uid: c.uid });
  },
});
card('rokurokubi', 'The Rokurokubi', 3, 2, ['Fixtures', 'Crowd'], '**On Display:** You have +3 Power in each room next to this one.', {
  display: { room: (_, s, r) => (Math.abs(s.room - r) === 1 ? 3 : 0) },
});
card('prizefighter', 'The Prizefighter', 3, 8, ['Duels', 'Wardens'], '**Unveil:** A random card from your opponent’s deck steps out on their side here, and they **duel**. If this wins, destroy it.', {
  unveil: (g, c) => {
    const x = g.pick(g.player(other(c.owner)).deck.filter((d) => !g.isSketch(d))), foe = x && g.arrive(other(c.owner), x, g.spot(c));
    if (!foe || foe.room < 0) return;
    if (g.duel(c, foe) > 0) g.destroy(foe, c);
  },
});
card('pied-piper', 'The Pied Piper', 4, 2, ['Echo', 'Grand Works'], '**Unveil:** A random card from your deck follows him here.', {
  unveil: (g, c) => { const x = g.pick(spare(g, c)); if (x) g.arrive(c.owner, x, g.spot(c)); },
});
card('sleeping-king', 'Arthur Asleep', 4, 7, ['Commissions', 'Crowd'], '**Commission:** Have two cards in every room. **Reward:** Wakes as King Arthur, who swaps your weakest other card for a random one from your deck.', {
  commission: {
    goal: 6,
    // It keeps count of the places you've filled right now, so losing a card sets it back.
    count: (g, c) => [0, 1, 2].reduce((n, r) => n + Math.min(2, g.count(r, c.owner)), 0) + c.pushed - c.progress,
    reward: (g, c) => g.pose(c, 'king-arthur'),
  },
});
card('ruin-gazer', 'The Ruin Gazer', 4, 1, ['Blight', 'Fixtures'], '**On Display:** +2 Power for each card left in your opponent’s deck.', {
  display: { power: (g, s, t) => (t.uid === s.uid ? 2 * g.player(other(s.owner)).deck.length : 0) },
});
card('sisyphus', 'Sisyphus', 4, 7, ['Blight'], '**Unveil:** Shuffle two Rubbles into your opponent’s deck.', {
  unveil: (g, c) => { for (let i = 0; i < 2; i++) g.stow(other(c.owner), 'rubble'); },
});
card('monkey-painter', 'The Monkey Painter', 4, 4, ['Fixtures', 'Forgers'], '**On Display:** Has the On Display abilities of every enemy card.', { display: { apes: true } });
card('apprentice', 'The Sorcerer’s Apprentice', 4, 6, ['Echo', 'Pentimento'], '**Unveil:** Learns the abilities of the next card in your deck that has any, and uses its Unveil.', {
  unveil: (g, c) => {
    const x = spare(g, c).find((d) => !g.def(d).plain && !g.def(d).brings && !g.def(d).onDrawn && g.acts(d) !== 'apprentice');
    if (x) g.learn(c, g.acts(x)); else g.emit('resist', { uid: c.uid });
  },
});
card('neptune', 'Neptune', 5, 6, ['Echo', 'Grand Works'], '**Unveil:** The tide carries a random card from your hand to here.', {
  unveil: (g, c) => { const x = g.pick(paintings(g, c)); if (x) g.arrive(c.owner, x, g.spot(c)); },
});
card('fairy-godmother', 'The Fairy Godmother', 5, 7, ['Echo', 'Grand Works'], '**Unveil:** Swap the last other card you played for a random one from your deck that costs more.', {
  unveil: (g, c) => {
    const old = g.table(c.owner).find((x) => x.uid === g.player(c.owner).last && x.uid !== c.uid), by = old && g.pick(spare(g, c).filter((x) => x.cost > old.cost));
    if (old && by) g.replace(old, by); else g.emit('resist', { uid: c.uid });
  },
});
card('noah', 'Noah’s Ark', 5, 6, ['Forgers', 'Nocturne'], '**Hour’s end:** A random card in your hand that didn’t start in your deck comes aboard here.', {
  hour: (g, c) => { const x = g.pick(paintings(g, c).filter((h) => h.created)); if (x) g.arrive(c.owner, x, g.spot(c)); },
});
card('sun-king', 'The Sun King', 5, 0, ['Fixtures', 'Solitude', 'Grand Works'], '**On Display:** Your total Power here is doubled.', { display: { times: (_, s, r) => (s.room === r ? 2 : 1) } });
card('hope', 'Hope', 4, 4, ['Fixtures', 'Candlelight'], '**On Display:** Cards in your hand cost 1 less, down to 1.', { display: { cost: () => -1 } });
card('grand-gallery', 'The Grand Gallery', 6, 8, ['Fixtures', 'Grand Works'], '**On Display:** Your other On Display abilities here count twice.', { display: {} });
card('king-solomon', 'King Solomon', 6, 0, ['Embers', 'Forgers', 'Echo'], '**Unveil:** Destroy a random other card you have here. A copy of it arrives in each other room.', {
  unveil: (g, c) => {
    const a = g.pick(g.allies(c)), as = a && { ...a };
    if (as && g.destroy(a, c)) for (const r of g.otherRooms(g.spot(c))) if (g.hasSpace(r, c.owner)) g.arrive(c.owner, g.copyOf(as, c.owner), r);
  },
});
card('angel-of-death', 'The Angel of Death', 8, 14, ['Embers', 'Grand Works'], 'Costs 1 less for each card destroyed this game, on either side.', {
  costShift: (g) => -(g.s.players[0].stats.destroyed + g.s.players[1].stats.destroyed),
});
token('rubble', 'Rubble', 1, 0, 'Somebody will have to sweep that up.');
token('unsold-canvas', 'Unsold Canvas', 2, 2, 'It has faced the wall for years.');
token('king-arthur', 'King Arthur', 4, 9, '**Unveil:** Swap your weakest other card on the table for a random one from your deck.', {
  unveil: (g, c) => {
    const old = g.one(g.weakest(g.table(c.owner).filter((x) => x.uid !== c.uid))), fresh = spare(g, c);
    if (!old.length || !fresh.length) g.emit('resist', { uid: c.uid });
    for (const x of old) { const by = g.pick(fresh.filter((d) => g.player(c.owner).deck.includes(d))); if (by && x.room >= 0) g.replace(x, by); }
  },
});

// ---- Heirs, copies and what the sand leaves behind ---------------------------------------------------------

card('four-seasons', 'The Four Seasons', 2, 2, ['Grand Works', 'Candlelight', 'Fixtures'], '**On Display:** 4-Cost cards in your hand cost 1 less.', {
  display: { cost: (_, __, t) => (t.cost === 4 ? -1 : 0) },
});
card('gilder', 'The Gilder', 2, 3, ['Grand Works', 'Patrons'], 'When you play a card that costs 4 or more, it gains +1 Power and a random card in your hand costs 1 less.', {
  onAllyPlayed: (g, c, x) => {
    if (g.isSketch(x) || g.price(x) < 4) return;
    g.buff(x, 1);
    // One that already costs nothing has no use for it.
    g.recost(g.pick(hand(g, c).filter((h) => g.costOf(h) > 0)), -1);
  },
});
card('saint-florian', 'Saint Florian', 2, 4, ['Wardens', 'Fixtures'], '**On Display:** Cards here can’t be destroyed, on either side.', { display: {} });
card('magpie', 'The Magpie', 2, 3, ['Forgers', 'Encore', 'Sketchbook'], 'Whenever a card joins your hand from anywhere but your deck, +1 Power.', { onAllyGiven: (g, c) => g.buff(c, 1) });
card('elijah', 'Elijah’s Chariot', 3, 5, ['Embers', 'Grand Works'], 'When this is destroyed, a random 4-Cost card from your hand or deck takes its place.', {
  onDestroyed: (g, c, room) => {
    const p = g.player(c.owner), x = g.pick([...p.hand, ...p.deck].filter((d) => d.cost === 4 && !g.isSketch(d)));
    if (x) g.arrive(c.owner, x, room);
  },
});
card('alcestis', 'The Rescue of Alcestis', 4, 5, ['Embers', 'Vanitas', 'Echo'], '**Unveil:** **Exhume** your strongest lost 3-Cost card, here.', {
  digs: true, outlook: (g, c) => (c.revealed ? undefined : grave(best(g, c, (x) => x.cost === 3))),
  unveil: (g, c) => { g.exhume(g.one(best(g, c, (d) => d.cost === 3))[0], g.spot(c)); },
});
card('whistlers-mother', 'Whistler’s Mother', 4, 2, ['Forgers', 'Patrons', 'Echo'], '**Unveil:** The leftmost card in your hand gains +2 Power and costs 1 less. Then add a copy of it to your hand.', {
  unveil: (g, c) => {
    const x = hand(g, c)[0];
    if (!x) return;
    g.buff(x, 2);
    g.recost(x, -1);
    g.give(c.owner, g.copyOf(x, c.owner));
  },
});
card('mona-lisa', 'Mona Lisa', 4, 5, ['Crowd', 'Blight', 'Fixtures'], '**On Display:** Everyone is here to see her. +1 Power for each other card here, on both sides.', {
  display: { power: (g, s, t) => (t.uid === s.uid ? company(g, s, true) : 0) },
});
sketch('simoom', 'The Simoom', 2, ['Crowd', 'Blight'], 'Add two Rubbles to your hand. They have +2 Power, and 1 more for each card you have here.', (g, c) => {
  for (let i = 0, n = g.count(g.spot(c), c.owner) + 2; i < 2; i++) { const x = g.make(c.owner, 'rubble'); g.imbue(x, n); g.give(c.owner, x); }
});
card('king-of-kings', 'King of Kings', 5, 7, ['Blight', 'Crowd', 'Fixtures'], '**On Display:** Your Rubble has +3 Power, and your opponent’s has −1.', {
  display: { power: (_, s, t) => (t.def !== 'rubble' ? 0 : t.owner === s.owner ? 3 : -1) },
});

// ---- Caprichos: the Spanish masters, who bend a card until its Cost and Power trade places -------------------

sketch('upside-down', 'The World Upside Down', 1, ['Caprichos'], '**Distort** your weakest card(s) here.', (g, c) => { for (const a of g.weakest(mine(g, c))) g.distort(a, c); });
card('boy-in-red', 'The Boy in Red', 2, 3, ['Caprichos', 'Fixtures'], '**On Display:** +1 Power for each time your cards have been **Distorted** this game.', {
  display: { power: (g, s, t) => (t.uid === s.uid ? g.player(s.owner).stats.distorts : 0) },
});
card('blind-guitarist', 'The Blind Guitarist', 2, 2, ['Caprichos', 'Echo'], '**Unveil:** **Distort** the weakest card in your hand.', {
  unveil: (g, c) => { for (const x of g.one(g.weakest(paintings(g, c)))) g.distort(x, c); },
});
card('bewitched-man', 'The Bewitched Man', 1, -3, ['Caprichos', 'Embers', 'Echo'], '**Unveil:** Add a 6-Power Lamp Demon to your hand.', { unveil: (g, c) => { g.give(c.owner, 'lamp-demon'); } });
card('straw-manikin', 'The Straw Manikin', 2, 7, ['Caprichos', 'Nocturne'], '**Hour’s end:** **Distort** this.', { hour: (g, c) => { g.distort(c, c); } });
card('white-duchess', 'The White Duchess', 3, 3, ['Caprichos', 'Wardens', 'Blight'], '**Unveil:** **Distort** the strongest enemy card here.', {
  unveil: (g, c) => { for (const e of g.one(g.strongest(g.enemies(c)))) g.distort(e, c); },
});
card('picasso', 'Portrait of Picasso', 3, 2, ['Caprichos', 'Fixtures'], '**On Display:** Your **Distorted** cards have +2 Power.', {
  display: { power: (_, s, t) => (t.owner === s.owner && t.distorts ? 2 : 0) },
});
card('fifth-seal', 'The Fifth Seal', 3, 2, ['Caprichos'], 'Whenever you draw a card, **Distort** it.', { onAllyDrawn: (g, c, x) => { g.distort(x, c); } });
card('burial-of-the-sardine', 'The Burial of the Sardine', 4, 1, ['Caprichos', 'Echo'], '**Unveil:** **Distort** every card in your hand that would gain Power from it.', {
  unveil: (g, c) => { for (const x of paintings(g, c)) if (g.gain(x) > 0) g.distort(x, c); },
});
card('saturn', 'Saturn', 4, 2, ['Caprichos', 'Embers'], '**Unveil:** Destroy the last other card you played here. Gain its Cost or its Power, whichever is higher.', {
  unveil: (g, c) => { const x = g.latest(c), n = x ? Math.max(g.price(x), g.power(x)) : 0; if (g.destroy(x, c)) g.buff(c, n); },
});
card('women-at-the-window', 'Two Women at a Window', 5, 1, ['Caprichos', 'Patrons'], 'At the end of every hour, **Distort** this if it’s in your hand.', { handHour: (g, c) => { g.distort(c, c); } });
card('three-musicians', 'Three Musicians', 6, 5, ['Caprichos', 'Crowd', 'Forgers', 'Echo'], '**Unveil:** A copy of this arrives in each other room. The copies don’t bring more.', {
  unveil: (g, c) => { for (const r of g.otherRooms(g.spot(c))) if (g.hasSpace(r, c.owner)) g.arrive(c.owner, g.copyOf(c, c.owner), r); },
});
card('las-meninas', 'Las Meninas', 6, 3, ['Caprichos', 'Fixtures', 'Crowd'], '**On Display:** Your other cards on the table have +1 Power, or +2 if they’re **Distorted**.', {
  display: { power: (_, s, t) => (t.owner === s.owner && t.uid !== s.uid ? (t.distorts ? 2 : 1) : 0) },
});
card('figs-and-bread', 'Figs and Bread', 7, 1, ['Caprichos', 'Still Lifes'], 'Yesterday’s bread. It might look better the other way up.');

// ---- Duels: two cards compare Power, and the higher one wins ----------------------------------------------

/** Who this card would duel here, and how that stands. `less` is what the other card loses first. */
const facing = (g: Game, c: Card, room: number, less = 0, find = (t: Game, x: Card) => t.facing(x, room)) => {
  const d = g.def(c);
  if (room < 0 || (c.revealed && !d.hour && (!d.touch || c.touched))) return undefined;
  const t = soon(g, c, room), foe = find(t, t.find(c.uid)!);
  if (!foe) return { text: tr('Nobody to duel here yet') };
  const me = t.find(c.uid)!, a = t.might(me, foe), b = t.might(foe, me) - (t.champion(foe, me) || foe.ice !== undefined ? 0 : less);
  return { text: tr('Faces {card}, {a} against {b}', { card: CARDS[foe.def].name, a, b }), good: t.outdoes(c.owner, a, b) > 0, at: foe.uid };
};
/** How duels with everyone in a room would go, for a card that gains this much Power with each win. */
const gauntlet = (g: Game, c: Card, room: number, more: number, good = (wins: number, _: number) => wins > 0) => {
  if (room < 0 || c.revealed) return undefined;
  const t = soon(g, c, room), me = t.find(c.uid)!, foes = t.at(room, other(c.owner));
  let v = t.might(me), wins = 0;
  for (const foe of foes) { if (v > t.might(foe, me)) { wins++; v += more; } v += t.arms(c.owner); }
  return { text: foes.length ? trn(foes.length, 'Would win {wins} of {n} duel here', 'Would win {wins} of {n} duels here', { wins }) : tr('Nobody to duel here yet'), good: good(wins, foes.length) };
};
/** The strongest enemy cards on the table, in any room. */
const whale = (g: Game, c: Card) => { const foes = g.table(other(c.owner)); return foes.length ? g.strongest(foes) : []; };
/** This card and your others on the table, those of them that show this number, bonuses included. */
const showing = (g: Game, c: Card, n: number) => [...g.table(c.owner).filter((x) => x.uid !== c.uid), c].filter((x) => g.power(x) === n);
/** Double all of those. */
const doubles = (n: number): Partial<CardDef> => ({
  unveil: (g, c) => { for (const x of showing(g, c, n)) g.buff(x, n); },
  outlook: (g, c, room) => { if (c.revealed) return undefined; const t = soon(g, c, room), k = showing(t, t.find(c.uid)!, n).length; return { text: trn(k, 'Would double {n} card right now', 'Would double {n} cards right now'), good: k > 0 }; },
});
/** The enemy card opposite, if this one beats it. */
const beat = (g: Game, c: Card) => { const foe = g.facing(c); return foe && g.duel(c, foe) > 0 ? foe : undefined; };

card('second', 'The Second', 1, 0, ['Duels', 'Fixtures'], '**On Display:** Your cards have +1 Power for each **duel** they’ve been in this match, counting one that’s about to start.', {
  display: { duel: 1, power: (_, s, t) => (t.owner === s.owner ? t.fights : 0) },
});
sketch('fencing-book', 'The Fencing Book', 1, ['Duels'], 'Each of your cards here **duels** the enemy card opposite. Your winners gain +3 Power.', (g, c) => {
  for (const a of mine(g, c)) if (g.facing(a) && g.duel(a) > 0) g.buff(a, 3);
}, { outlook: (g, c, room) => {
  if (room < 0) return undefined;
  const t = soon(g, c, room), all = t.at(room, c.owner), wins = all.filter((a) => { const foe = t.facing(a); return foe && t.outdoes(a.owner, t.might(a, foe), t.might(foe, a)) > 0; }).length;
  return { text: tr('Would win here: {n} of {total}', { n: wins, total: all.length }), good: wins > 0 };
} });
card('antaeus', 'Antaeus', 2, 3, ['Duels'], '**Unveil:** **Duel** the enemy card opposite. Whenever this loses a duel, +3 Power.', {
  unveil: (g, c) => { g.duel(c); }, onDuel: (g, c, won) => { if (!won) g.buff(c, 3); }, outlook: facing,
});
card('cudgels', 'Fight with Cudgels', 2, 4, ['Duels', 'Blight'], '**Unveil:** This and the enemy card opposite both lose 3 Power, then they **duel**.', {
  unveil: (g, c) => { const foe = g.facing(c); if (!foe) return; g.buff(c, -3); g.buff(foe, -3, c); g.duel(c, foe); }, outlook: facing,
});
card('both-members', 'Both Members of This Club', 3, 4, ['Duels', 'Echo'], '**Unveil:** **Duel** the enemy card opposite. If this wins, +3 Power.', {
  unveil: (g, c) => { if (beat(g, c)) g.buff(c, 3); }, outlook: facing,
});
card('wrestlers', 'The Wrestlers', 3, 6, ['Duels', 'Wardens'], '**Trap:** When your opponent plays a card here, **duel** it. The loser is thrown into another random room.', {
  trap: { on: 'play', when: visits, then: (g, c, x) => { const n = g.duel(c, x); if (n) g.moveRandom(n > 0 ? x! : c); } }, shifts: true,
});
card('judith', 'Judith', 4, 7, ['Duels', 'Wardens'], '**Unveil:** **Duel** the enemy card opposite. If this wins, destroy it.', {
  unveil: (g, c) => { g.destroy(beat(g, c), c); }, outlook: facing,
});
card('jacob', 'Jacob and the Angel', 4, 5, ['Duels', 'Nocturne', 'Candlelight'], '**Hour’s end:** **Duel** the enemy card opposite. If this wins, you have +1 candle next hour.', {
  hour: (g, c) => { if (beat(g, c)) g.candles(c.owner, 1); }, outlook: facing,
});
card('horatii', 'Oath of the Horatii', 4, 4, ['Duels', 'Fixtures'], '**On Display:** +2 Power for each **duel** your cards have won this match.', {
  display: { power: (g, s, t) => (t.uid === s.uid ? 2 * g.player(s.owner).stats.duels : 0) }, outlook: (g, c) => { const n = g.player(c.owner).stats.duels; return c.revealed ? undefined : { text: trn(n, '{n} duel won so far', '{n} duels won so far'), good: n > 0 }; },
});
card('perseus', 'Perseus at the Wedding', 5, 7, ['Duels', 'Echo'], '**Unveil:** **Duel** every enemy card here, one after another. +2 Power for each win.', {
  unveil: (g, c) => { for (const foe of g.enemies(c)) if (foe.room >= 0 && g.duel(c, foe) > 0) g.buff(c, 2); }, outlook: (g, c, room) => gauntlet(g, c, room, 2),
});

// ---- Processions: spend every candle, every hour ------------------------------------------------------------

/** How many hours count so far, for a card that isn't on the table yet. */
const spent = (g: Game, c: Card) => { const n = g.player(c.owner).stats.full; return c.revealed ? undefined : { text: trn(n, 'Every candle spent in {n} hour so far', 'Every candle spent in {n} hours so far'), good: n > 0 }; };

/** The Costs the Magi bring something for. */
const GIFTS = [1, 2, 3, 4, 5];

card('mercury', 'Mercury', 1, 3, ['Procession'], 'This is always in your opening hand.', { opens: true });
card('postman', 'The Postman', 2, 4, ['Procession'], 'This is always the card you get in hour 2.', { due: 2 });
sketch('foxfires', 'Fox Fires', 1, ['Procession'], 'Burn the candles you have left. The last card you played here gains +1 Power, and 2 more for each candle.', (g, c) => {
  const n = burn(g, c);
  g.buff(g.latest(c), 1 + 2 * n);
}, { outlook: (g, c, room) => {
  const n = g.player(c.owner).candles - (c.room < 0 ? g.costOf(c) : 0), x = room < 0 ? undefined : last(g, c, room);
  return n < 0 || room < 0 ? undefined : x ? { text: tr('Would give {card} +{n}', { card: CARDS[x.def].name, n: 1 + 2 * n }), good: true } : { text: tr('You haven’t played a card here for it') };
} });
card('blind-leading', 'The Blind Leading the Blind', 2, 1, ['Procession', 'Nocturne'], '**Hour’s end:** +2 Power if you’ve spent every candle this hour.', {
  hour: (g, c) => { if (g.player(c.owner).fullHour === g.turn) g.buff(c, 2); },
});
card('derby', 'The Derby at Epsom', 3, 3, ['Procession', 'Fixtures'], '**On Display:** +1 Power for each hour in which you’ve spent every candle.', {
  display: { power: (g, s, t) => (t.uid === s.uid ? g.player(s.owner).stats.full : 0) }, thrift: true, outlook: spent,
});
card('tamamo', 'Tamamo-no-Mae', 4, 5, ['Procession', 'Candlelight'], '**Unveil:** If you’ve spent every candle in every hour so far, you have +2 candles every hour for the rest of the game.', {
  unveil: (g, c) => { if (!g.spotless(c.owner)) return; g.player(c.owner).bonus += 2; g.emit('candles', { side: c.owner, n: 2, when: 'always' }); },
  outlook: (g, c) => {
    if (c.revealed) return undefined;
    const missed = g.turn - 1 - g.player(c.owner).stats.full, left = g.player(c.owner).candles - (c.room < 0 ? g.costOf(c) : 0);
    return missed > 0 ? { text: tr('You’ve had candles left over, so its Unveil will do nothing') } : { text: left > 0 ? trn(left, 'Spend the other {n} candle too', 'Spend the other {n} candles too') : tr('Every candle spent so far'), good: left <= 0 };
  },
});
card('sudden-shower', 'Sudden Shower', 2, 3, ['Procession', 'Candlelight', 'Nocturne'], '**Hour’s end:** If you’ve spent every candle this hour, a random card in your hand costs 1 less.', {
  hour: (g, c) => { if (g.player(c.owner).fullHour === g.turn) g.recost(g.pick(hand(g, c).filter((h) => g.costOf(h) > 0)), -1); },
});
card('nihonbashi', 'Morning at Nihonbashi', 5, 3, ['Procession', 'Candlelight'], '**Hour’s start:** Gain Power equal to the number of the hour.', { start: (g, c) => g.buff(c, g.s.hour) });
card('magi', 'Journey of the Magi', 6, 7, ['Patrons', 'Crowd', 'Echo'], '**Unveil:** Give +2 Power to a random 1-Cost card you have on the table. Repeat for 2, 3, 4 and 5.', {
  unveil: (g, c) => { for (const n of GIFTS) g.buff(g.pick(g.table(c.owner).filter((x) => x.uid !== c.uid && g.price(x) === n)), 2); },
  outlook: (g, c) => {
    if (c.revealed) return undefined;
    const n = GIFTS.filter((v) => g.table(c.owner).some((x) => g.price(x) === v)).length;
    return { text: trn(n, 'Has a gift for {n} card so far', 'Has gifts for {n} cards so far'), good: n > 0 };
  },
});

// ---- The Golden Ratio: exact numbers ------------------------------------------------------------------------

card('balance', 'Woman with a Balance', 2, 4, ['Golden Ratio', 'Patrons'], '**Unveil:** If you’re behind here, gain just enough Power to make it even, up to +6.', {
  unveil: (g, c) => { const r = g.spot(c), n = g.total(r, other(c.owner)) - g.total(r, c.owner); if (n > 0) g.buff(c, Math.min(6, n)); },
  outlook: (g, c, room) => { if (room < 0 || c.revealed) return undefined; const t = soon(g, c, room), n = t.total(room, other(c.owner)) - t.total(room, c.owner); return { text: n > 0 ? tr('Would gain +{n} here', { n: Math.min(6, n) }) : tr('You’re not behind here'), good: n > 0 }; },
});
sketch('newton', 'Newton’s Compasses', 1, ['Golden Ratio'], 'If you have 4 to 9 Power here, the last card you played here gains just enough to make it exactly 10.', (g, c) => {
  const n = 10 - g.total(g.spot(c), c.owner);
  if (n > 0 && n <= 6) g.buff(g.latest(c), n);
}, { outlook: (g, c, room) => { if (room < 0) return undefined; const n = 10 - soon(g, c, room).total(room, c.owner); return { text: tr('You have {n} here', { n: 10 - n }), good: n > 0 && n <= 6 && !!last(g, c, room) }; } });
card('pacioli', 'Luca Pacioli', 3, 5, ['Golden Ratio', 'Echo'], '**Unveil:** +7 Power if you have exactly 10 or exactly 20 Power here, counting this.', {
  unveil: (g, c) => { if ([10, 20].includes(g.total(g.spot(c), c.owner))) g.buff(c, 7); },
  outlook: (g, c, room) => { if (room < 0 || c.revealed) return undefined; const n = soon(g, c, room).total(room, c.owner); return { text: tr('You’d have {n} here', { n }), good: n === 10 || n === 20 }; },
});
card('three-graces', 'The Three Graces', 3, 3, ['Golden Ratio', 'Fixtures', 'Crowd'], '**On Display:** While you have exactly three cards here, each of them has +3 Power.', {
  display: { power: (g, s, t) => (t.room === s.room && t.owner === s.owner && g.count(s.room, s.owner) === 3 ? 3 : 0) },
});
card('pythagoreans', 'The Pythagoreans', 4, 6, ['Golden Ratio', 'Grand Works'], '**Unveil:** Set the next card in your deck to 10 Power. If your cards on the table cost exactly 10 in total, it arrives here.', {
  unveil: (g, c) => {
    const x = g.player(c.owner).deck.find((d) => !g.isSketch(d));
    if (!x) return;
    g.setPower(x, 10);
    if (g.table(c.owner).reduce((n, a) => n + g.price(a), 0) === 10) g.arrive(c.owner, x, g.spot(c));
  },
  outlook: (g, c) => {
    if (c.revealed) return undefined;
    const n = [...soon(g, c, -1).table(c.owner).filter((x) => x.uid !== c.uid), c].reduce((a, x) => a + g.price(x), 0);
    return { text: tr('Your cards would cost {n} in total', { n }), good: n === 10 };
  },
});
card('geometer', 'The Geometer', 5, 8, ['Golden Ratio', 'Wardens'], '**Unveil:** Every other card here gains or loses Power until it has 5 of its own, on both sides.', {
  unveil: (g, c) => { for (const x of [...g.allies(c), ...g.enemies(c)]) g.buff(x, 5 - g.raw(x), c); },
});

// ---- Cracks in the paint --------------------------------------------------------------------------------------

card('sebastian', 'Saint Sebastian', 4, 4, ['Blight', 'Echo', 'Sanguine'], '**Unveil:** **Drink 1** from every other card here, on both sides.', {
  unveil: (g, c) => { for (const x of [...g.enemies(c), ...g.allies(c)]) g.drink(c, 1, x); },
});
card('job', 'Job', 3, 3, ['Wardens', 'Echo'], '**Unveil:** Each of your other cards on the table that has lost Power gets back twice what it lost.', {
  unveil: (g, c) => { for (const x of g.table(c.owner)) if (x.uid !== c.uid) g.buff(x, Math.max(0, -2 * x.mod)); },
});

// ---- Handed on, stolen and never twice the same ---------------------------------------------------------------

card('drummer-boy', 'The Drummer Boy', 1, 1, ['Echo', 'Crowd'], '**Unveil:** The next card you play gains +2 Power.', {
  pledges: true, unveil: (g, c) => pledge(g, c, 2),
});
card('saint-martin', 'Saint Martin', 4, 4, ['Patrons', 'Echo'], '**Unveil:** The next card you play gains this card’s Power.', {
  pledges: true, unveil: (g, c) => pledge(g, c, g.power(c)),
});
card('candle-thief', 'The Candle Thief', 1, 2, ['Candlelight', 'Wardens'], '**Hour’s start:** If your opponent has more candles than the number of the hour, steal 1 of them and gain +1 Power.', {
  start: (g, c) => { if (g.player(other(c.owner)).purse > g.s.hour) { g.pinch(c.owner); g.buff(c, 1); } },
});
card('chameleon', 'The Chameleon', 1, 1, ['Gamblers', 'Procession'], 'At the start of every hour in your hand, its Cost becomes 0 to 3 and its Power 2 to 10, at random.', {
  handStart: (g, c) => g.reprint(c, g.int(4), 2 + g.int(9)),
});
card('apotheosis-of-war', 'The Apotheosis of War', 6, 0, ['Embers', 'Vanitas', 'Fixtures'], '**On Display:** Has the Power of every card in both players’ lost piles, added together.', {
  display: { power: (g, s, t) => (t.uid === s.uid ? g.s.players.reduce((n, p) => n + [...p.discard, ...p.destroyed].reduce((m, x) => m + g.raw(x), 0), 0) : 0) },
});

// ---- Revenants: bury your cards, then dig them up ---------------------------------------------------------------

card('koheiji', 'Koheiji', 1, 2, ['Revenants', 'Sanguine'], '**Hour’s end:** If this is in your lost pile, **Drink 1** from a random enemy card.', {
  lostHour: (g, c) => { const e = g.pick(g.table(other(c.owner))); if (e) g.drink(c, 1, e); },
});
sketch('premature-burial', 'The Premature Burial', 2, ['Revenants', 'Embers', 'Sanguine'], 'Destroy the last card you played here, then **Exhume** it.', (g, c) => {
  const x = g.latest(c), r = g.spot(c);
  if (x && g.destroy(x, c)) g.exhume(x, r);
});
card('nada', 'Nada', 2, 3, ['Revenants', 'Vanitas'], '**Unveil:** **Bury 2**.', { unveil: (g, c) => { for (let i = 0; i < 2; i++) g.bury(c.owner); } });
card('pesta', 'Pesta on the Stairs', 2, 3, ['Revenants', 'Blight'], 'After you **Exhume** a card, give each enemy card in its room −2 Power.', {
  onAllyExhumed: (g, c, x) => { if (x.room >= 0) g.buffEach(g.enemies(x), -2, c); },
});
card('dead-man', 'The Dead Man Restored', 3, 4, ['Revenants', 'Meddlers'], '**Touch:** **Exhume** the last card you lost, here.', {
  digs: true, touch: (g, c) => { g.exhume(g.graves(c.owner)[0], g.spot(c)); }, outlook: (g, c) => (c.touched ? undefined : grave(g.graves(c.owner).slice(0, 1))),
});
card('ictu-oculi', 'In Ictu Oculi', 3, 5, ['Revenants', 'Grand Works'], '**Unveil:** **Bury** the highest-Cost card in your deck.', {
  unveil: (g, c) => { const { deck } = g.player(c.owner); if (deck.length) g.bury(c.owner, g.one(g.most(deck, (x) => x.cost))[0]); },
});
card('emperor-returns', 'The Emperor Returns', 3, 4, ['Revenants'], 'When this is **Exhumed**, it gains +6 Power.', { onExhumed: (g, c) => g.buff(c, 6) });
card('pickled-herring', 'The Pickled Herring', 3, 5, ['Revenants', 'Duels'], '**Unveil:** **Duel** the enemy card opposite. If this wins, **Exhume** your strongest lost card, here.', {
  digs: true, unveil: (g, c) => { if (beat(g, c)) g.exhume(g.one(best(g, c))[0], g.spot(c)); }, outlook: facing,
});
card('skeleton-painter', 'The Skeleton Painter', 3, 5, ['Pentimento', 'Echo'], '**Unveil:** A Skeleton arrives here. **Repaint** it.', {
  unveil: (g, c) => { const x = g.arrive(c.owner, 'skeleton', g.spot(c)); if (x) g.repaint(x); },
});
card('pope-formosus', 'Pope Formosus', 4, 5, ['Revenants', 'Fixtures'], '**On Display:** Your **Exhumed** cards have +3 Power.', {
  display: { power: (_, s, t) => (t.owner === s.owner && t.risen ? 3 : 0) },
});
card('last-judgment', 'The Last Judgment', 6, 6, ['Revenants', 'Echo'], '**Unveil:** **Exhume** all your lost cards in random rooms, the newest first, for as long as there’s space.', {
  digs: true, unveil: (g, c) => {
    for (const x of g.graves(c.owner)) if (x.uid !== c.uid) {
      const r = g.pick([0, 1, 2].filter((i) => g.hasSpace(i, c.owner)));
      if (r === undefined) return;
      g.exhume(x, r);
    }
  },
  outlook: (g, c) => (c.revealed ? undefined : heap(g, c)),
});

// ---- Sanguine: take Power from enemy cards and keep it --------------------------------------------------------------

card('consequences', 'The Consequences', 1, -3, ['Sanguine', 'Encore'], '**Hour’s start:** Returns to your hand. When this returns to your hand, **Drink 1** in the room it left.', {
  start: (g, c) => { g.returnToHand(c); }, onReturned: (g, c) => { g.drink(c, 1); },
});
card('lamia', 'Lamia', 2, 2, ['Sanguine', 'Blight'], 'Whenever one of your cards makes an enemy card lose Power, this gains +1 Power.', { onEnemyWeakened: (g, c) => g.buff(c, 1) });
card('love-and-pain', 'Love and Pain', 3, 3, ['Sanguine', 'Echo'], '**Unveil:** **Drink 3**.', { unveil: (g, c) => { g.drink(c, 3); } });
card('vampire', 'The Vampire', 3, 6, ['Sanguine', 'Embers'], '**Hour’s end:** **Drink 1**. If there’s no enemy card here, this is destroyed.', { hour: (g, c) => { if (!g.drink(c, 1)) g.destroy(c, c); } });
card('carmilla', 'Carmilla', 3, 3, ['Sanguine', 'Wayfarers'], 'You can move this once. When your opponent plays a card here, **Drink 1** from it.', {
  mobile: 'once', onEnemyPlayed: (g, c, x) => { if (x.room === c.room && x.owner !== c.owner) g.drink(c, 1, x); },
});
card('dante-and-virgil', 'Dante and Virgil', 3, 4, ['Sanguine', 'Patrons'], 'Whenever one of your cards **Drinks**, a random card in your hand costs 1 less.', {
  onAllyDrank: (g, c) => g.recost(g.pick(hand(g, c).filter((h) => g.costOf(h) > 0)), -1),
});
card('drowned-ghost', 'The Drowned Man’s Ghost', 4, 3, ['Sanguine', 'Revenants'], 'At the end of the match, if this is in your lost pile, **Exhume** it in a random room. When this is **Exhumed**, **Drink 5**.', {
  lostEnd: (g, c) => { rise(g, c); },
  onExhumed: (g, c) => { g.drink(c, 5); },
});
card('lady-lilith', 'Lady Lilith', 4, 6, ['Sanguine', 'Fixtures'], '**On Display:** Your other cards **Drink** 1 more.', { display: { drink: 1 } });
card('voivode', 'The Voivode', 6, 6, ['Sanguine', 'Echo'], '**Unveil:** +1 Power for each Power your cards have made enemy cards lose this match.', {
  unveil: (g, c) => g.buff(c, g.player(c.owner).stats.drained),
  outlook: (g, c) => { const n = g.player(c.owner).stats.drained; return c.revealed ? undefined : { text: tr('Your cards have taken {n} Power so far', { n }), good: n > 0 }; },
});

// ---- Raised stakes, a fuller hand, a giant asleep and a flower that opens once ----------------------------------------

card('medal-man', 'Man with a Medal', 1, 2, ['Gamblers', 'Fixtures'], '**On Display:** +2 Power for each time the stakes have been raised.', {
  display: { power: (g, s, t) => (t.uid === s.uid ? 2 * raises(g) : 0) },
});
card('saraswati', 'Saraswati', 1, 3, ['Fixtures', 'Forgers'], '**On Display:** Your hand can hold 3 more cards.', { display: { hand: 3 } });
card('sleeping-giant', 'The Sleeping Giant', 6, 30, ['Grand Works', 'Fixtures'], '**On Display:** −5 Power for each enemy card here.', {
  display: { power: (g, s, t) => (t.uid === s.uid ? -5 * g.count(s.room, other(s.owner)) : 0) },
});
card('queen-of-the-night', 'Queen of the Night', 1, 0, ['Nocturne', 'Embers'], '**Hour’s end:** +2 Power. The first time this has 10 or more Power, it’s destroyed.', {
  hour: (g, c) => { g.buff(c, 2); if (!c.once && g.power(c) >= 10) { c.once = true; g.destroy(c, c); } },
});

// ---- Behind the veil: played now, turned over at the very end ---------------------------------------------------

card('velata', 'The Veiled Lady', 2, 4, ['Vanitas', 'Fixtures'], '**On Display:** Cards you play here after this stay face down until the end of the last hour. Sketches don’t.', { display: { veils: true } });
card('conspirators', 'The Conspirators', 4, 6, ['Wardens', 'Vanitas'], '**Unveil:** Cards that either player plays next hour stay face down until the end of the last hour. Sketches don’t.', {
  unveil: (g, c) => { g.s.veil = { hour: g.turn + 1, by: c.uid }; },
});

// ---- Traps: played face down, and turned over when the other side walks into them ---------------------------------

card('bird-trap', 'The Bird Trap', 2, 2, ['Wardens'], '**Trap:** When your opponent plays a card here that costs 1 or 2, destroy it.', {
  trap: { on: 'play', when: (g, c, x) => visits(g, c, x) && [1, 2].includes(g.price(x!)), then: (g, c, x) => { g.destroy(x, c); } },
});
card('boy-in-the-frame', 'The Boy in the Frame', 2, 3, ['Wayfarers'], '**Trap:** When your opponent plays a card here, move this to another random room. It gains +4 Power.', {
  trap: { on: 'play', when: (g, c) => g.free(c), then: (g, c) => { g.moveRandom(c); g.buff(c, 4); } }, shifts: true,
});
card('cutpurse', 'The Cutpurse', 2, 4, ['Candlelight', 'Wardens'], '**Trap:** The next hour your opponent has extra candles, steal all of them.', {
  trap: { on: 'hour', when: (g, c) => g.extraCandles(other(c.owner)) > 0, then: (g, c) => g.pinch(c.owner, g.extraCandles(other(c.owner))) },
});
card('wreckers', 'The Wreckers', 2, 4, ['Forgers', 'Wardens'], '**Trap:** The next card your opponent discards or **buries** goes to your hand instead.', {
  trap: { on: 'loss', when: (g, c) => hasRoom(g, c.owner), then: (g, c, x) => { g.give(c.owner, x!); } },
});
card('gamblers-quarrel', 'The Gamblers’ Quarrel', 2, 2, ['Gamblers'], '**Trap:** When your opponent raises the stakes, +6 Power.', {
  trap: { on: 'watch', laid: (g, c) => { c.mark = Number(g.player(other(c.owner)).raised); }, when: (g, c) => !c.mark && g.player(other(c.owner)).raised, then: (g, c) => { g.buff(c, 6); } },
  outlook: (g, c) => (!c.revealed && !c.veiled && g.player(other(c.owner)).raised ? { text: tr('Your opponent has already raised the stakes') } : undefined),
});
card('pickpockets', 'The Pickpockets', 3, 4, ['Forgers'], '**Trap:** When your opponent plays a card here that costs 4 or more, a copy of it joins your hand. It costs 2 less.', {
  trap: { on: 'play', when: (g, c, x) => !!x && g.price(x) >= 4 && hasRoom(g, c.owner), then: (g, c, x) => { const n = g.copyOf(x!, c.owner); n.costMod -= 2; g.give(c.owner, n); } },
});
card('money-changers', 'Driven from the Temple', 3, 4, ['Wardens'], '**Trap:** When your opponent fills their side here, return the last card they played here to their hand.', {
  trap: {
    on: 'watch',
    // It has to see them fill it, so a side that was full already doesn't count. Cards that are still waiting for their turn this hour don't either.
    when: (g, c) => {
      const foe = other(c.owner), full = g.s.rooms[c.room].cards[foe].filter((x) => x.revealed || x.veiled).length >= g.spaces(c.room), was = c.mark;
      c.mark = Number(full);
      return full && !was && !!lastHere(g, c.room, foe);
    },
    then: (g, c) => { g.returnToHand(lastHere(g, c.room, other(c.owner))); },
  }, shifts: true,
});
card('lazarus', 'The Raising of Lazarus', 3, 4, ['Revenants', 'Embers'], '**Trap:** When one of your other cards here is destroyed, **Exhume** it here.', {
  trap: { on: 'ruin', when: (g, c, x) => !!x && g.graves(c.owner).includes(x) && g.hasSpace(c.room, c.owner), then: (g, c, x) => { g.exhume(x, g.spot(c)); } },
});
card('listener', 'The Listener', 3, 4, ['Echo', 'Forgers'], '**Trap:** When your opponent plays a card with an **Unveil** here, this uses that **Unveil** as well.', {
  trap: { on: 'play', when: (_, __, ___, id) => !!id, then: (g, c, _, id) => g.channel(c, id!) },
});
card('delilah', 'Delilah', 4, 5, ['Blight', 'Wardens'], '**Trap:** When an enemy card here has 10 or more Power, give it −6 Power.', {
  trap: { on: 'watch', when: (g, c) => g.enemies(c).some((x) => g.power(x) >= 10), then: (g, c) => { for (const x of g.one(g.strongest(g.enemies(c)))) g.buff(x, -6, c); } },
});

// ---- Two more ways to throw things away ------------------------------------------------------------------------

card('winnower', 'The Winnower', 2, 6, ['Vanitas'], '**Unveil:** Discard your lowest-Power card.', {
  unveil: (g, c) => { const cs = paintings(g, c); if (cs.length) discardAll(g, g.one(g.weakest(cs))); },
});
card('cleopatra', 'Cleopatra’s Banquet', 3, 8, ['Vanitas'], '**Unveil:** Discard your highest-Power card.', {
  unveil: (g, c) => { const cs = paintings(g, c); if (cs.length) discardAll(g, g.one(g.strongest(cs))); },
});

// ---- Prints and scrolls from Japan -------------------------------------------------------------------------

card('plate-ghost', 'The Plate Ghost', 1, 2, ['Golden Ratio', 'Nocturne'], '**Hour’s end:** +1 Power if you have less than 10 Power here.', {
  hour: (g, c) => { if (g.total(g.spot(c), c.owner) < 10) g.buff(c, 1); },
});
sketch('frog-hare', 'The Frog and the Hare', 1, ['Duels', 'Wardens'], 'A random card you have here gets back the Power and the abilities it has lost.', (g, c) => { g.mend(g.pick(mine(g, c).filter((x) => g.broken(x)))); }, {
  outlook: (g, c, room) => { const n = room < 0 ? 0 : g.at(room, c.owner).filter((x) => g.broken(x)).length; return room < 0 ? undefined : n ? { text: trn(n, '{n} card here to put right', '{n} cards here to put right'), good: true } : { text: tr('No card here has lost anything') }; },
});
card('ground-spider', 'The Ground Spider', 2, 3, ['Wardens', 'Forgers'], 'When your opponent plays a 1-Cost card, it changes sides and moves here, if there’s space.', {
  onRivalPlayed: (g, c, x) => { if (x.room >= 0 && x.owner !== c.owner && g.price(x) === 1) g.snatch(x, c); },
});
card('urashima', 'Urashima Tarō', 2, 3, ['Encore'], 'When this returns to your hand, it gains Power equal to the number of the hour.', { onReturned: (g, c) => g.buff(c, g.s.hour) });
/** Benkei lets nobody pass, whether they're played or come from another room. */
const bar = (g: Game, c: Card, x: Card) => { if (x.room === c.room && x.owner !== c.owner && g.duel(c, x) > 0) g.buff(c, 3); };
card('benkei', 'Benkei on the Bridge', 3, 5, ['Duels', 'Wardens'], 'When an enemy card is played here or moves here, **duel** it. If this wins, +3 Power.', { onEnemyPlayed: bar, onEnemyMoved: bar });
card('treasure-ship', 'The Treasure Ship', 3, 3, ['Gamblers', 'Nocturne'], '**Hour’s end:** If you’re winning here, draw a card.', { hour: (g, c) => { if (g.winning(g.spot(c)) === c.owner) g.draw(c.owner); } });
card('oniji', 'Oniji the Actor', 4, 5, ['Encore', 'Crowd', 'Echo'], '**Unveil:** Return all your cards that cost 1 or 2 to your hand. They cost nothing next hour.', {
  unveil: (g, c) => { for (const x of g.table(c.owner)) if (x.uid !== c.uid && [1, 2].includes(g.price(x)) && g.returnToHand(x)) g.gift(x); },
});
card('hannya', 'The Laughing Hannya', 5, 4, ['Sanguine', 'Echo'], '**Unveil:** **Drink 2** in every room.', {
  unveil: (g, c) => { for (const r of [0, 1, 2]) for (const e of g.one(g.strongest(g.at(r, other(c.owner))))) g.drink(c, 2, e); },
});
card('lantern-ghost', 'The Lantern Ghost', 5, 4, ['Revenants', 'Nocturne'], '**Hour’s end:** **Exhume** the last card you lost, here.', {
  hour: (g, c) => { g.exhume(g.graves(c.owner)[0], g.spot(c)); }, outlook: (g, c) => grave(g.graves(c.owner).slice(0, 1)),
});
card('fuji-lake', 'Fuji in the Lake', 6, 5, ['Golden Ratio', 'Echo'], '**Unveil:** Double your cards on the table that have exactly 5 Power, including this.', doubles(5));
card('musashi', 'Musashi and the Whale', 6, 8, ['Duels', 'Grand Works'], '**Unveil:** **Duel** the strongest enemy card on the table, in any room. If this wins, destroy it.', {
  unveil: (g, c) => { const [foe] = g.one(whale(g, c)); if (foe && g.duel(c, foe) > 0) g.destroy(foe, c); },
  outlook: (g, c, room) => facing(g, c, room, 0, (t, x) => whale(t, x)[0]),
});

// ---- Dragons, and those who live with them ------------------------------------------------------------------

/** The enemy card that moved last and is still on the table. */
const mover = (g: Game, c: Card) => g.table(other(c.owner)).reduce<Card | undefined>((a, x) => (x.movedAt > (a?.movedAt ?? 0) ? x : a), undefined);
/** The Salt Dragon a boy looks after, wherever it is: the one he brought, or else another one on his side. */
const pet = (g: Game, c: Card) => {
  const p = g.player(c.owner), all = [...g.s.rooms.flatMap((r) => r.cards[c.owner]), ...p.hand, ...p.deck, ...p.discard, ...p.destroyed].filter((x) => x.def === 'salt-dragon' && !x.veiled);
  return all.find((x) => x.uid === c.mark) ?? all[0];
};
/** Rooms this card's side is winning. */
const won = (g: Game, c: Card) => [0, 1, 2].filter((r) => g.winning(r) === c.owner).length;

card('dragon-gods', 'The Dragon Gods', 3, 3, ['Fixtures', 'Crowd'], '**On Display:** If you have a Dragon on the table, you have +3 Power in each room.', {
  display: { room: (g, s) => (dragons(g, s.owner).length ? 3 : 0) },
  outlook: (g, c) => { if (c.revealed) return undefined; const good = dragons(soon(g, c, -1), c.owner).length > 0; return { text: tr('Would give you +{n} in each room', { n: good ? 3 : 0 }), good }; },
});
card('dragon-princess', 'The Princess and the Dragon', 2, 1, ['Fixtures'], '**On Display:** +10 Power if you have a Dragon here.', {
  display: { power: (g, s, t) => (t.uid === s.uid && g.allies(s).some(isDragon) ? 10 : 0) },
  met: (g, c, room) => soon(g, c, room).at(room, c.owner).some(isDragon),
});
card('salt-boy', 'Boy Feeding the Salt Dragon', 3, 5, ['Patrons', 'Crowd'], '**Unveil:** The Salt Dragon arrives here. Whenever this would gain Power, the Salt Dragon gains it instead, wherever it is, even in your lost pile.', {
  unveil: (g, c) => { const x = g.arrive(c.owner, 'salt-dragon', g.spot(c)); if (x) c.mark = x.uid; }, heir: pet,
});
card('cetus', 'Cetus and Andromeda', 4, 5, ['Duels', 'Forgers'], '**Unveil:** **Duel** the enemy card opposite. If this wins, a random card from your opponent’s hand arrives on your side here. If it loses, it turns to stone and gains +3 Power.', {
  unveil: (g, c) => {
    const n = g.duel(c);
    if (n < 0) { g.petrify(c); g.buff(c, 3); }
    const x = n > 0 ? g.pick(g.player(other(c.owner)).hand.filter((h) => !g.isSketch(h))) : undefined;
    if (x) g.lure(x, g.spot(c), c);
  }, outlook: facing,
});
card('georges-dragon', 'Saint George’s Dragon', 2, 5, ['Duels', 'Embers', 'Patrons'], 'After you play a card here, this **duels** it. If this wins, the card is destroyed. If this loses, it’s destroyed, the card gains its Power, and a 0-Cost Rose with the same Power joins your hand.', {
  onAllyPlayed: (g, c, x, room) => {
    if (room !== c.room || x.room !== room || x.owner !== c.owner || g.isSketch(x)) return;
    const n = g.duel(c, x);
    if (n > 0) g.destroy(x, c);
    if (n >= 0) return;
    const v = Math.max(0, g.power(c)), rose = g.make(c.owner, 'rose');
    g.buff(x, v);
    g.imbue(rose, v);
    g.give(c.owner, rose);
    g.destroy(c, x);
  },
  greets: (g, s, c, room) => { const t = soon(g, c, room), a = t.find(s.uid)!, b = t.find(c.uid)!; return [t.might(a, b), t.might(b, a)]; },
});
card('wawel-cave', 'The Wawel Cave', 1, 0, ['Commissions', 'Embers', 'Nocturne'], '**Hour’s end:** Destroy a random other card of yours here. **Commission:** Destroy 3 cards this way. **Reward:** Turns into the Wawel Dragon.', {
  hour: (g, c) => { if (g.destroy(g.pick(g.allies(c)), c)) g.advance(c); },
  commission: { goal: 3, count: () => 0, reward: (g, c) => { g.transform(c, 'wawel-dragon'); } },
});
card('gorynych', 'Gorynych', 6, 12, ['Duels', 'Embers', 'Crowd'], '**Unveil:** **Duel** the enemy card opposite. When this loses a duel, it’s destroyed and two copies of it arrive in random rooms, without their Unveil.', {
  unveil: (g, c) => { g.duel(c); }, outlook: facing,
  onDuel: (g, c, won) => {
    if (won || !g.destroy(c, c)) return;
    for (let i = 0; i < 2; i++) { const r = g.pick([0, 1, 2].filter((x) => g.hasSpace(x, c.owner))); if (r !== undefined) g.summon(c.owner, g.copyOf(c, c.owner), r); }
  },
});
card('ryujin', 'Ryūjin, the Dragon King', 6, 10, ['Wardens', 'Echo'], '**Unveil:** Destroy the last enemy card that moved.', {
  unveil: (g, c) => { g.destroy(mover(g, c), c); },
  outlook: (g, c) => { if (c.revealed) return undefined; const x = mover(g, c); return x ? { text: tr('Would destroy {card}', { card: CARDS[x.def].name }), good: true, at: x.uid } : { text: tr('No enemy card on the table has moved yet') }; },
});
card('leviathan', 'Leviathan', 6, 18, ['Grand Works', 'Wardens'], '**Unveil:** Turn every room into a different one, at random. This can’t be destroyed.', {
  undying: true, unveil: (g) => { const old = g.s.rooms.map((r) => r.def); old.forEach((_, r) => { if (g.s.rooms[r].open) g.redecorate(r, old); }); },
});
card('fuji-dragon', 'Dragon over Fuji', 8, 10, ['Golden Ratio', 'Grand Works', 'Echo'], '**Unveil:** Double your cards on the table that have exactly 10 Power, including this.', doubles(10));
card('festival-dragon', 'The Festival Dragon', 11, 16, ['Candlelight', 'Grand Works'], 'Costs 1 less for each candle you had at the start of this hour.', { costShift: (g, c) => -g.player(c.owner).purse });
card('fafner', 'Fafner', 12, 2, ['Grand Works'], 'You can only play this in a room you’re winning. While it’s in your hand and you’re winning at least 2 rooms, it’s **Distorted**.', {
  needsLead: true, handWhen: (g, c) => won(g, c) >= 2,
  outlook: (g, c) => { if (c.room >= 0) return undefined; const n = won(g, c); return { text: trn(n, 'You’re winning {n} room', 'You’re winning {n} rooms'), good: n >= 2 }; },
});

// ---- Old stories: the sun that stood still, a horse, a basket and the ghosts of Japan --------------------------

card('joshua', 'Joshua Commanding the Sun', 4, 7, ['Wardens', 'Candlelight', 'Echo'], '**Unveil:** The sun stands still. The next hour has the same number as this one, so the night lasts an hour longer.', {
  unveil: (g, c) => g.halt(c),
  outlook: (g, c) => (c.revealed || !g.s.still ? undefined : { text: tr('The sun has already stood still, so its Unveil will do nothing') }),
});
card('trojan-horse', 'The Trojan Horse', 4, -6, ['Blight', 'Wardens', 'Echo'], '**Unveil:** Goes over to your opponent’s side.', {
  unveil: (g, c) => { g.cross(c); },
  outlook: (g, c, room) => (room < 0 || c.revealed || g.hasSpace(room, other(c.owner)) ? undefined : { text: tr('There’s no space for it on the other side here') }),
});
card('arachne', 'Arachne', 2, 2, ['Sanguine', 'Wardens'], 'Each hour, **Drink 2** from the first enemy card that moves, in any room.', {
  onRivalMoved: (g, c, x) => { if (c.mark === g.turn || x.room < 0 || x.owner === c.owner) return; c.mark = g.turn; g.drink(c, 2, x); },
});
card('last-drop', 'The Last Drop', 4, 0, ['Vanitas', 'Patrons'], 'At the end of the match, discard a random card from your hand and gain its Power.', {
  finale: (g, c) => { const x = g.pick(hand(g, c)); if (x) { const n = g.power(x); if (g.discard(x)) g.buff(c, n); } },
});
card('accomplice', 'The Accomplice', 4, 1, ['Blight', 'Fixtures'], '**On Display:** +2 Power for each card in your opponent’s hand.', {
  display: { power: (g, s, t) => (t.uid === s.uid ? 2 * g.player(other(s.owner)).hand.length : 0) },
});
card('witch-of-endor', 'The Witch of Endor', 5, 4, ['Revenants', 'Forgers', 'Echo'], '**Unveil:** **Exhume** your opponent’s strongest lost card, here on your side.', {
  unveil: (g, c) => { const cs = g.graves(other(c.owner)); if (cs.length) g.exhume(g.one(g.strongest(cs))[0], g.spot(c), c.owner); },
  outlook: (g, c) => { if (c.revealed) return undefined; const cs = g.graves(other(c.owner)); return grave(cs.length ? g.strongest(cs) : []); },
});
card('umibozu', 'Umibōzu', 6, 20, ['Grand Works', 'Wayfarers'], 'You can only play this if a card was moved last hour.', {
  needsWake: true, outlook: (g, c) => (c.revealed ? undefined : g.s.wake?.before ? { text: tr('A card was moved last hour'), good: true } : { text: tr('No card was moved last hour') }),
});
card('prudence', 'Prudence', 6, 8, ['Golden Ratio', 'Fixtures', 'Solitude'], '**On Display:** Your total Power is shared evenly among all rooms, rounded down.', { display: { evens: true } });
card('mariana', 'Mariana', 1, 1, ['Nocturne', 'Wardens'], '**Hour’s end:** +2 Power if your opponent didn’t play a card here this hour.', {
  hour: (g, c) => { if (!g.s.rooms[g.spot(c)].played[other(c.owner)]) g.buff(c, 2); },
});
card('kiyohime', 'Kiyohime', 1, 2, ['Wayfarers', 'Wardens'], 'Once per hour, when an enemy card moves to another room, this follows it there and gains +2 Power.', {
  onRivalMoved: (g, c, x) => {
    if (c.mark === g.turn || c.room < 0 || x.room < 0 || x.owner === c.owner || x.room === c.room) return;
    const was = c.mark;
    // Marked first, because someone over there may follow her in turn.
    c.mark = g.turn;
    if (g.move(c, x.room)) g.buff(c, 2); else c.mark = was;
  },
});
card('nue', 'The Nue', 4, 6, ['Fixtures', 'Forgers'], '**On Display:** Has the On Display abilities of your other cards here that cost 3 or less.', { display: { apes: 'near' } });
card('fox-priest', 'The Fox Priest', 2, 4, ['Embers', 'Echo'], 'When one of your cards with Unveil is destroyed, this uses its Unveil.', {
  onAnyDestroyed: (g, c, x) => { if (x.owner === c.owner && g.def(x).unveil) g.channel(c, g.acts(x)); },
});
card('hell-courtesan', 'The Hell Courtesan', 2, 5, ['Revenants', 'Nocturne'], '**Hour’s end:** Give every card in your lost pile +2 Power.', { hour: (g, c) => g.buffEach(g.graves(c.owner), 2) });
/** The first card its owner plays beside a basket decides which of the three stays. */
const chosen = (g: Game, c: Card, room: number, then?: () => void) => {
  if (room !== c.room || c.once) return;
  c.once = true;
  destroyAll(g, g.table(c.owner).filter((x) => x.uid !== c.uid && x.mark === c.mark && BASKETS.includes(x.def)), c);
  then?.();
};
const BASKETS = ['basket-monsters', 'basket-light'];
card('heavy-basket', 'The Heavy Basket', 4, 5, ['Blight', 'Echo'], '**Unveil:** Place a −20-Power Basket of Monsters on your opponent’s side here, and a −4-Power Light Basket in each other room. The first one they play a card beside destroys the other two.', {
  unveil: (g, c) => { const here = g.spot(c); for (const r of [here, ...g.otherRooms(here)]) { const x = g.arrive(other(c.owner), BASKETS[Number(r !== here)], r); if (x) x.mark = c.uid; } },
});
token('basket-monsters', 'Basket of Monsters', 0, -20, 'The first time you play a card here, your other two Baskets are destroyed and the next card you play gains +10 Power.', {
  onAllyPlayed: (g, c, _, room) => chosen(g, c, room, () => g.vow(c, '10', 10)),
});
token('basket-light', 'Light Basket', 0, -4, 'The first time you play a card here, your other two Baskets are destroyed.', { onAllyPlayed: (g, c, _, room) => chosen(g, c, room) });
card('cherry-spirit', 'The Cherry Spirit', 1, 0, ['Nocturne', 'Crowd'], '**Hour’s end:** Your weakest other card, in any room, gains +1 Power.', {
  hour: (g, c) => { const cs = g.table(c.owner).filter((x) => x.uid !== c.uid); if (cs.length) g.buffEach(g.one(g.weakest(cs)), 1); },
});
card('tomomori', 'Tomomori’s Ghost', 3, 3, ['Duels', 'Blight'], '**Unveil:** **Duel** the enemy card opposite. The first time this loses a duel, its Power turns negative and it changes sides.', {
  unveil: beat,
  // With no space for him over there, he stays as he is, and may still go when he loses the next one.
  onDuel: (g, c, won) => { if (won || c.once || c.room < 0 || !g.hasSpace(c.room, other(c.owner))) return; c.once = true; if (g.raw(c) > 0) g.setPower(c, -g.raw(c)); g.cross(c); },
  outlook: (g, c, room) => {
    const x = facing(g, c, room);
    if (!x || x.good === undefined) return x;
    return g.hasSpace(room, other(c.owner)) ? { ...x, good: !x.good } : { ...x, good: false };
  },
});
card('woman-on-his-back', 'The Woman on His Back', 1, 2, ['Wayfarers', 'Crowd', 'Echo'], '**Unveil:** This and your weakest other card here move to a random room next to this one. That card turns into a 6-Power Lamp Demon.', {
  unveil: (g, c) => {
    const here = g.spot(c), near = [here - 1, here + 1].filter((r) => r >= 0 && r < 3 && g.hasSpace(r, c.owner)), [x] = g.one(g.weakest(g.allies(c)));
    const wide = near.filter((r) => g.spaces(r) - g.count(r, c.owner) > 1), to = g.pick(x && wide.length ? wide : near);
    if (to !== undefined) { g.move(c, to); if (x) g.move(x, to); }
    if (x) g.transform(x, 'lamp-demon');
  },
});
card('fujin', 'Fūjin', 4, 3, ['Wardens', 'Blight', 'Echo'], '**Unveil:** Give the strongest enemy card here −5 Power and blow it to another random room.', {
  unveil: (g, c) => { for (const e of g.one(g.strongest(g.enemies(c)))) { g.buff(e, -5, c); if (e.room >= 0) g.moveRandom(e); } },
});
card('tengu-pupil', 'The Tengu’s Pupil', 1, 0, ['Commissions', 'Duels'], '**Commission:** 3 **duels** are fought in this room. **Reward:** Turns into Yoshitsune.', {
  commission: { goal: 3, count: (_, c, w) => (w.kind === 'duel' && w.room === c.room ? 1 : 0), reward: (g, c) => g.transform(c, 'yoshitsune') },
});
token('yoshitsune', 'Yoshitsune', 4, 12, 'When another of your cards with less Power than this **duels**, this card’s Power counts instead. Both of them have been in that duel.', { stands: true });
card('kidomaru', 'Kidōmaru', 4, 2, ['Nocturne', 'Gamblers'], '**Hour’s end:** Double this card’s Power if you’re losing here.', {
  hour: (g, c) => { if (g.winning(g.spot(c)) === other(c.owner)) g.buff(c, Math.max(0, g.raw(c))); },
});
/** How many different numbers there are among the Power of these cards. */
const kinds = (g: Game, cs: Card[]) => new Set(cs.map((x) => g.power(x))).size;
card('susanoo', 'Susanoo', 5, 10, ['Golden Ratio', 'Grand Works', 'Echo'], '**Unveil:** For each different Power among your cards on the table, a random card in your hand costs 1 less.', {
  unveil: (g, c) => { for (let n = kinds(g, g.table(c.owner)); n > 0; n--) g.recost(g.pick(hand(g, c).filter((h) => g.costOf(h) > 0)), -1); },
  outlook: (g, c, room) => { if (c.revealed) return undefined; const t = soon(g, c, room), n = kinds(t, room < 0 ? [...t.table(c.owner), c] : t.table(c.owner)); return { text: trn(n, '{n} different Power on your side, counting this', '{n} different Powers on your side, counting this'), good: n > 2 }; },
});
card('izanami-izanagi', 'Izanami and Izanagi', 2, 4, ['Wayfarers', 'Wardens', 'Echo'], '**Unveil:** The other two rooms trade places. The cards stay where they are.', {
  unveil: (g, c) => { const [a, b] = g.otherRooms(g.spot(c)); g.tradeRooms(a, b); },
});
card('amaterasu', 'Amaterasu', 2, 2, ['Echo', 'Nocturne', 'Grand Works'], '**Unveil:** There’s a seventh hour. This doesn’t work after hour 5.', {
  unveil: (g, c) => g.prolong(c),
  outlook: (g, c) => (c.revealed || g.extendable ? undefined : { text: g.s.seventh === undefined ? tr('It’s after hour 5, so her Unveil will do nothing') : tr('There’s a seventh hour already, so her Unveil will do nothing') }),
});
card('giant-centipede', 'The Giant Centipede', 10, 0, ['Grand Works', 'Patrons', 'Echo'], 'When the match starts, 9 copies with 0 to 3 Power are shuffled into your deck. Each costs 2 to 6 less. **Unveil:** Every copy in your hand and deck joins this one, which gains their Power.', {
  brings: Array.from({ length: 9 }, () => 'giant-centipede'), kept: true, brought: (g, x) => { g.imbue(x, g.int(4)); x.costMod = -2 - g.int(5); },
  unveil: (g, c) => g.merge(c),
  outlook: (g, c) => { if (c.revealed) return undefined; const p = g.player(c.owner), n = [...p.hand, ...p.deck].filter((x) => x.def === 'giant-centipede' && x.uid !== c.uid).reduce((m, x) => m + g.raw(x), 0); return { text: tr('The other copies have {n} Power in all', { n }), good: n > 0 }; },
});
card('yuki-onna', 'Yuki-onna', 2, 3, ['Wardens', 'Fixtures'], '**On Display:** Enemy cards here are frozen. They can’t move, and can’t gain or lose Power.', { display: { freezes: true } });
/** Whoever gets to Kaguya's room first is sent on, once an hour. */
const spurn = (g: Game, c: Card, x: Card) => { if (c.mark === g.turn || x.room !== c.room || x.owner === c.owner) return; c.mark = g.turn; g.moveRandom(x); };
card('kaguya', 'Kaguya', 3, 5, ['Wardens', 'Solitude'], 'Each hour, the first enemy card that’s played here or moves here is turned away to another random room.', { onEnemyPlayed: spurn, onEnemyMoved: spurn });

// ---- Cards that bring their own Sketches ------------------------------------------------------------------

const TALES = ['tale-net', 'tale-fish', 'tale-dawn'], PROPHECIES = ['prophecy-fire', 'prophecy-flood', 'prophecy-bough'];
/** Add a Tale to your hand, unless you're still holding that one. */
const tell = (g: Game, c: Card, id: string) => { if (!hand(g, c).some((x) => x.def === id)) g.give(c.owner, id); };
card('scheherazade', 'Scheherazade', 2, 2, ['Sketchbook', 'Pentimento', 'Blight'], 'Adds a Tale to your hand if you don’t have it yet: the Coloured Fish when this gains Power, the Fisherman’s when any card is **Repainted**, and the Thousand and First when any card loses Power.', {
  onGrow: (g, c) => tell(g, c, 'tale-fish'), onAnyRepainted: (g, c) => tell(g, c, 'tale-net'), onAnyWeakened: (g, c) => tell(g, c, 'tale-dawn'),
});
card('mephistopheles', 'Mephistopheles', 3, 4, ['Sketchbook', 'Embers', 'Echo'], '**Unveil:** Add a Pact to your hand.', { unveil: (g, c) => { g.give(c.owner, 'pact'); } });
card('sibyl', 'The Cumaean Sibyl', 4, 7, ['Sketchbook', 'Wardens'], 'When the match starts, her three Prophecies are shuffled into your deck. **Unveil:** Draw one of them. Once you’ve played all three, this comes to the room of the last one, wherever it was.', {
  brings: PROPHECIES, unveil: (g, c) => { const x = g.pick(g.player(c.owner).deck.filter((d) => PROPHECIES.includes(d.def))); if (x) g.draw(c.owner, x); },
  onSketchUsed: (g, c, x, room) => {
    if (!PROPHECIES.includes(x.def) || PROPHECIES.some((id) => !g.player(c.owner).banished.some((b) => b.def === id))) return;
    if (c.room >= 0) g.move(c, room); else g.arrive(c.owner, c, room);
  },
});
token('tale-net', 'The Fisherman’s Tale', 1, 0, 'Give the strongest enemy card here −3 Power.', { sketch: (g, c) => g.buffEach(g.one(g.strongest(g.enemies(c))), -3, c) });
token('tale-fish', 'Tale of the Coloured Fish', 2, 0, '**Repaint** all your cards here.', { sketch: (g, c) => { for (const a of mine(g, c)) if (a.room === g.spot(c)) g.repaint(a); } });
token('tale-dawn', 'The Thousand and First Tale', 1, 0, 'Give your cards here +2 Power.', { sketch: (g, c) => { for (const a of mine(g, c)) g.buff(a, 2); } });
token('pact', 'The Pact', 1, 0, 'Destroy your weakest card(s) here other than Mephistopheles. He gains +4 Power for each, and another Pact joins your hand.', {
  sketch: (g, c) => {
    const n = destroyAll(g, g.weakest(mine(g, c).filter((x) => x.def !== 'mephistopheles')), c).length;
    if (!n) return;
    for (const m of [...g.table(c.owner), ...hand(g, c)]) if (m.def === 'mephistopheles') g.buff(m, 4 * n);
    g.give(c.owner, 'pact');
  },
});
token('prophecy-fire', 'Prophecy of Fire', 2, 0, 'In the last hour, the next card your opponent plays here is destroyed.', { sketch: (g, c) => g.snare(c) });
token('prophecy-flood', 'Prophecy of the Flood', 1, 0, 'Wash the strongest enemy card here into another random room.', {
  shifts: true, sketch: (g, c) => { for (const e of g.one(g.strongest(g.enemies(c)))) g.moveRandom(e); },
});
token('prophecy-bough', 'Prophecy of the Golden Bough', 1, 0, 'Give your strongest card here +4 Power.', { sketch: (g, c) => g.buffEach(g.one(g.strongest(mine(g, c))), 4) });

// ---- The Lady and the Unicorn: five Senses, and what they're for -------------------------------------------

export const SENSES = ['sense-sight', 'sense-hearing', 'sense-smell', 'sense-taste', 'sense-touch'];
/** Draw one of the other Senses from your deck. */
const nextSense = (g: Game, c: Card) => { const x = g.pick(g.player(c.owner).deck.filter((d) => SENSES.includes(d.def) && d.def !== c.def)); if (x) g.draw(c.owner, x); };
card('desire', 'My Only Desire', 6, 5, ['Crowd', 'Echo'], 'When the match starts, the 5 Senses are shuffled into your deck. **On Display:** If you’ve played all 5, you win this room.', {
  brings: SENSES, kept: true, display: { claims: (g, s) => g.player(s.owner).senses.length === SENSES.length },
  outlook: (g, c) => { const n = g.player(c.owner).senses.length; return { text: tr('You’ve played {n} of the 5 Senses', { n }), good: n === SENSES.length }; },
});
card('pier-gardener', 'The Pier Gardener', 2, 3, ['Golden Ratio', 'Nocturne'], '**Hour’s end:** Your cards here with an odd Power gain +1 Power. Bonuses don’t count.', {
  hour: (g, c) => { for (const a of [c, ...g.allies(c)]) if (g.raw(a) % 2) g.buff(a, 1); },
});
card('regatta-dog', 'The Regatta Dog', 2, 1, ['Crowd', 'Fixtures'], '**On Display:** +1 Power for each other card here, on both sides.', {
  display: { power: (g, s, t) => (t.uid === s.uid ? company(g, s, true) : 0) },
});
// ---- Gods of Greece and the North ------------------------------------------------------------------------------

card('artemis', 'Artemis', 2, 4, ['Forgers', 'Patrons', 'Echo'], '**Unveil:** Add a copy of the lowest-Cost card in your opponent’s hand to yours, with +3 Power.', {
  unveil: (g, c) => { for (const x of g.one(g.least(g.player(other(c.owner)).hand, (h) => g.costOf(h)))) g.buff(g.give(c.owner, g.copyOf(x, c.owner, true)), 3); },
});
card('demeter', 'Demeter', 3, 3, ['Revenants', 'Crowd'], 'After you **Exhume** a card, your other cards in its room gain +2 Power.', {
  onAllyExhumed: (g, _, x) => { if (x.room >= 0) for (const a of g.allies(x)) g.buff(a, 2); },
});
card('hecate', 'Hecate', 3, 3, ['Sketchbook', 'Echo'], '**Unveil:** The next Sketch you play happens in all three rooms.', { triples: true, unveil: (g, c) => g.vow(c, 'three') });
/** The Power a moon like her would have in this room. */
const moonlight = (g: Game, c: Card, room: number) => Math.max(0, ...g.table(c.owner).filter((x) => x.room !== room && x.uid !== c.uid).map((x) => g.raw(x)));
card('selene', 'Selene', 5, 0, ['Grand Works', 'Fixtures'], '**On Display:** Has the Power of your strongest card in the other rooms, not counting bonuses.', {
  display: { power: (g, s, t) => (t.uid === s.uid ? moonlight(g, s, s.room) : 0) },
  outlook: (g, c, room) => { if (room < 0 || c.revealed) return undefined; const n = moonlight(soon(g, c, room), c, room); return { text: tr('Would have {n} Power here', { n }), good: n > 0 }; },
});
card('night', 'Night', 4, 5, ['Nocturne', 'Fixtures'], '**On Display:** Your Hour’s end abilities here happen twice.', { display: {} });
/** With nothing left, Loki breaks free. */
const loose = (g: Game, c: Card) => { if (c.once || c.room < 0 || g.power(c) > 0) return; c.once = true; g.buff(c, Math.max(0, -2 * c.mod)); };
card('loki', 'Loki', 3, 6, ['Nocturne', 'Solitude'], '**Hour’s end:** −2 Power, until this has 0 Power or less. Then it gains back double what it has lost, once.', {
  hour: (g, c) => { if (c.once) return; g.buff(c, -2); loose(g, c); },
  onAnyWeakened: (g, c, x) => { if (x.uid === c.uid) loose(g, c); },
});
card('world-serpent', 'The World Serpent', 6, 4, ['Grand Works', 'Fixtures', 'Patrons'], '**On Display:** Its Power counts in all three rooms.', {
  display: { room: (g, s, room) => (room === s.room ? 0 : g.power(s)) },
});
// ---- The last day of the year ----------------------------------------------------------------------------------

card('hagglers', 'The Hagglers', 2, 2, ['Fixtures', 'Candlelight'], '**On Display:** Cards in your hand with less printed Power than printed Cost cost 1 less, down to 1.', {
  // A Sketch has no Power printed on it at all.
  display: { cost: (g, _, t) => { const [cost, power] = printedOn(t); return !g.isSketch(t) && power < cost ? -1 : 0; } },
});
card('guide-of-souls', 'The Guide of Souls', 6, 6, ['Vanitas', 'Revenants'], 'When this is discarded or **buried**, it returns to your hand with +2 Power. **Unveil:** **Exhume** a random lost card in another random room. Its Power becomes the same as this one’s.', {
  digs: true, outlook: (g, c) => (c.revealed ? undefined : heap(g, c)),
  onDiscarded: (g, c) => { if (g.give(c.owner, c)) g.buff(c, 2); },
  unveil: (g, c) => {
    const x = g.pick(g.graves(c.owner).filter((a) => a.uid !== c.uid)), r = g.pick(g.otherRooms(g.spot(c)).filter((i) => g.hasSpace(i, c.owner)));
    // It has that Power before its own Unveil happens.
    if (x && r !== undefined) g.exhume(x, r, x.owner, () => g.setPower(x, g.power(c)));
  },
});
card('great-comet', 'The Great Comet', 7, 4, ['Vanitas', 'Grand Works'], 'When this is discarded or **buried**, it returns to your hand with +4 Power and costs 1 less.', {
  onDiscarded: (g, c) => { if (g.give(c.owner, c)) { g.buff(c, 4); g.recost(c, -1); } },
});
card('garden-of-death', 'The Garden of Death', 1, 2, ['Vanitas', 'Revenants'], '**Unveil:** **Bury** the lowest-Cost card in both decks.', {
  unveil: (g, c) => { for (const side of [c.owner, other(c.owner)]) for (const x of g.one(g.least(g.player(side).deck, (a) => a.cost))) g.bury(side, x); },
});
// ---- Gustav Klimt ----------------------------------------------------------------------------------------------

card('the-kiss', 'The Kiss', 4, 7, ['Meddlers', 'Solitude'], '**Touch:** This and your lowest-Cost other card here become one, with the Power of both and that card’s ability. If that’s an **Unveil**, it happens again.', {
  touch: (g, c) => { for (const x of g.one(g.least(g.allies(c), (a) => g.price(a)))) g.fuse(c, x); },
  outlook: (g, c, room) => {
    if (c.touched || room < 0) return undefined;
    const cs = g.at(room, c.owner).filter((x) => x.uid !== c.uid), to = cs.length ? g.least(cs, (x) => g.price(x)) : [];
    return to.length ? { text: tr('Would become one with {card}', { card: named(to) }), good: true, at: to[0].uid } : { text: tr('None of your other cards is here yet') };
  },
});
card('lady-in-gold', 'The Lady in Gold', 4, 3, ['Patrons', 'Fixtures'], '**On Display:** Your other cards on the table that have gained Power have +2 Power.', {
  display: { power: (g, s, t) => (t.owner === s.owner && t.uid !== s.uid && g.grown(t) ? 2 : 0) },
  outlook: (g, c) => { if (c.revealed) return undefined; const n = g.table(c.owner).filter((x) => x.uid !== c.uid && g.grown(x)).length; return { text: trn(n, '{n} of your cards has gained Power', '{n} of your cards have gained Power'), good: n > 0 }; },
});
card('hygieia', 'Hygieia', 3, 5, ['Blight', 'Wardens', 'Fixtures'], '**On Display:** Whenever one of your other cards here loses Power, the enemy card opposite it loses as much.', { display: { passes: true } });
card('death-and-life', 'Death and Life', 5, 6, ['Vanitas', 'Revenants'], '**Unveil:** Your hand and your lost pile trade places. This counts as discarding and **Exhuming**.', {
  digs: true, unveil: (g, c) => g.turnOver(c.owner),
  outlook: (g, c) => { if (c.revealed) return undefined; const { discard, destroyed } = g.player(c.owner), n = Math.min(discard.length + destroyed.length, g.holds(c.owner)); return { text: trn(n, 'You’d get {n} lost card back', 'You’d get {n} lost cards back'), good: n > 0 }; },
});
card('tree-of-life', 'The Tree of Life', 1, 3, ['Procession', 'Patrons'], 'At the start of every hour in your hand, this costs 1 more and gains +2 Power.', {
  // The hour in which you draw it is its first one in your hand, so it starts to grow in the next.
  onDrawn: (g, c) => { c.mark = g.turn; },
  handStart: (g, c) => { if (c.mark === g.turn) return; g.recost(c, 1); g.buff(c, 2); },
});
card('dancer-in-waiting', 'The Dancer in Waiting', 6, 8, ['Grand Works', 'Candlelight'], 'Costs 1 less for each hour this has spent in your hand.', {
  handHour: (g, c) => { if (c.cost + c.costMod > 0) g.recost(c, -1); },
});
card('mother-to-be', 'The Mother-to-Be', 4, 2, ['Grand Works', 'Echo'], '**Unveil:** Takes the highest-Cost card from your hand into her care. At the start of the last hour it arrives here.', {
  unveil: (g, c) => { const cs = paintings(g, c); if (cs.length) for (const x of g.one(g.most(cs, (a) => g.costOf(a)))) g.cradle(c, x); },
  outlook: (g, c) => {
    const kept = g.player(c.owner).cradle.filter((x) => x.mark === c.uid);
    if (c.revealed) return kept.length ? { text: tr('Arrives here in the last hour: {card}', { card: named(kept) }), good: true } : undefined;
    if (g.s.hour >= g.dawn) return { text: tr('It’s the last hour already, so nothing would arrive') };
    const cs = paintings(g, c).filter((x) => x.uid !== c.uid);
    return cs.length ? { text: tr('Would take {card}', { card: named(g.most(cs, (x) => g.costOf(x))) }), good: true } : { text: tr('There’s no card in your hand to take') };
  },
});
/** The last card its owner has played, going by what they've already planned for this hour. */
const played = (g: Game, side: Side): Card | undefined => g.s.queue.filter((q) => q.side === side && q.kind === 'play').map((q) => g.find(q.uid)).filter((x) => x && !g.isSketch(x) && !g.veiler(x, x.room)).at(-1) ?? g.find(g.player(side).last);
card('lyre-player', 'The Lyre Player', 2, 2, ['Procession'], 'Whenever you play a card that costs exactly 1 more than the card you played before it, +2 Power.', {
  onAllyPlayed: (g, c, x) => { const was = g.find(g.player(c.owner).before); if (!g.isSketch(x) && was && g.price(x) === g.price(was) + 1) g.buff(c, 2); },
  outlook: (g, c) => { const x = c.room >= 0 ? played(g, c.owner) : undefined; return x && { text: tr('The next note is a card that costs {n}', { n: g.price(x) + 1 }) }; },
});
card('defiant-girl', 'The Defiant Girl', 3, 5, ['Wardens', 'Patrons'], 'When an enemy card would make this lose Power or move, that happens to the enemy card instead.', { rebounds: true });
token('sense-sight', 'Sight', 1, 1, '**Unveil:** Draw another Sense. Turn this room into a different one, at random.', { unveil: (g, c) => { nextSense(g, c); g.redecorate(g.spot(c)); } });
token('sense-hearing', 'Hearing', 1, 1, '**Unveil:** Draw another Sense. Next hour, you can move one of your other cards here.', {
  unveil: (g, c) => { nextSense(g, c); g.call(c); },
  outlook: (g, c, room) => (c.revealed && g.player(c.owner).calls.some((x) => x.by === c.uid && x.hour === g.turn && x.room === room) ? { text: tr('You can move one of your other cards here this hour'), good: true } : undefined),
});
token('sense-smell', 'Smell', 1, 1, '**Unveil:** Draw another Sense. **On Display:** Enemy cards here have −1 Power.', {
  unveil: nextSense, display: { power: (_, s, t) => (t.owner !== s.owner && t.room === s.room ? -1 : 0) },
});
token('sense-taste', 'Taste', 1, 1, '**Unveil:** Draw another Sense. You have +1 candle next hour.', { unveil: (g, c) => { nextSense(g, c); g.candles(c.owner, 1); } });
token('sense-touch', 'Touch', 1, 1, '**Touch:** Draw My Only Desire. It costs 1 less.', {
  touch: (g, c) => {
    const p = g.player(c.owner), lady = (x: Card) => x.def === 'desire', low = p.deck.find(lady);
    g.recost(p.hand.find(lady) ?? (low && g.draw(c.owner, low)), -1);
  },
});

token('lamp-demon', 'Lamp Demon', 1, 6, 'Keep the lamp full and he’ll be no trouble at all.');
token('goose', 'Goose', 1, 1, 'Follows the Goose Girl.');
token('crying-spider', 'Crying Spider', 0, -2, '**Hour’s end:** If your side here is full, this is destroyed.', { hour: (g, c) => { if (!g.hasSpace(g.spot(c), c.owner)) g.destroy(c, c); } });
token('reveller', 'Reveller', 1, 2, 'Here for the party.');
token('hex', 'Hex', 1, -1, 'At the end of each hour, a random other card in your hand loses 1 Power.', {
  handHour: (g, c) => g.buff(g.pick(paintings(g, c).filter((x) => x.uid !== c.uid)), -1),
});
token('pig', 'Pig', 2, 3, 'It used to be somebody.');
token('skeleton', 'Skeleton', 1, 3, 'Nobody told it to lie still.');
token('shade', 'Shade', 2, 0, 'A passenger for the island.');
token('cub', 'Cub', 1, 1, 'Never far from its mother.');
token('stroller', 'Stroller', 1, 1, 'Out for some air.');
token('wild-hunt', 'The Wild Hunt', 3, 0, 'Whenever you **Gather**, every copy of this grows and can move next hour.', { mobile: 'gathered' });
token('rune-ash', 'Rune of the Ash', 1, 0, 'Give your weakest card here +2 Power. The One-Eyed Wanderer gains +1 Power.', {
  sketch: (g, c) => { g.buffEach(g.one(g.weakest(mine(g, c))), 2); for (const w of [...g.table(c.owner), ...hand(g, c)]) if (w.def === 'rune-wanderer') g.buff(w, 1); },
});
token('rune-wolf', 'Rune of the Wolf', 1, 0, '**Repaint** your weakest card here.', { sketch: (g, c) => { for (const a of g.one(g.weakest(mine(g, c)))) g.repaint(a); } });
token('rune-steed', 'Rune of the Steed', 1, 0, 'Turn this room into a different one, at random. Next hour, you can move one of your cards away from here.', {
  sketch: (g, c) => { g.redecorate(g.spot(c)); g.call(c, true); },
});
token('salt-dragon', 'The Salt Dragon', 0, 1, '**Hour’s end:** Give a random other card of yours here +1 Power. Whenever this gains Power, your other cards here gain as much.', {
  hour: (g, c) => g.buff(g.pick(g.allies(c)), 1), onGrow: (g, c, n) => g.share(c, n),
});
token('wawel-dragon', 'The Wawel Dragon', 3, 15, 'It ate everything it was given, until a cobbler gave it sulphur.');
token('rose', 'Rose', 0, 0, 'It grew where the dragon’s blood fell, and it’s just as red.');
token('roc', 'The Roc', 6, 10, 'Straight out of the egg, and already carrying off sailors.');
const RUNES = ['rune-ash', 'rune-wolf', 'rune-steed'];

/** Cards that other cards make, so a card's info can show them. */
export const MAKES: Record<string, string[]> = {
  desire: SENSES, ...Object.fromEntries(SENSES.map((id) => [id, ['desire']])), scheherazade: TALES, mephistopheles: ['pact'], sibyl: PROPHECIES, 'rune-wanderer': RUNES, 'rocs-egg': ['roc'], 'salt-boy': ['salt-dragon'], 'wawel-cave': ['wawel-dragon'], 'georges-dragon': ['rose'], simoom: ['rubble'], 'king-of-kings': ['rubble'],
  'bewitched-man': ['lamp-demon'], 'goose-girl': ['goose'], 'smiling-spider': ['crying-spider'], 'owl-crone': ['hex'], 'carnival-crowd': ['reveller'], 'bone-spectre': ['skeleton'], reaper: ['skeleton'], 'skeleton-painter': ['skeleton'], 'mother-bear': ['cub'],
  'heavy-basket': ['basket-monsters', 'basket-light'], 'woman-on-his-back': ['lamp-demon'], 'tengu-pupil': ['yoshitsune'], sorceress: ['pig'], stonebreaker: ['rubble'], sisyphus: ['rubble'], samson: ['rubble'], 'picture-dealer': ['unsold-canvas'], 'sleeping-king': ['king-arthur'],
  ...Object.fromEntries('hunt-hounds wolf-rider headless-horseman night-rider triumph-of-death hunt-leader erlking call-the-hounds'.split(' ').map((id) => [id, ['wild-hunt']])),
};

for (const id of 'lute-player ballet-master snake-charmer great-wave girl-on-the-swing lady-adrift storm-tiger flying-dutchman oniji trojan-horse tomomori woman-on-his-back fujin kaguya'.split(' ')) list.find((c) => c.id === id)!.shifts = true;

// What cards in your hand show about themselves. Both look at the table as it would be once the cards you've already planned are up.
const ahead = (side: 'mine' | 'theirs'): CardDef['met'] => (g, c, room) => soon(g, c, room).winning(room) === (side === 'mine' ? c.owner : other(c.owner));
const joined: CardDef['met'] = (g, c, room) => g.count(room, c.owner) > 0, first: CardDef['met'] = (g, c, room) => g.count(room, c.owner) === 0;
const held: CardDef['met'] = (g, c) => hand(g, c).some((x) => x.uid !== c.uid);
const thrifty = (g: Game, c: Card, room: number) => g.player(c.owner).candles - g.costOf(c, room) <= 0;
const MET: Record<string, CardDef['met']> = {
  'flea-wraith': joined, vulcan: joined, minotaur: joined, 'hooded-friar': first, narcissus: first, unicorn: first,
  'insolent-letter': (g) => raises(g) === 2, cardsharp: (g) => raises(g) > 0,
  'court-fool': ahead('theirs'), kidomaru: ahead('theirs'), pearl: ahead('mine'), 'laughing-cavalier': ahead('mine'), 'treasure-ship': ahead('mine'),
  ragpicker: held, miser: held, 'ship-of-fools': held, 'idle-philosopher': (g, c) => g.player(c.owner).playedThisHour === 0,
  alchemist: (g, c, room) => soon(g, c, room).at(room, c.owner).some((x) => x.uid !== c.uid && g.raw(x) < 6),
  'potato-supper': (g, c, room) => !soon(g, c, room).hasSpace(room, c.owner), 'three-graces': (g, c, room) => g.count(room, c.owner) === 2, 'lone-shell': (g, c, room) => g.count(room, c.owner) === 1,
  'plate-ghost': (g, c, room) => soon(g, c, room).total(room, c.owner) < 10, 'candle-thief': (g, c) => g.player(other(c.owner)).purse > g.s.hour,
  'blind-leading': thrifty, 'sudden-shower': (g, c, room) => thrifty(g, c, room) && hand(g, c).some((x) => x.uid !== c.uid && g.costOf(x) > 0),
  // These only count something, so there's nothing to wait for.
  magi: () => false,
};
const stat = (k: keyof Player['stats'], each = 1): CardDef['gains'] => (g, c) => each * g.player(c.owner).stats[k];
const GAINS: Record<string, CardDef['gains']> = {
  'mad-meg': (g) => 2 * (g.s.players[0].stats.destroyed + g.s.players[1].stats.destroyed), 'pale-horse': stat('destroyed', 3), 'prima-ballerina': stat('returned', 3), 'cantina-dancer': stat('unveils'),
  'memento-mori': stat('discarded', 2), 'print-collector': stat('sketches', 2), 'white-bull': stat('repaints', 2), 'boy-in-red': stat('distorts'), horatii: stat('duels', 2), voivode: stat('drained'), derby: stat('full'),
  'harvest-king': (g, c) => 2 * new Set([...soon(g, c, -1).table(c.owner), c].map((x) => g.price(x))).size,
  bookworm: (g, c) => hand(g, c).filter((x) => x.uid !== c.uid).length,
  'night-market': (g, c) => g.player(c.owner).purse, mammon: (g, c) => 3 * Math.max(0, g.player(c.owner).candles - g.costOf(c)),
  'old-troll': (g, c) => g.crowd(c.owner), 'ruin-gazer': (g, c) => 2 * g.player(other(c.owner)).deck.length, accomplice: (g, c) => 2 * g.player(other(c.owner)).hand.length,
  'medal-man': (g) => 2 * raises(g),
};
for (const [id, met] of Object.entries(MET)) list.find((c) => c.id === id)!.met = met;
for (const [id, gains] of Object.entries(GAINS)) list.find((c) => c.id === id)!.gains = gains;

export const COLLECTION: CardDef[] = list.filter((c) => !c.token);
/** Cards that hang on a wall, and cards that are used once. */
export const PAINTINGS: CardDef[] = COLLECTION.filter((c) => !c.sketch);
/** The ones that can turn up by chance. */
export const STRAYS: CardDef[] = PAINTINGS.filter((c) => !c.kept);
export const SKETCHES: CardDef[] = COLLECTION.filter((c) => c.sketch);
/** Those, and the ones that only other cards bring. */
const EVERY_SKETCH: CardDef[] = list.filter((c) => c.sketch);
export const TOKENS: CardDef[] = list.filter((c) => c.token);
export const CARDS: Record<string, CardDef> = Object.fromEntries(list.map((c) => [c.id, c]));
for (const id of 'flea-wraith vulcan hungry-lion david polyphemus king-solomon saturn minotaur anatomist red-dragon sardanapalus premature-burial pact last-sword wawel-cave georges-dragon'.split(' ')) CARDS[id].upsets = true;
/** The Animal tag. It's a list chosen by hand, not every card with an animal in its painting. */
for (const id of (
  'caterpillar chameleon emperor-moth hunt-hounds consequences young-hare smiling-spider winter-crow chained-goldfinch regatta-dog threatened-swan magpie drowning-dog '
  + 'storm-tiger mother-bear rhinoceros hungry-lion monarch-of-the-glen pig goose'
).split(' ')) CARDS[id].animal = true;
/** The Dragon tag, chosen by hand as well. */
for (const id of 'hydra cloud-dragon red-dragon festival-dragon ryujin gorynych leviathan fuji-dragon cetus fafner georges-dragon salt-dragon wawel-dragon'.split(' ')) CARDS[id].dragon = true;
const bare: Record<string, CardDef> = {};
/** What is left of a card once it has turned to stone. */
export function stoned(id: string): CardDef {
  const { name, cost, power, text, tags, token } = CARDS[id];
  return (bare[id] ??= { id, name, cost, power, text, tags, token, plain: true });
}
const dreams: Record<string, CardDef> = {};
/** A card with another's abilities: it only keeps its own name, art, Cost and Power. */
export function dreamt(id: string, dream: string): CardDef {
  const { name, cost, power, tags, token } = CARDS[id];
  return (dreams[`${id} ${dream}`] ??= { ...CARDS[dream], id, name, cost, power, tags, token, dreams: dream });
}
const extras: Record<string, CardDef> = {};
/** A card with an augment on top of its own abilities, so it's never one with none. Its text stays the same: the augment's own line is printed below it. */
export function augmented(d: CardDef, id: string | undefined): CardDef {
  const a = id && AUGMENTS[id];
  return a ? (extras[`${d.id} ${d.dreams ?? ''} ${id}`] ??= { ...d, ...a.rules?.(d), tags: d.tags.filter((t) => t !== 'Still Lifes'), plain: false, later: d.later || a.lasts, extra: id }) : d;
}
const read: Record<string, CardDef> = {};
/** What a card says right now, with its augment and the abilities it's dreaming of or the tarot card it's showing. */
export function saying(c: Card): CardDef {
  const d = augmented(c.dream ? dreamt(c.def, c.dream) : CARDS[c.def], c.extra), omen = d.tarot && c.omens.split(' ')[0];
  if (!omen) return d;
  const { name, text } = ARCANA[omen];
  return (read[`${c.def} ${c.dream} ${c.extra ?? ''} ${omen}`] ??= { ...d, omen, text: tr('**Unveil:** {omen}. {text}', { omen: name, text }) });
}
/** The Cost and Power printed on a card, or painted over those in a draft. */
export const printedOn = (c: Card): [cost: number, power: number] => c.printed ?? [CARDS[c.def].cost, CARDS[c.def].power];
/** Names and texts have changed, so the cards worked out from them have to be worked out again. */
export function reread(): void { for (const made of [bare, dreams, extras, read]) for (const k of Object.keys(made)) delete made[k]; }
/** Stand-in for a card the viewer isn't allowed to see. */
CARDS.hidden = { id: 'hidden', name: 'Face-down card', cost: 0, power: 0, text: '', tags: [], token: true };
