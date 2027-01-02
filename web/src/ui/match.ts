import { lang, tr, trn } from '../lang';
import { AUGMENTS } from '../engine/augments';
import { ARCANA, type CardDef, CARDS, SENSES, WISHES } from '../engine/cards';
import { DARK_ROOM, ROOMS } from '../engine/rooms';
import { Game, cloneState } from '../engine/game';
import { HOUSE } from '../engine/house';
import { type Card, type Clash, type GameEvent, type Intent, isPlayedOut, type Side, type State, HOURS, ROOM_SPACES, lastLost, other } from '../engine/types';
import { log } from '../net/backend';
import { Bench } from '../net/bench';
import { TURN } from '../net/protocol';
import type { Live, Table } from '../net/table';
import { prepare } from './acts/stage';
import { gather } from './acts/sounds';
import { troupe } from './acts/troupe';
import { cabinet, pickCard, pickRoom } from './cabinet';
import { candleNote, chronicle } from './chronicle';
import { artUrl, back, CLASH_ICON, defOf, describe, face, hideTip, infoFor, lookOf, medal, type Numbers, showCard, showRoom, textOf, tipFor, wordsOf } from './card';
import { burn, layFire } from './fire';
import { shrink } from './fit';
import { bend, carry, ghost, land, paintIn, roll, settle as arrive, stow, tilt, toss, travel, turn } from './motion';
import { type Fate, openPiles, pile } from './piles';
import { drape } from './drape';
import { h, iconButton, minus, modal, signed, sleep } from './dom';
import { mentions, rules } from './keywords';
import { flick, type Paint } from './brush';
import { gleam, shine, sink } from './light';
import { type CardShift, cutOf, Ledger, type Parts, partsOf, type RoomShift, same } from './ledger';
import { icon, type IconName } from './icons';
import { still } from './live';
import { FAMOUS, lasting, type Lot, offered, played, price } from './idle';
import { florins, settle } from './meta';
import { museumName } from './museum';
import { options } from './options';
import { music, sound } from './sound';
import { save, store } from './store';
import { stakes } from './stakes';
import { promotions } from './studio';
import { tagName } from './tags';
import { gauze, shroud, stirVeil } from './veil';
import { reasons } from './why';

const SPEED = { relaxed: 1.45, normal: 1, quick: 0.5 };
/** Before the reveals: how long after each other the opponent's cards are laid, and how long everything then lies still, face down. */
const LAY = 280, STILL = 1000;
/** Events that start a new beat. Clicking skips ahead to the next one. */
const BEATS = new Set(['hour', 'open', 'lock', 'reveal', 'touch', 'commission', 'end']);

/** What somebody at your side can see of the table. */
export interface Scene {
  root: HTMLElement;
  hour: number;
  /** An hour is being played out. */
  busy: boolean;
  raised: boolean;
  plan: { card: string; room: number }[];
  /** Where something is on the screen. */
  find(what: string): DOMRect[];
}
/** Somebody at your side who explains what to do, and lets you do nothing else. Only the tutorial has one. */
export interface Coach {
  /** The table has been drawn. */
  look(now: Scene): void;
  /** Whether you may do this now. If not, they've already said so. */
  may(what: 'play' | 'end' | 'raise', card?: string, room?: number): boolean;
  /** You've gone to the door. */
  leave(): void;
  /** The match is over. It counts for nothing, so this takes the place of the result. */
  over(): void;
}

/** What surrounds a match: the deck's name, where it leads, and what else a result means. */
export interface Setting {
  deckName: string;
  /** A picture of whoever sits across the table, and their whole name if there isn't room for it there. */
  face?: string;
  fullName?: string;
  leave(): void;
  again(): void;
  /** The rival across the table, by the name of their deck, if they came to your door. Beating them then counts for the guest book. */
  rival?: string;
  /** What to call the place `leave` goes to. */
  home: string;
  /** The match starts once this is done, such as a curtain that has to open first. */
  ready?: Promise<void>;
  /** Hears the result (null for a draw). Can add a note to the result window, or news at the top of it, and rename the button that carries on, which may be all that's left to do. */
  finished?(won: boolean | null): { note?: HTMLElement; news?: HTMLElement; next: string; last: boolean } | undefined;
  coach?: Coach;
}

export function matchScreen(table: Table, deck: string[], { deckName, face: sitter, fullName, leave, again, home, ready, finished, coach, rival }: Setting): HTMLElement {
  const me = table.side, foe = other(me);
  /** In the testing room both sides are yours, and everything on the table can be changed. */
  const bench = table instanceof Bench ? table : null;
  /** Whether you decide what this card does. */
  const ours = (c: Card) => c.owner === me || !!bench;
  let view: State;              // the last state the table told us about
  let plan: Intent[] = [];
  let busy = true;
  let selected: number | null = null;
  let over = false;
  let hurry = false;
  /** Your turn is with the match server, and hasn't been played out yet. While you're asking for it back, this is when you asked. */
  let sent: false | 'in' | number = false;
  let pressed = 0;
  /** An hour is being played out right now. Against another person you can also be busy because you're waiting for their turn. */
  let watching = false;
  /** Something is being shown in the middle of your planning, so what you've planned stays on the table. Only in the testing room. */
  let meanwhile = false;
  /** What came in from the other player while an hour was still being shown. */
  const later: (() => void)[] = [];

  // ---- fixed furniture --------------------------------------------------------------------------
  const foeHand = h('div.foe-hand', { 'aria-label': tr('Opponent’s hand') });
  // Only against another person: they've lost the connection.
  const foeIs = h('span.foe-is', { hidden: true, title: tr('Lost the connection') }, icon('door'));
  /** A little sign by each name that says in words who reveals first this hour. The lantern stands with whoever does. */
  const orderSign = () => h('span.first', { title: tr('Whoever is winning reveals first. If nobody is, it’s up to chance.') }, icon('lantern'), h('span'));
  const order = [orderSign(), orderSign()];
  const foeName = h('div.who.theirs', null, h('div.sitter', null, sitter && h('span.portrait', null, h('img', { src: artUrl(sitter), alt: '' })), foeIs, h('b', { title: fullName }, table.opponent), order[foe]), foeHand);
  const myName = h('div.who.mine', null, order[me], h('b', null, museumName()));
  const handBox = h('div.hand', { 'aria-label': tr('Your hand') });
  const caption = h('p.caption', { 'aria-live': 'polite' });

  // A real watch from about 1790, and the button that ends the hour. The night runs from one o'clock to six.
  const hourHand = h('i.hand-hour'), minuteHand = h('i.hand-minute');
  /** How much of your minute is gone, from 0 to 1. It stays 0 against a bot. */
  let spent = 0;
  /** Set the time. `part` is how far through the hour we are, from 0 to 1: the reveals against a bot, and your minute against another person. */
  const setClock = (hour: number, part = 0) => { hourHand.style.rotate = `${(hour + part) * 30}deg`; minuteHand.style.rotate = `${(hour + part) * 360}deg`; };
  const endLabel = h('b', null, tr('End hour'));
  const endBtn = h('button.clock', { onclick: () => (sent ? takeBack() : submit()) }, h('span.dial', null, hourHand, h('i.hub'), minuteHand), endLabel);
  const hourCount = h('span.tally');
  const candles = h('div.candles', { role: 'img' }), candleCount = h('span.tally', { 'aria-hidden': 'true' });
  const undoBtn = iconButton('undo', tr('Undo'), () => { if (bench) goBack(); else plan.pop(); selected = null; sound.back(); draw(); });
  const clearBtn = bench && iconButton('broom', tr('Clear all'), () => clearAll());
  const drawer = bench && cabinet((e, def) => pull(e, def));

  // Stake: a pile of coins on a mat you press to raise, with a florin beside it for each player who has.
  const stake = stakes(() => root, {
    me, opponent: table.opponent, pace: (ms) => ms * SPEED[store.pace], say: (text) => say(text),
    from: (side) => (side === me ? myName : foeName.querySelector('.portrait') ?? foeName).getBoundingClientRect(),
  });
  const seals = [h('i.seal'), h('i.seal')];
  seals[foe].classList.add('theirs'); seals[me].classList.add('mine');
  seals[foe].title = tr('{opponent} raised', { opponent: table.opponent }); seals[me].title = tr('You raised');
  /** The Genie has made your florins safe, and twice as many if you win. */
  const luck = h('span.luck', { hidden: true }, h('img', { src: artUrl('wish.fortune'), alt: '' }));
  const raiseBtn = h('button.stake', { onclick: () => raise() }, stake.coins, stake.now, h('span.raise-chip', null, icon('arrow'), '×2'));
  const leaveBtn = iconButton('door', bench ? home : tr(coach ? 'Leave the tutorial' : 'Retreat'), () => (bench ? leave() : coach ? coach.leave() : askRetreat()));
  const optionsBtn = iconButton('gear', tr('Options'), () => options());
  /** What both sides have turned over, by the number of each card. One that goes back into their hand can't be seen any more at the end. */
  const shownBy: Record<number, string> = {};
  const chron = chronicle(me, table.opponent);
  // The house rule hangs over the table for as long as the match lasts. Whatever it gives comes from here.
  const houseSign = h('div.house', { hidden: true });

  // Everything that isn't in play: what's left to draw, and what's been lost. Click to look through it.
  const piles = [0, 1].map((side) => ({
    deck: pile('deck', tr('Deck'), () => showPiles(side as Side, 'deck')),
    lost: pile('lost', tr('Lost'), () => { const top = view && lastLost(view, side as Side); showPiles(side as Side, top && view.players[side].discard.includes(top) ? 'discard' : 'destroyed'); }),
    banished: pile('banished', tr('Banished'), () => showPiles(side as Side, 'banished')),
  }));
  foeName.append(h('div.piles', null, piles[foe].deck.el, piles[foe].lost.el, piles[foe].banished.el));
  /** Whether the deck can fill the portfolio at all. If not, it stays off the table until something else does. */
  const sketches = deck.some((id) => CARDS[id]?.sketch);
  const showPiles = (side: Side, tab: Fate) => { if (view && (!busy || over)) { hideTip(); sound.pick(); openPiles(current().s, side, me, { name: deckName, cards: deck }, side === me ? tab : tab === 'deck' ? 'discard' : tab); } };
  const deckRect = (side: Side) => piles[side].deck.el.querySelector('.stack')!.getBoundingClientRect();
  const lostRect = (side: Side, kind: 'lost' | 'banished' = 'lost') => piles[side][kind].el.querySelector('.stack')!.getBoundingClientRect();

  const bays = [0, 1, 2].map((r) => {
    const name = h('b'), text = h('span'), sign = h('span.wording', null, name, text);
    const scores = [h('span.score', null, h('i', null, '0')), h('span.score', null, h('i', null, '0'))];
    const rows = [h('div.row-cards'), h('div.row-cards')];
    const plate = h('button.plate', { onclick: () => { const d = ROOMS[view.rooms[r].def]; if (d && !busy) showRoom(d, bench ? () => replaceRoom(r) : undefined); } }, sign);
    // Sketches hang from pins on the picture itself, so they don't take a space from either side.
    const pins = [h('div.pins'), h('div.pins')];
    pins[foe].classList.add('theirs'); pins[me].classList.add('mine');
    // Lights up in the hour that this room does something at the end of, and says so once it's over.
    const soon = h('span.soon', { hidden: true });
    const scene = h('div.scene', null, h('div.drapes', null, h('i'), h('i')), h('i.gloom', { 'aria-hidden': 'true' }), plate, scores[foe], scores[me], soon, pins[foe], pins[me]);
    // A long rule is written smaller, so it never runs off the picture.
    const fit = () => { if (scene.clientHeight) shrink(sign, scene.clientHeight - parseFloat(getComputedStyle(plate).bottom) - 12 - soon.offsetHeight); };
    new ResizeObserver(fit).observe(scene);
    scores[foe].classList.add('theirs'); scores[me].classList.add('mine');
    rows[foe].classList.add('theirs'); rows[me].classList.add('mine');
    const drop = h('button.drop', { hidden: true, onclick: () => tryAct(r) }, tr('Play here'));
    // What this room would do to the card you're holding, or why it won't take it.
    const notes = h('div.notes', { role: 'status' });
    const el = h('section.bay.dark', { 'data-room': r }, rows[foe], scene, rows[me], notes, drop);
    el.addEventListener('click', (e) => { if (selected !== null && !busy && !over && !(e.target as Element).closest('.card, .plate, .drop')) tryAct(r); });
    if (bench) el.addEventListener('contextmenu', (e) => {
      const on = e.target as Element;
      if (on.closest('.card')) return;
      e.preventDefault(); e.stopPropagation(); hideTip();
      if (on.closest('.plate')) plate.click(); else goose(r, halfAt(r, e.clientY));
    });
    return { el, name, text, fit, scene, soon, scores, rows, pins, notes, says: '', said: '', drop, was: [0, 0], claim: null as Side | null };
  });
  const touchBtn = h('button.touch-now', { onclick: () => tryTouch() }, icon('touch'), tr('Touch#do'));

  const furniture = ['far-wall', 'oak', 'velvet', 'rail', 'warmth', 'candlelight'].map((x) => h(`i.${x}` as 'i', { 'aria-hidden': 'true' }));
  // The photograph of the wall, over and over, from the middle to both sides.
  furniture[0].append(...[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((k) => { const x = h('i'); x.style.setProperty('--k', String(k)); return x; }));
  layFire(); prepare();
  const wall = h('div.bays', null, ...bays.map((b) => b.el));
  const root = h(`main.match${bench ? '.bench' : ''}` as 'main', null, ...furniture,
    h('header.lintel', null, foeName, houseSign, h('div.right', null, chron.button, optionsBtn, leaveBtn)),
    wall,
    drawer?.el ?? null,
    chron.el,
    caption,
    h('footer.sill', null,
      h('div.belongings', null,
        h('div.piles', null, piles[me].deck.el, piles[me].lost.el, piles[me].banished.el),
        // Nothing is at stake in the testing room, so the cabinet's key lies there instead.
        drawer ? h('div.stakes', null, myName, drawer.key) : h('div.stakes', null, myName, h('div.purse', null, seals[me], raiseBtn, seals[foe], luck, stake.soon))),
      handBox,
      h('div.go', null, h('div.supply', null, candles, h('div.row', null, candleCount, undoBtn, clearBtn)), h('div.time', null, hourCount, endBtn))),
    touchBtn);

  // ---- cards ------------------------------------------------------------------------------------
  interface Held { el: HTMLButtonElement; leaf: HTMLElement; front: HTMLElement | null; key: string; card: Card; shown: boolean; n?: Numbers }
  const held = new Map<number, Held>();

  /** Whose turn something you've planned belongs to. That's always yours, except in the testing room. */
  const sideOf = (g: Game, i: Intent): Side => (bench ? g.find(i.uid)?.owner ?? me : me);
  const current = (): Game => {
    const g = new Game(cloneState(view));
    if (!busy) plan = plan.filter((i) => g.stage(sideOf(g, i), i));
    // While your turn waits for the other player's, its cards stay where you put them.
    else if ((table.live && !watching) || meanwhile) for (const i of plan) g.stage(sideOf(g, i), i);
    return g;
  };
  /** The match as it would be without one of your planned cards. */
  const without = (uid: number): Game => {
    const g = new Game(cloneState(view));
    for (const i of plan) if (i.uid !== uid) g.stage(sideOf(g, i), i);
    return g;
  };

  function elementFor(c: Card): Held {
    let x = held.get(c.uid);
    if (x) return x;
    const leaf = h('span.leaf'), el = h('button.card', { type: 'button' }, leaf);
    x = { el, leaf, front: null, key: '', card: c, shown: false };
    tilt(el, leaf);
    held.set(c.uid, x);
    const mine = x;
    tipFor(el, () => (mine.shown && !dragging && !busy ? { def: defOf(mine.card), n: mine.n } : null));
    infoFor(el, () => (mine.shown ? { def: defOf(mine.card), n: mine.n, swap: swapOf(mine) } : null));
    el.addEventListener('pointerdown', (e) => startDrag(e, mine));
    el.addEventListener('click', () => { if (!justDragged) tap(mine); });
    return x;
  }

  /** What ongoing effects give each card and room, as far as the player has been shown. Only used while an hour plays out. */
  const ledger = new Ledger();
  /** And what your cards on the table take off the Cost of a card in your hand. */
  const toldCuts = new Map<number, Parts>();
  const seenOf = (g: Game, c: Card): Parts => (c.room < 0 || !c.revealed ? new Map() : busy ? ledger.parts(c.uid) : partsOf(g, c));

  /** What the room stops a card from doing. Once it's face up, its Unveil and anything the room did to it are in the past. */
  const offOf = (g: Game, c: Card): Clash[] => (c.room < 0 || c.def === 'hidden' ? []
    : g.clashes(c, c.room).filter((x) => !c.revealed || ['display', 'pinned'].includes(x.what)));

  /** How things stand for a card in a room. Says nothing when its ability won't happen there anyway, or only at the very end. */
  const outlookOf = (g: Game, c: Card, room: number) => (room >= 0 && g.clashes(c, room).some((x) => !['pinned', 'doom', 'cross', 'back', 'spared', 'duel'].includes(x.what)) ? undefined : defOf(c).outlook?.(g, c, room) ?? growth(g, c));
  /** What a card that counts something would gain, while it's in your hand. */
  const growth = (g: Game, c: Card): { text: string; good?: boolean; at?: number } | undefined => { const n = c.room < 0 && ours(c) ? defOf(c).gains?.(g, c) : undefined; return n === undefined ? undefined : { text: tr('Would gain +{n} Power right now', { n }), good: n > 0 }; };
  /** Whether a card in your hand could be played right now with what it asks for being true: in this room, or in any of them. */
  const lit = (g: Game, c: Card, room?: number): boolean => {
    const d = defOf(c);
    if (!d.met && (!d.outlook || d.gains)) return false;
    return (room === undefined ? [0, 1, 2] : [room]).some((r) => {
      if (g.whyNotPlay(c.owner, c, r) || g.clashes(c, r).some((x) => !['doom', 'cross', 'back', 'duel'].includes(x.what))) return false;
      return d.met ? d.met(g, c, r) : !!d.outlook!(g, c, r)?.good;
    });
  };
  const numbers = (g: Game, c: Card): Numbers => {
    const d = defOf(c), seen = seenOf(g, c), own = g.raw(c);
    // A discount is only on the card once it has been seen arriving.
    const cut = busy && c.room < 0 && c.owner === me && c.def !== 'hidden' && !same(cutOf(g, c), toldCuts.get(c.uid)) ? held.get(c.uid)?.n?.cost ?? g.costOf(c, undefined, false) : undefined;
    const name = (from: string) => (from === 'room' ? ROOMS[g.s.rooms[c.room].def].name : from === 'house' ? tr('House rule: {rule}', { rule: g.house?.name ?? '' }) : from === 'extra' ? AUGMENTS[c.extra ?? '']?.name ?? tr('Its own ability') : from === String(c.uid) ? tr('Its own ability') : CARDS[g.find(Number(from))?.def ?? '']?.name ?? tr('A card that has left'));
    return {
      power: [...seen.values()].reduce((a, n) => a + n, own), printed: d.power, cost: c.room >= 0 ? Math.max(0, c.cost + c.costMod) : cut ?? g.costOf(c), printedCost: d.cost, live: c, off: offOf(g, c), kept: c.room >= 0 && c.owner !== me && g.player(c.owner).cradle.some((x) => x.mark === c.uid), count: d.display?.claims && c.def !== 'hidden' ? `${g.player(c.owner).senses.length}/${SENSES.length}` : undefined, gains: c.room < 0 && ours(c) && c.def !== 'hidden' ? d.gains?.(g, c) : undefined, outlook: () => (busy || over || c.owner !== me || c.def === 'hidden' ? undefined : outlookOf(g, c, c.room)),
      why: () => {
        // Every change is a line of its own, as long as the separate ones add up to what has been shown so far.
        const apart = c.room >= 0 && c.revealed ? g.parts(c).map(({ n, from }) => [typeof from === 'string' ? from : String(from.uid), n] as [string, number]) : [], sums = new Map<string, number>();
        for (const [from, n] of apart) sums.set(from, (sums.get(from) ?? 0) + n);
        return [...reasons(c), ...[...seen].flatMap(([from, n]) => (sums.get(from) === n ? apart.filter((x) => x[0] === from) : [[from, n] as [string, number]])).map(([from, n]) => [name(from), n] as [string, number])];
      },
    };
  };

  /** Give a card the face it should have now. Returns the one it had, if that was different. */
  function dress(x: Held, c: Card, n: Numbers, visible: boolean): HTMLElement | null {
    const key = visible ? [c.def, c.dream, c.extra, c.lent, c.claimed, c.omens.split(' ')[0], c.omens && c.mark, c.owner, c.wears, c.room >= 0, n.power, n.cost, c.snuffed, c.touched, c.veiled, c.progress, c.done, c.stone, c.risen, c.wish, n.count, n.gains, ...(n.off ?? []).map((o) => o.what)].join() : `back${c.owner}`, was = x.front;
    x.n = n;
    if (x.key === key) return null;
    const next = visible ? face(defOf(c), n, false, c.owner === me) : back(c.owner === me);
    if (was) was.replaceWith(next); else x.leaf.prepend(next);
    x.key = key; x.front = next;
    return was;
  }

  /** What it says about a room that somebody wins whatever the Power there. */
  const wonBy = (g: Game, r: number, side: Side) => tr(side === me ? 'Yours, whatever the Power: {card}' : 'Theirs, whatever the Power: {card}', { card: CARDS[g.claimant(r, side)?.def ?? '']?.name ?? '' });

  /** And about a room that's level when somebody wins ties. */
  const tieBy = (g: Game) => { const ace = g.trump(); return ace ? tr(ace.owner === me ? 'You win ties: {card}' : 'They win ties: {card}', { card: CARDS[ace.def]?.name ?? '' }) : ''; };

  /** Put the Power of each side on the rooms. */
  function tally(g: Game): void {
    const totals = busy ? ledger.count(g) : g.totals(), ace = g.trump();
    g.s.rooms.forEach((_, r) => {
      const b = bays[r], t = totals[r];
      // During an hour, a room only changes hands this way once you've seen it happen.
      if (!busy) b.claim = g.claim(r);
      for (const side of [0, 1] as Side[]) {
        const el = b.scores[side];
        if (b.was[side] !== t[side]) {
          el.firstElementChild!.textContent = minus(t[side]);
          el.classList.remove('up', 'down'); void el.offsetWidth; el.classList.add(t[side] > b.was[side] ? 'up' : 'down');
          b.was[side] = t[side];
        }
        // A card may win its side every tie, and then the room says so.
        const tie = b.claim === null && ace?.owner === side && g.s.rooms[r].open && t[0] === t[1];
        el.classList.toggle('ahead', tie || (b.claim === null ? t[side] > t[other(side)] : side === b.claim)); el.classList.toggle('tie', tie);
        el.classList.toggle('claimed', side === b.claim);
        el.setAttribute('aria-label', [tr(side === me ? 'Your Power here: {n}' : 'Their Power here: {n}', { n: t[side] }), ...(side === b.claim ? [wonBy(g, r, side)] : tie ? [tieBy(g)] : [])].join('. '));
        el.title = side === b.claim ? wonBy(g, r, side) : tie ? tieBy(g) : '';
      }
    });
  }

  /**
   * Draw a state. Cards keep their element, so moving between zones animates from where they were, and new
   * cards come from wherever they were kept: the deck, the lost pile, or nowhere at all if they've just been made.
   */
  let lamps = { hour: 0, n: 0 }, hush: ReturnType<typeof shroud> | undefined;
  const landing = { lost: [0, 0], banished: [0, 0] };
  let drawn: State | undefined, flippedBy: number | undefined, maker: DOMRect | undefined;
  /** A new card you've just let go of in the testing room. It comes from your hand, so it isn't painted on the spot. */
  let brought: number | undefined;
  /** While the other side's cards are being laid down: how long each one waits for its turn. */
  let laying = new Map<number, number>();
  function paint(g: Game): void {
    const s = g.s, dawn = g.dawn, turned: [Held, HTMLElement][] = [], prior = drawn;
    drawn = s;
    const before = new Map<number, DOMRect>();
    for (const [uid, x] of held) if (x.el.isConnected) { before.set(uid, x.el.getBoundingClientRect()); arrive(x.el); }
    const live = new Set<number>(), still = busy || over;
    const planning = !busy || meanwhile, staged = new Set(planning ? plan.map((i) => i.uid) : []);
    const touching = new Set(!planning ? [] : plan.filter((i) => i.type === 'touch').map((i) => i.uid));

    const place = (c: Card, box: HTMLElement, at: number) => {
      live.add(c.uid);
      const x = elementFor(c);
      // A new painting on the same card: whatever the old one did for itself went with it, and isn't a loss.
      if (x.card.def !== c.def) ledger.repainted(c.uid);
      // Once the hour ends, everything played lies face down until its turn comes.
      // One that stays that way is turned back to you, and only to you.
      const visible = c.def !== 'hidden' && !(!planning && c.room >= 0 && !c.revealed && !c.veiled), inPlay = c.room >= 0, d = defOf(c), n = numbers(g, c), was = dress(x, c, n, visible);
      if (was && (x.shown !== visible || (visible && x.card.def !== c.def)) && c.uid !== flippedBy) turned.push([x, was]);
      x.card = c; x.shown = visible;
      const canMove = !still && ours(c) && inPlay && g.canMoveAtAll(c);
      const canTouch = !still && ours(c) && !g.whyNotTouch(c);
      const affordable = !inPlay && [0, 1, 2].some((r) => !g.whyNotPlay(c.owner, c, r));
      const cls = { hung: inPlay, waiting: inPlay && !c.revealed && !c.veiled, veiled: c.veiled, risen: inPlay && c.risen && visible, iced: inPlay && visible && c.ice !== undefined, staged: staged.has(c.uid), touching: touching.has(c.uid), movable: canMove, touchable: canTouch,
        selected: c.uid === selected, snuffed: c.snuffed, veils: inPlay && visible && g.veils(c), dear: !inPlay && !still && !affordable && ours(c), playable: !still && affordable && ours(c), lit: !still && affordable && ours(c) && lit(g, c) };
      if (x.el.classList.contains('dragging')) Object.assign(cls, { dragging: true });
      x.el.className = ['card', ...Object.entries(cls).filter(([, on]) => on).map(([k]) => k)].join(' ');
      x.el.setAttribute('aria-label', visible ? describe(d, n) + (canTouch ? ` ${tr('Can be touched.')}` : '') : tr('Face-down card'));
      // The Veiled Lady wears her veil for as long as she keeps cards face down.
      const veils = inPlay && visible && !!x.front && g.veils(c), worn = x.front?.querySelector(':scope > .gauze');
      if (veils && !worn) x.front!.insertBefore(gauze(String(c.uid)), x.front!.querySelector(':scope > .cost, :scope > .power')); else if (!veils) worn?.remove();
      if (box.children[at] !== x.el) box.insertBefore(x.el, box.children[at] ?? null);
    };

    s.rooms.forEach((room, r) => {
      const b = bays[r], def = room.open ? ROOMS[room.def] ?? DARK_ROOM : DARK_ROOM;
      b.el.classList.toggle('dark', !room.open);
      b.name.textContent = room.open ? def.name : tr('Dark room');
      // Only written when it changes, so an ability word the pointer is on isn't pulled out from under it.
      // With the Map-Maker in your deck you can look inside before it opens.
      const says = room.open ? def.text : ROOMS[room.def] ? tr('Opens in hour {n}. Click to look inside.', { n: g.opensAt(r) }) : tr('Opens in hour {n}', { n: g.opensAt(r) });
      if (b.says !== says) { b.says = says; b.text.replaceChildren(mentions(says)); b.fit(); }
      b.scene.style.backgroundImage = room.open ? `url("${artUrl('room.' + def.id)}")` : '';
      for (const side of [0, 1] as Side[]) {
        room.cards[side].forEach((c, i) => place(c, b.rows[side], i));
        room.sketches[side].forEach((c, i) => place(c, b.pins[side], i));
        // The Ground Spider has her web over everything the other side could play.
        b.rows[side].classList.toggle('webbed', g.netted(side));
        b.rows[side].style.setProperty('--spaces', String(g.spaces(r) ?? ROOM_SPACES)); b.rows[side].style.setProperty('--n', String(room.cards[side].length));
      }
      // Nothing you have can go in this hour, so the lights are out.
      const closed = !s.result && g.shuts(me, r), both = room.open && def.shut === s.hour;
      b.el.classList.toggle('closed', closed);
      const due = room.open && def.due === s.hour && !s.result, gone = room.open && g.finished(r), last = room.open && def.ends === s.hour && !s.result, closing = g.closing(r) && !s.result;
      // Somebody's next card here is waiting to be destroyed. Yours is the one you need to hear about.
      const snared = s.result ? undefined : [me, foe].find((side) => g.snared(r, side));
      const later = s.result || snared !== undefined ? undefined : [me, foe].find((side) => room.snares.some((x) => x.side === side));
      const note = snared === me ? tr('Your next card here is destroyed') : last ? tr('The last hour') : due ? tr('At the end of this hour') : closing ? tr('Last hour to play here') : closed ? tr(both ? 'Closed this hour' : 'Closed to you this hour') : snared !== undefined ? tr('Their next card here is destroyed') : later !== undefined ? tr(later === me ? 'Last hour: your next card is destroyed' : 'Last hour: their next card is destroyed') : gone ? tr('Used up') : '';
      b.el.classList.toggle('due', due || last || closing); b.el.classList.toggle('used', gone && snared === undefined && later === undefined);
      if (b.soon.textContent !== note) { b.soon.hidden = !note; b.soon.replaceChildren(...(note ? [icon(snared === me ? 'doom' : due || last || closing ? 'hour' : closed ? 'shut' : snared !== undefined || later !== undefined ? 'doom' : 'check'), note] : [])); b.fit(); }
    });
    // In the hour of the Conspirators a dark veil hangs over the whole board.
    if (g.hushed && !s.result) { if (!hush) root.append((hush = shroud()).el); } else if (hush) { hush.lift(); hush = undefined; }
    tally(g);
    // Both hands are held in a fan, yours a shallow one. A bigger hand is spread flatter.
    for (const [side, box, spread, sag] of [[me, handBox, 12, 0.055], [foe, foeHand, 24, 0.07]] as const) {
      const { hand } = s.players[side], n = hand.length;
      box.style.setProperty('--n', String(n));
      hand.forEach((c, i) => {
        place(c, box, i);
        const off = n > 1 ? (i - (n - 1) / 2) / Math.max(3, n - 1) : 0, el = held.get(c.uid)!.el;
        el.style.setProperty('--fan', `${(off * spread).toFixed(2)}deg`); el.style.setProperty('--dip', `calc(var(--cw) * ${(off * off * 4 * sag).toFixed(4)})`);
      });
    }
    for (const side of [0, 1] as Side[]) {
      const p = s.players[side], top = lastLost(s, side);
      piles[side].deck.set(p.deck.length, back(side === me));
      // A card is only on a pile once it has landed there.
      const pileUp = (kind: 'lost' | 'banished', n: number, was: number, last?: Card) => {
        const stack = () => { landing[kind][side] = 0; piles[side][kind].set(n, last ? h('img', { src: artUrl(last.def), alt: '' }) : null); };
        if (!busy || !landing[kind][side] || n !== was) { clearTimeout(landing[kind][side]); if (busy && n > was) landing[kind][side] = window.setTimeout(stack, pace(950)); else stack(); }
      };
      const old = prior?.players[side], gone = p.banished.length;
      pileUp('lost', p.discard.length + p.destroyed.length, old ? old.discard.length + old.destroyed.length : 0, top);
      pileUp('banished', gone, old?.banished.length ?? 0, p.banished.at(-1));
      piles[side].banished.el.hidden = !gone && !(side === me && sketches);
      const used = side === me ? trn(gone, 'You’ve had {n} card banished', 'You’ve had {n} cards banished') : trn(gone, 'They’ve had {n} card banished', 'They’ve had {n} cards banished');
      piles[side].banished.el.title = used; piles[side].banished.el.setAttribute('aria-label', used);
      const [a, b] = [side === me ? trn(p.deck.length, 'Your deck: {n} card left', 'Your deck: {n} cards left') : trn(p.deck.length, 'Their deck: {n} card left', 'Their deck: {n} cards left'),
        tr(side === me ? 'Your lost cards: {discarded} discarded, {destroyed} destroyed' : 'Their lost cards: {discarded} discarded, {destroyed} destroyed', { discarded: p.discard.length, destroyed: p.destroyed.length })];
      piles[side].deck.el.title = a; piles[side].deck.el.setAttribute('aria-label', a); piles[side].lost.el.title = b; piles[side].lost.el.setAttribute('aria-label', b);
    }

    for (const [uid, x] of held) if (!live.has(uid)) { x.el.remove(); held.delete(uid); }
    let dealt = 0;
    for (const uid of live) {
      const x = held.get(uid)!, from = before.get(uid), side = x.card.owner;
      if (x.el.classList.contains('dragging') || uid === brought || players.holds(uid)) continue;
      if (from?.width) { travel(x.el, x.leaf, from, busy ? pace(560) : 300, laying.get(uid) ?? 0, !turned.some(([t]) => t === x)); continue; }
      const p = prior?.players[side], here = (cs?: Card[]) => !!cs?.some((c) => c.uid === uid);
      const fromDeck = !prior || here(p!.deck), lost = here(p?.discard) || here(p?.destroyed) || here(p?.banished);
      if (fromDeck || lost) {
        // Drawn from the deck, or brought back from the lost pile.
        const wait = prior ? 0 : dealt++ * pace(110);
        travel(x.el, x.leaf, fromDeck ? deckRect(side) : lostRect(side), pace(fromDeck ? 620 : 760), wait, false);
        if (x.shown) turn(x.leaf, back(side === me), pace(fromDeck ? 620 : 760), wait);
      } else {
        // Made out of nothing: it's painted where its maker is, then goes where it belongs.
        if (maker) travel(x.el, x.leaf, new DOMRect(maker.left + maker.width / 2 - 20, maker.top + maker.height / 2 - 27, 40, 54), pace(700));
        if (x.shown) paintIn(x.leaf, pace(820));
      }
    }
    for (const [x, was] of turned) if (!players.holds(x.card.uid)) turn(x.leaf, was, pace(busy ? 480 : 380));
    if (!happening) players.moved();

    const p = s.players[me];
    root.dataset.hour = String(s.hour); root.classList.toggle('dawning', s.hour >= dawn);
    if (g.house && houseSign.hidden) {
      const rule = tr('**House rule:** {text}', { text: g.house.text });
      houseSign.hidden = false; houseSign.title = g.house.text; houseSign.onclick = () => say(rule);
      houseSign.append(h('img', { src: artUrl(g.house.art), alt: '' }), h('span', null, h('b', null, g.house.name), h('small', null, g.house.text)));
    }
    if (!still) setClock(s.hour, spent);
    order.forEach((sign, side) => { sign.classList.toggle('lit', s.first === side); sign.lastElementChild!.textContent = s.first === side ? tr('Reveals first') : tr('Reveals second'); });

    // Candles: one drawn for each you had this hour. Spent ones go out.
    const c = selected === null ? undefined : g.find(selected);
    if (lamps.hour !== s.hour) lamps = { hour: s.hour, n: 0 };
    const all = lamps.n = Math.max(lamps.n, view.players[me].candles, p.candles), need = c && c.room < 0 ? g.costOf(c) : 0;
    while (candles.children.length > all) candles.lastChild!.remove();
    while (candles.children.length < all) candles.append(h('i.candle', null, h('i.flame'), h('i.smoke')));
    [...candles.children].forEach((x, i) => { x.classList.toggle('out', i >= p.candles); x.classList.toggle('need', i < p.candles && i >= p.candles - need); });
    candles.title = tr('{left} of {lives} candles left', { left: p.candles, lives: all }); candles.setAttribute('aria-label', candles.title);
    candles.classList.toggle('many', all > 7); candles.style.setProperty('--all', String(all)); root.style.setProperty('--lit', (p.candles / Math.max(1, all)).toFixed(2));
    candleCount.replaceChildren(h('b', null, String(p.candles)), `/${all}`);
    hourCount.replaceChildren(tr('Hour'), ' ', h('b', null, String(s.hour)), `/${dawn}`, s.still === 'now' ? icon('sun') : '');
    const early = s.rooms.find((r) => r.open && ROOMS[r.def]?.ends === dawn), late = dawn > HOURS;
    hourCount.classList.toggle('early', !!early || late); hourCount.title = early ? `${ROOMS[early.def].name}: ${ROOMS[early.def].text}` : late ? tr('{card} keeps the night going for a seventh hour.', { card: CARDS.amaterasu.name }) : s.still === 'now' ? tr('The sun stood still, so it’s this hour again.') : '';

    // Stake
    if (!bench) stake.show(s, dawn);
    seals.forEach((x, side) => x.classList.toggle('on', s.players[side].raised));
    luck.hidden = !p.fortune; luck.title = `${WISHES.fortune.name}: ${WISHES.fortune.text}`;
    raiseBtn.disabled = busy || over || p.raised;
    raiseBtn.classList.toggle('raised', p.raised);
    const tell = p.raised ? tr('Stake: {stake}. You’ve already raised.', { stake: florins(s.stake) }) : s.caller === foe ? tr('Raise too: the stake of {stake} doubles now, and again when the hour ends', { stake: florins(s.stake) }) : tr('Raise: the stake of {stake} doubles when the hour ends', { stake: florins(s.stake) });
    raiseBtn.title = tell; raiseBtn.setAttribute('aria-label', tell);

    const idle = !busy && !over && !bench && !p.hand.some((x) => [0, 1, 2].some((r) => !g.whyNotPlay(me, x, r)));
    const free = undoable();
    endBtn.disabled = over || (busy && !free);
    endBtn.classList.toggle('done', idle); endBtn.classList.toggle('running', busy && !over && !free);
    endLabel.textContent = over ? tr('Dawn') : free ? tr('Undo end turn') : busy && !watching && table.live ? tr('Waiting') : busy ? tr('Revealing') : s.hour >= dawn && !bench ? tr('Finish') : tr('End hour');
    undoBtn.disabled = still || !(bench ? bench.canUndo : plan.length);
    if (clearBtn) clearBtn.disabled = still || bare(s);
    leaveBtn.disabled = busy && !over && !bench && !(table.live && !watching);
    const bound = !over && !bench && !coach && !g.mayRetreat(me);
    leaveBtn.classList.toggle('bound', bound); leaveBtn.setAttribute('aria-disabled', String(bound));
    if (!over && !bench && !coach) leaveBtn.title = bound ? staying() : tr('Retreat');

    bays.forEach((b, r) => {
      const ok = !!c && !still && (c.room < 0 ? !g.whyNotPlay(c.owner, c, r) : !g.whyNotMove(c, r));
      b.el.classList.toggle('target', ok);
      b.drop.hidden = !ok;
      b.drop.textContent = c && c.room >= 0 ? tr('Move here') : c && g.isSketch(c) ? tr('Use here') : tr('Play here');
    });
    warn(g, still ? undefined : c);
    const t = c && !still && ours(c) && !g.whyNotTouch(c) ? held.get(c.uid)!.el.getBoundingClientRect() : null;
    touchBtn.hidden = !t;
    if (t) { touchBtn.style.left = `${t.left + t.width / 2}px`; touchBtn.style.top = `${t.top - 20}px`; }
  }
  const draw = () => { paint(current()); attend(); };
  /** Let whoever is at your side see how things stand. */
  function attend(): void {
    if (!coach || over) return;
    const g = current(), on = (...els: (Element | null | undefined)[]) => els.flatMap((el) => (el?.isConnected ? [el.getBoundingClientRect()] : []));
    coach.look({
      root, hour: view.hour, busy, raised: view.players[me].raised, plan: busy ? [] : plan.flatMap((i) => (i.type === 'play' ? [{ card: g.find(i.uid)!.def, room: i.room }] : [])),
      find: (what) => {
        const [thing, id] = what.split(' '), b = bays[Number(id)];
        switch (thing) {
          case 'rooms': return on(...bays.map((x) => x.el));
          case 'room': return on(b.el);
          case 'rule': return on(b.scene);
          case 'score': return on(...b.scores);
          case 'hand': { const all = on(...handBox.children); if (!all.length) return []; const x = Math.min(...all.map((r) => r.left)), y = Math.min(...all.map((r) => r.top)); return [new DOMRect(x, y, Math.max(...all.map((r) => r.right)) - x, Math.max(...all.map((r) => r.bottom)) - y)]; }
          case 'candles': return on(candles);
          case 'watch': return on(endBtn);
          case 'stake': return on(raiseBtn);
          case 'door': return on(leaveBtn);
          case 'lantern': return on(root.querySelector('.first.lit'));
          default: return on([...held.values()].find((x) => x.card.owner === me && x.card.def === id)?.el);
        }
      },
    });
  }

  /**
   * While you hold a card, every room says what would go wrong with it there: which ability it would stop, and which
   * card or rule is behind that. A room that won't take the card at all says why. `at` is the room you're pointing at.
   */
  function warn(g: Game, c: Card | undefined, at: number | null = null): void {
    for (const el of root.querySelectorAll('.culprit, .opposite')) el.classList.remove('culprit', 'opposite');
    const moving = !!c && c.room >= 0;
    const why = [0, 1, 2].map((r) => (!c || (moving && r === c.room) ? null : moving ? g.whyNotMove(c, r) : g.whyNotPlay(c.owner, c, r)));
    // When every room says the same thing, like the card costing too much, it's only said where you point.
    const same = why.every((w) => w && w === why[0]);
    // The same goes for how things stand for the card, which is often about the whole table.
    const views = why.map((no, r) => (!c || no || moving ? undefined : outlookOf(g, c, r))), alike = views.filter(Boolean).length > 1 && views.every((v) => !v || v.text === views.find(Boolean)!.text);
    bays.forEach((b, r) => {
      const no = why[r], bad = !c || no || (moving && r === c.room) ? [] : g.clashes(c, r).filter((x) => !moving || ['display', 'pinned'].includes(x.what));
      for (const x of bad) if (x.by !== undefined) held.get(x.by)?.el.classList.add('culprit');
      b.el.classList.toggle('clash', bad.some((x) => x.by === undefined));
      const view = alike && at !== r ? undefined : views[r];
      if (view?.at !== undefined) held.get(view.at)?.el.classList.add('opposite');
      const say = no ? (same && at !== r ? '' : no) : [...bad, ...(view ? [view] : [])].map((x) => x.text).join();
      if (b.said === say) return;
      b.said = say; b.el.classList.remove('refused');
      b.notes.replaceChildren(...(!say ? [] : no ? [h('p.no', null, tooDear(no) ? null : icon('shut'), no)] : [...bad.map((x) => h('p', null, struck(x), x.text)), ...(view ? [h(`p.view${view.good ? '.good' : ''}` as 'p', null, view.text)] : [])]));
    });
  }
  /** Whether it's the Cost that stops a card. Those refusals light up the candles too. */
  const tooDear = (why: string) => why.startsWith(tr('Costs {n} candles. You have {candles}.').split('{')[0]);
  const struck = (x: Clash) => (x.what === 'duel' ? icon('duel') : h('span.struck-icon', null, icon(CLASH_ICON[x.what])));

  /** A room turns your card away, and says why right there. */
  let refusing = 0;
  function refuse(r: number, why: string): void {
    const b = bays[r], dear = tooDear(why);
    sound.blocked();
    b.said = why;
    b.notes.replaceChildren(h('p.no', null, dear ? null : icon('shut'), why));
    for (const [el, cls] of [[b.el, 'refused'], [dear ? candles : b.el, 'refused']] as const) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
    clearTimeout(refusing);
    refusing = window.setTimeout(() => { candles.classList.remove('refused'); if (b.said === why && selected === null) { b.said = ''; b.notes.replaceChildren(); b.el.classList.remove('refused'); } }, 2600);
  }

  // ---- input ------------------------------------------------------------------------------------
  function tap(x: Held): void {
    const c = x.card;
    if (!x.shown || busy) return;
    const g = current();
    if (plan.some((i) => i.uid === c.uid && (bench ? i.type === 'touch' : i.type !== 'move'))) {
      remember();
      plan = plan.filter((i) => i.uid !== c.uid); selected = null; sound.back(); draw(); return;
    }
    const canAct = ours(c) && (c.room < 0 || g.canMoveAtAll(c) || !g.whyNotTouch(c));
    if (!canAct || over) { showCard(defOf(c), x.n, swapOf(x)); return; }
    if (selected === c.uid) { selected = null; draw(); showCard(defOf(c), x.n, swapOf(x)); return; }
    selected = c.uid;
    sound.pick();
    draw();
  }

  function tryAct(room: number, uid = selected, wish?: string): void {
    if (uid === null || busy || over) return;
    const g = current(), c = g.find(uid);
    if (!c) return;
    if (coach && !coach.may('play', c.def, room)) { selected = null; draw(); return; }
    const intent: Intent = c.room < 0 ? { type: 'play', uid, room, ...(wish ? { wish } : {}) } : { type: 'move', uid, room };
    const why = intent.type === 'play' ? g.whyNotPlay(c.owner, c, room) : g.whyNotMove(c, room);
    selected = null;
    if (!why) { remember(); plan.push(intent); (intent.type === 'move' ? sound.move : g.isSketch(c) ? sound.back : sound.hang)(); }
    draw();
    if (why) refuse(room, why); else askWish(uid);
  }

  /** The wishes a card is holding out to you. */
  let asking: HTMLElement | null = null;
  const putAway = () => { const el = asking; asking = null; if (!el) return; el.classList.add('leaving'); setTimeout(() => el.remove(), 260); };
  /**
   * A card that grants a wish asks for it as soon as it hangs. The wishes are held out where your hand is, so you can still see the whole table.
   * Without a wish the card comes back to you. The other side sees nothing of this before the card is turned over.
   */
  function askWish(uid: number): void {
    const mine = () => plan.find((i) => i.uid === uid && i.type === 'play') as (Intent & { type: 'play' }) | undefined, c = current().find(uid), ids = c && defOf(c).wishes;
    if (!ids || !mine() || mine()!.wish) return;
    putAway();
    const box = asking = h('div.wishes', { role: 'group', 'aria-label': tr('What do you wish for?'), onclick: () => { putAway(); if (bench) goBack(); else plan = plan.filter((i) => i.uid !== uid); sound.back(); draw(); } }, h('div', null, h('h2', null, tr('What do you wish for?')), h('p', null, tr('Right-click or press Escape to take the card back.'))));
    const row = h('div.held-out', null, ...ids.map((id) => {
      const pic = h('img', { src: artUrl(`wish.${id}`), alt: '', draggable: 'false' });
      return h('button.wish', { onclick: (e: Event) => {
        e.stopPropagation();
        const i = mine();
        if (asking !== box || !i) return;
        i.wish = id; sound.create(); putAway();
        // It goes into the card that will grant it, and stays there.
        const a = pic.getBoundingClientRect(), b = rectOf(uid);
        const last = b && root.appendChild(h('img.granted', { src: pic.src, alt: '', style: `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px` }));
        if (!last || !b) { draw(); return; }
        last.animate([{ transform: 'none' }, { transform: `translate(${b.left + b.width * 0.3 - a.left - a.width / 2}px,${b.top + b.height * 0.32 - a.top - a.height / 2}px) scale(${(b.width * 0.42) / a.width})` }], { duration: 380, easing: 'cubic-bezier(.4,0,.3,1)' }).onfinish = () => { last.remove(); draw(); flash(uid, 'glow'); };
      } }, pic, h('span', null, h('b', null, WISHES[id].name), h('span', null, rules(WISHES[id].text))));
    }));
    box.append(row);
    box.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); box.click(); });
    root.append(box);
    // They come out of the card, one after the other.
    [...row.children].forEach((el, k) => {
      const a = el.getBoundingClientRect(), b = rectOf(uid);
      if (b) el.animate([{ transform: `translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px) scale(.16)`, opacity: 0 }, { opacity: 1, offset: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 460, delay: 160 + k * 90, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' });
    });
    setTimeout(() => sound.draw(), 160);
  }
  function tryTouch(): void {
    if (selected === null || busy || over) return;
    remember();
    plan.push({ type: 'touch', uid: selected });
    selected = null;
    sound.touch();
    draw();
  }

  let dragging = false, justDragged = false, spring: ReturnType<typeof carry> | null = null;
  function startDrag(e: PointerEvent, x: Held): void {
    if (!busy) players.release(x.card.uid);
    if (bench) { pull(e, x); return; }
    if (busy || over || e.button !== 0 || !x.shown || x.card.owner !== me) return;
    const staged = plan.find((i) => i.uid === x.card.uid && i.type === 'play'), isStaged = !!staged;
    const g = isStaged ? without(x.card.uid) : current(), c = g.find(x.card.uid);
    if (!c) return;
    if (c.room >= 0 && !isStaged && !g.canMoveAtAll(c)) return;
    const { clientX: x0, clientY: y0 } = e;
    const roomAt = (ev: PointerEvent) => {
      const b = document.elementsFromPoint(ev.clientX, ev.clientY).find((n) => (n as HTMLElement).dataset?.room) as HTMLElement | undefined;
      return b ? Number(b.dataset.room) : null;
    };
    let at: number | null = null, ready = false, ended = false, latest = e;
    /** Everything else that changes when you pick a card up. The card itself is already in your hand by then, so none of this can hold it back. */
    const prepare = () => {
      if (ended) return;
      ready = true; selected = c.uid;
      draw();
      touchBtn.hidden = true;
      bays.forEach((b, r) => { b.drop.hidden = true; b.el.classList.toggle('target', !(c.room < 0 ? g.whyNotPlay(me, c, r) : g.whyNotMove(c, r))); });
      warn(g, c);
      aim(latest);
    };
    const aim = (ev: PointerEvent) => {
      const r = roomAt(ev);
      if (r === at) return;
      at = r;
      bays.forEach((b, i) => b.el.classList.toggle('over', i === r));
      // Over a room, the blue light says whether it would work in that one.
      if (c.room < 0) x.el.classList.toggle('lit', r === null ? lit(g, c) : lit(g, c, r));
      warn(g, c, r);
    };
    const onMove = (ev: PointerEvent) => {
      latest = ev;
      if (!dragging) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < (ev.pointerType === 'mouse' ? 4 : 8)) return;
        const was = x.el.getBoundingClientRect();
        dragging = true; hideTip(); sound.pick();
        x.el.classList.add('dragging');
        spring = carry(x.el, x.leaf, was, x0, y0);
        // The next frame shows the card following the pointer. The rest comes right after it.
        requestAnimationFrame(() => setTimeout(prepare));
      }
      spring?.to(ev.clientX, ev.clientY);
      if (ready) aim(ev);
    };
    const done = (ev: PointerEvent) => {
      removeEventListener('pointermove', onMove); removeEventListener('pointerup', done); removeEventListener('pointercancel', done);
      bays.forEach((b) => b.el.classList.remove('over'));
      ended = true;
      if (!dragging) return;
      const r = ev.type === 'pointerup' ? roomAt(ev) : null;
      dragging = false; justDragged = true; setTimeout(() => { justDragged = false; }, 0);
      // Let go: the card is still where the spring had it, so it flies on from exactly there.
      const at = x.el.getBoundingClientRect();
      x.el.classList.remove('dragging'); spring?.drop(); spring = null;
      selected = null;
      if (isStaged) plan = plan.filter((i) => i.uid !== c.uid);
      if (r !== null) tryAct(r, c.uid, staged?.type === 'play' ? staged.wish : undefined); else draw();
      arrive(x.el);
      travel(x.el, x.leaf, at, 260);
    };
    addEventListener('pointermove', onMove); addEventListener('pointerup', done); addEventListener('pointercancel', done);
  }

  // ---- the testing room -------------------------------------------------------------------------
  type Zone = { what: 'room'; room: number; side: Side } | { what: 'hand' | 'deck'; side: Side } | { what: 'table' };
  /** The upper half of a room is theirs, and the lower half is yours. */
  const halfAt = (r: number, y: number): Side => { const b = bays[r].scene.getBoundingClientRect(); return y < b.top + b.height / 2 ? foe : me; };
  /** What's under the pointer. The frames between the rooms are still the table, and anywhere else is off it. */
  function zoneAt(e: PointerEvent): Zone | null {
    const under = document.elementsFromPoint(e.clientX, e.clientY), room = bays.findIndex((b) => under.includes(b.el));
    if (room >= 0) return { what: 'room', room, side: halfAt(room, e.clientY) };
    for (const side of [me, foe]) if (under.includes(piles[side].deck.el)) return { what: 'deck', side };
    if (under.includes(handBox)) return { what: 'hand', side: me };
    if (under.some((el) => el.matches('.lintel') || el.closest('.who.theirs'))) return { what: 'hand', side: foe };
    return under.includes(wall) ? { what: 'table' } : null;
  }
  const remember = () => bench?.keep(plan, chron.mark());
  /** The table has been changed by hand, so everything that's compared with it later starts from here. */
  function changed(): void { view = bench!.state; const g = new Game(view); ledger.sync(g); tellCuts(g); }
  function goBack(): void { const was = bench!.back(); if (was) { plan = was; changed(); } }
  const bare = (s: State) => s.hour === 1 && !s.rooms.some((r) => [...r.cards, ...r.sketches].flat().length) && !s.players.some((p) => [p.hand, p.deck, p.discard, p.destroyed, p.banished].flat().length);
  function clearAll(): void {
    if (busy) return;
    remember(); bench!.clear(); plan = []; selected = null; changed();
    chron.event({ t: 'hour', beat: 0, n: 1, snap: view }, undefined);
    sound.banish(); draw(); say(tr('A bare table again, in the same rooms.'));
  }
  const crowded = () => tr('There’s no space left on that side.');
  function goose(r: number, side: Side): void {
    if (busy || dragging) return;
    if (!current().hasSpace(r, side)) { refuse(r, crowded()); return; }
    remember(); bench!.goose(r, side); selected = null; changed(); sound.create(); draw();
  }
  /** What an info window's button does to a card: you choose another one, and it takes its place. */
  const swapOf = (x: Held) => (!bench || busy ? undefined : () => {
    // A Sketch is used and gone. It can wait to be played, but it can't hang on the table.
    const { uid } = x.card, hung = (new Game(view).find(uid)?.room ?? -1) >= 0;
    pickCard(CARDS[x.card.def], (c) => !hung || !c.sketch, (id) => { if (busy) return; remember(); bench.swap(uid, id); selected = null; changed(); sound.transform(); draw(); });
  });
  /** Another room in this one's place. It opens, and does whatever it does then. */
  const replaceRoom = (r: number) => pickRoom(view.rooms[r].def, (id) => { if (busy) return; remember(); void show(bench!.room(r, id)); });
  async function show(events: GameEvent[]): Promise<void> {
    busy = watching = meanwhile = true; hurry = false; selected = null; hideTip();
    paint(current());
    await play(events);
    if (!root.isConnected) return;
    busy = watching = meanwhile = hurry = false;
    changed(); draw();
  }

  /**
   * Any card goes anywhere: from the cabinet, a hand or the table to either side of a room. A new one can go to a hand or onto a deck as well.
   * Whatever you let go of off the table is gone. Only a card that came from a hand goes back to it.
   */
  function pull(e: PointerEvent, from: Held | CardDef): void {
    if (!bench || busy || dragging || e.button !== 0) return;
    const old = 'leaf' in from ? from : null, def = 'leaf' in from ? defOf(from.card) : from;
    if (old && !old.shown) return;
    const uid = old?.card.uid, planned = plan.find((i) => i.uid === uid && i.type === 'play'), { clientX: x0, clientY: y0 } = e;
    /** The table without this card on it, and where the card really is: planned ones are still in a hand. */
    const g = uid === undefined ? current() : without(uid), base = uid === undefined ? undefined : g.find(uid), hung = !!base && base.room >= 0;
    if (old && !base) return;
    /** The card as it would be on that side. */
    const as = (side: Side): Card => (base ? { ...base, owner: side } : g.make(side, def.id, false));
    const spare = { [me]: as(me), [foe]: as(foe) } as Record<Side, Card>;
    let latest = e, grip: { el: HTMLElement; leaf: HTMLElement } | null = null, seen = '', ready = false;

    const aim = (ev: PointerEvent) => {
      const to = zoneAt(ev), key = JSON.stringify(to);
      if (key === seen) return;
      seen = key;
      const at = to?.what === 'room' ? to : null, c = spare[at?.side ?? base?.owner ?? me];
      bays.forEach((b, r) => {
        b.el.classList.toggle('over', at?.room === r);
        b.el.classList.toggle('target', at?.room === r && (hung || !g.whyNotPlay(c.owner, c, r)));
        for (const side of [me, foe]) b.rows[side].classList.toggle('aimed', at?.room === r && at.side === side);
      });
      for (const side of [me, foe]) {
        piles[side].deck.el.classList.toggle('aimed', !hung && to?.what === 'deck' && to.side === side);
        (side === me ? handBox : foeHand).classList.toggle('aimed', !hung && to?.what === 'hand' && to.side === side);
      }
      // It pales where letting go of it takes it off the table.
      grip!.el.classList.toggle('off-table', !!old && gone(to));
      if (hung) return;
      grip!.el.classList.toggle('lit', at ? lit(g, c, at.room) : lit(g, c));
      warn(g, at ? c : undefined, at?.room ?? null);
    };
    const gone = (to: Zone | null) => !to || (to.what !== 'room' && to.what !== 'table' && (hung || (to.what === 'hand' && !!planned && bench.isLoose(uid!))));
    /** Do it. Says which card ends up where you let go, and why it's turned away if it is. */
    const settle = (to: Zone | null): { uid?: number; no?: string } => {
      if (to?.what === 'table' || (!old && !to)) return { uid };
      const others = () => plan.filter((i) => i.uid !== uid);
      if (!to || gone(to)) { remember(); plan = others(); bench.remove(uid!); sound.removeCard(); return {}; }
      if (to.what !== 'room') {
        if (!old) { remember(); const c = bench.deal(def.id, to.side, to.what === 'deck' ? 'deck' : 'hand'); (to.what === 'deck' ? sound.lay : sound.draw)(); return { uid: c.uid }; }
        if (to.what === 'hand' && !planned && base!.owner === to.side) return { uid };
        remember(); plan = others(); sound.back();
        if (to.what === 'deck' || base!.owner !== to.side) bench.pass(uid!, to.side, to.what);
        return { uid };
      }
      const { room, side } = to, c = spare[side];
      if (hung) {
        const stays = base!.room === room && base!.owner === side, walks = base!.owner === side && !g.whyNotMove(base!, room);
        if (stays && !plan.some((i) => i.uid === uid && i.type === 'move')) return { uid };
        if (!stays && !g.hasSpace(room, side)) return { uid, no: crowded() };
        remember(); plan = others(); sound.move();
        // One that can move this hour does so when the hour ends, like in any match. The others are just hung somewhere else.
        if (walks) plan.push({ type: 'move', uid: uid!, room }); else if (!stays) bench.hang(uid!, room, side);
        return { uid };
      }
      if (planned?.type === 'play' && planned.room === room && base!.owner === side) return { uid };
      const no = !g.isSketch(c) && !g.hasSpace(room, side) ? crowded() : g.whyNotPlay(side, c, room);
      if (no) return { uid, no };
      remember(); plan = others();
      const id = uid ?? bench.deal(def.id, side, 'loose').uid;
      if (base && base.owner !== side) bench.pass(id, side, 'hand');
      plan.push({ type: 'play', uid: id, room, ...(planned?.type === 'play' && planned.wish ? { wish: planned.wish } : {}) });
      (def.sketch ? sound.back : sound.hang)();
      return { uid: id };
    };

    const onMove = (ev: PointerEvent) => {
      latest = ev;
      if (!dragging) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < (ev.pointerType === 'mouse' ? 4 : 8)) return;
        dragging = true; hideTip(); sound.pick(); selected = null; touchBtn.hidden = true;
        const size = cardSize();
        grip = old ?? ghost(root, new DOMRect(x0 - size / 2, y0 - size * 0.6, size, size * 4 / 3), size, face(def));
        const was = grip.el.getBoundingClientRect();
        grip.el.classList.add('dragging');
        spring = carry(grip.el, grip.leaf, was, x0, y0);
        requestAnimationFrame(() => { ready = true; if (dragging && grip) aim(latest); });
      }
      spring?.to(ev.clientX, ev.clientY);
      if (ready) aim(ev);
    };
    const done = (ev: PointerEvent) => {
      removeEventListener('pointermove', onMove); removeEventListener('pointerup', done); removeEventListener('pointercancel', done);
      if (!grip) return;
      const to: Zone | null = ev.type === 'pointerup' ? zoneAt(ev) : { what: 'table' }, at = grip.el.getBoundingClientRect(), front = grip.leaf.firstElementChild ? still(grip.leaf.firstElementChild) : undefined;
      dragging = false; justDragged = true; setTimeout(() => { justDragged = false; }, 0);
      grip.el.classList.remove('dragging', 'off-table', 'lit'); spring?.drop(); spring = null;
      if (!old) grip.el.remove();
      for (const el of root.querySelectorAll('.aimed, .over')) el.classList.remove('aimed', 'over');
      const { uid: id, no } = settle(to), x = () => (id === undefined ? undefined : held.get(id));
      changed();
      brought = old ? undefined : id; draw(); brought = undefined;
      if (x()) { arrive(x()!.el); travel(x()!.el, x()!.leaf, at, 260); }
      else if (front) {
        // Nowhere to go back to: it fades where you let go of it.
        const last = ghost(root, at, at.width, front);
        last.el.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.82)' }], { duration: 220, easing: 'ease-in' }).onfinish = () => last.el.remove();
      }
      if (no && to?.what === 'room') refuse(to.room, no); else if (id !== undefined) askWish(id);
    };
    addEventListener('pointermove', onMove); addEventListener('pointerup', done); addEventListener('pointercancel', done);
  }

  const onKey = (e: KeyboardEvent) => {
    if (!root.isConnected) { removeEventListener('keydown', onKey); return; }
    if (document.querySelector('dialog[open]')) return;
    if (asking) { if (e.key === 'Escape') asking.click(); else asking.querySelectorAll<HTMLElement>('.wish')[Number(e.key) - 1]?.click(); return; }
    if (watching && (e.key === ' ' || e.key === 'Enter')) { skip(); e.preventDefault(); }
    if (e.key === 'Escape' && selected !== null) { selected = null; draw(); } else if (e.key === 'Escape') drawer?.close();
    if (selected !== null && ['1', '2', '3'].includes(e.key)) tryAct(Number(e.key) - 1);
  };
  addEventListener('keydown', onKey);

  // ---- playback ---------------------------------------------------------------------------------
  /** While this is on, the clock on the wall counts: neither the match speed nor a click makes anything faster. */
  let steady = false;
  const pace = (ms: number) => (steady ? ms : hurry ? ms * 0.12 : ms * SPEED[store.pace]);
  let wake: (() => void) | null = null;
  /** Let time pass. The match holds still while a window is open, so you can read a card halfway through an hour. */
  const wait = (ms: number) => new Promise<void>((resolve) => {
    const done = () => { clearTimeout(t); wake = null; resolve(); };
    const t = setTimeout(done, pace(ms));
    wake = done;
  }).then(async () => { while (document.querySelector('dialog.sheet') && root.isConnected) await sleep(120); });
  /** Hurry through to the next beat. */
  const skip = () => { if (steady) return; hurry = true; wake?.(); };
  root.addEventListener('click', (e) => { if (watching && !over && !(e.target as HTMLElement).closest('.lintel button')) skip(); });

  /** What the line under the table says, and what it says instead while a connection is lost. */
  let line = '', lost = '';
  const say = (text: string) => { line = text; tell(); };
  const tell = () => {
    const news = lost && !watching && !over ? lost : '';
    caption.classList.toggle('lost', !!news);
    caption.replaceChildren(rules(news || line));
  };
  /** Was this card anywhere in the match before now? Read it before drawing the next state. */
  const lastSeen = (uid: number) => (drawn ? new Game(drawn).find(uid) : undefined);
  const nameOf = (s: State, uid?: number) => {
    const c = uid === undefined ? undefined : new Game(s).find(uid);
    if (!c) return '';
    // A card going back to their hand is hidden from now on, but you saw which one it was.
    const def = c.def === 'hidden' ? lastSeen(c.uid)?.def ?? c.def : c.def;
    if (def === 'hidden') return c.owner === me ? tr('Your card') : tr('Their card');
    return tr(c.owner === me ? 'Your {card}' : 'Their {card}', { card: lang === 'en' ? CARDS[def].name.replace(/^The /, '') : CARDS[def].name });
  };
  const titleOf = (c?: Card) => CARDS[c?.def ?? 'hidden'].name;
  /** Where a card is on screen. One that's finishing its ability after it was destroyed or discarded is on the lost pile. */
  const rectOf = (uid?: number): DOMRect | undefined => {
    const r = uid === undefined ? undefined : held.get(uid)?.el.getBoundingClientRect();
    if (r?.width) return r;
    const side = uid === undefined || !drawn ? -1 : drawn.players.findIndex((p) => [...p.discard, ...p.destroyed].some((c) => c.uid === uid));
    return side < 0 ? undefined : lostRect(side as Side);
  };
  /** Where a card in a deck or a hand is before it's called out. */
  const prior = (uid: number) => { const side = drawn?.players.findIndex((p) => p.deck.some((c) => c.uid === uid)) ?? -1; return side >= 0 ? deckRect(side as Side) : rectOf(uid); };
  const sourceOf = (e: GameEvent) => (e.src !== undefined ? rectOf(e.src) : e.srcRoom !== undefined ? bays[e.srcRoom].scene.getBoundingClientRect() : undefined);

  /** Light up a card, optionally with words floating off it. */
  function flash(uid: number | undefined, cls: string, text?: string): void {
    const el = uid === undefined ? null : held.get(uid)?.el;
    if (!el?.isConnected) { const r = rectOf(uid) ?? (uid === undefined ? undefined : prior(uid)); if (r && text) floatAt(r, cls, text); return; }
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), 750);
    if (text) floatAt(el.getBoundingClientRect(), cls, text);
  }
  function floatAt(r: DOMRect, cls: string, text: string): void {
    const f = h('span.float', { style: `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px` }, text);
    f.classList.add(cls);
    root.append(f);
    setTimeout(() => f.remove(), 1200);
  }

  /** A small label over a card, naming the ability that is running. */
  function ribbon(uid: number, name: IconName | HTMLElement, text: string, cls = ''): void {
    const r = rectOf(uid);
    if (!r) return;
    const el = h('span.ribbon', { style: `left:${r.left + r.width / 2}px;top:${r.top}px` }, typeof name !== 'string' ? name : cls === 'no' ? h('span.struck-icon', null, icon(name)) : icon(name), text);
    if (cls) el.classList.add(cls);
    root.append(el);
    setTimeout(() => el.remove(), pace(900));
  }

  /** Whose paint strokes are made of right now: a card's own, or nobody's, and then there are none. Rooms and everything else have paint in the colour of what it does. */
  let dipped: string | null | undefined;
  /** A brush stroke from whatever caused an effect to whatever it hit. */
  function stroke(from: DOMRect | undefined, to: DOMRect | undefined, cls: Paint): void {
    if (!from || !to || hurry || dipped === null) return;
    if (dipped && Math.hypot(to.left + to.width / 2 - from.left - from.width / 2, to.top + to.height / 2 - from.top - from.height / 2) > 30 && players.dab(dipped, from, to)) return;
    const x0 = from.left + from.width / 2, y0 = from.top + from.height / 2, x1 = to.left + to.width / 2, y1 = to.top + to.height / 2;
    const far = Math.hypot(x1 - x0, y1 - y0);
    if (far < 30) return;
    // Bow the stroke to one side, like a flick of the wrist.
    const bow = Math.min(90, far * 0.22) * (x1 >= x0 ? 1 : -1), mx = (x0 + x1) / 2 + ((y1 - y0) / far) * bow, my = (y0 + y1) / 2 - ((x1 - x0) / far) * bow;
    flick(root, [[x0, y0], [mx, my], [x1, y1]], cls, Math.max(420, pace(900)));
  }

  /** Light from the things that lend something to the things they lend it to, all at once. Says whether any had a way to go. */
  function lend(list: { from: DOMRect | undefined; to: DOMRect | undefined; good: boolean }[]): boolean {
    if (hurry) return false;
    for (const x of list) shine(root, x.from, x.to, x.good, Math.max(420, pace(860)), list.filter((o) => o.from?.left === x.from?.left && o.from?.top === x.from?.top).length);
    return list.some((x) => x.from && x.to);
  }
  /** How long a sum stays in sight before it's in the number. It can always be read, even in a hurry. */
  const LAND = 760, sumTime = () => Math.max(520, pace(LAND));
  /** Where on a card a number stands. */
  const cornerOf = (x: Held | undefined, what: 'power' | 'cost') => x?.front?.querySelector(`.${what}`)?.getBoundingClientRect();

  /** What there is to know about the card of an event. Some of it has to be read before the table changes. */
  interface Told { card: Card | undefined; who: string; visible: boolean; old: Card | undefined; before: State | undefined }
  const readUp = (e: GameEvent): Told => { const card = e.uid === undefined ? undefined : new Game(e.snap).find(e.uid); return { card, who: nameOf(e.snap, e.uid), visible: !card || card.def !== 'hidden', old: e.uid === undefined ? undefined : lastSeen(e.uid), before: view as State | undefined }; };
  const lately = new Map<() => void, number>();
  let quiet = false;
  /** Several things that happen at once make a sound once. An animation with sounds of its own is enough to hear. */
  const hear = (...list: (() => void)[]) => { if (quiet) return; const now = performance.now(); for (const f of list) if (now - (lately.get(f) ?? -99) > 45) { lately.set(f, now); f(); } };
  /** The table has just changed: say what it means, in words, numbers and sound. How it looks when it happens is up to whoever calls this. */
  function means(e: GameEvent, { card, who, visible, old, before }: Told): void {
    switch (e.t) {
      case 'buff': {
        const good = e.n! > 0; chron.event(e, before, visible && e.n ? held.get(e.uid!)?.n?.power : undefined);
        if (visible && e.n) { flash(e.uid, good ? 'gain' : 'loss', signed(e.n)); hear(good ? sound.gain : sound.loss); } break;
      }
      case 'cost': {
        hear(sound.tick); const less = e.n! < 0;
        if (!e.n) { if (visible) flash(e.uid, 'gain', tr('Costs nothing next hour')); say(tr('{who} costs nothing next hour.', { who })); break; }
        if (visible) flash(e.uid, less ? 'gain' : 'loss', tr('Cost {n}', { n: signed(e.n) }));
        say(`${who} costs ${Math.abs(e.n)} ${less ? 'less' : 'more'}.`); break;
      }
      case 'progress': hear(sound.tick); flash(e.uid, 'note', `${e.n}/${card ? defOf(card).commission?.goal : ''}`); break;
      case 'sense': hear(sound.tick); flash(e.uid, 'note', tr('Sense {n} of 5', { n: e.n! })); break;
      case 'call': flash(e.uid, 'glow'); flash(e.uid, 'note', tr(e.away ? 'Next hour, a card can move away' : 'Next hour, a card can move here')); hear(sound.unveil); break;
      case 'frost': ribbon(e.uid!, 'frozen', tr('Frozen')); hear(sound.stone); say(tr('{who} is frozen: its Power can’t change, and it can’t move.', { who })); break;
      case 'dream':
        if (!visible || !card) break;
        hear(sound.dream); flash(e.uid, 'glow'); ribbon(e.uid!, card.fused ? 'touch' : 'dream', CARDS[card.dream].name); say(tr(e.src === e.uid && !card.fused ? '{who} learns from {card}: {text}' : card.fused || new Game(e.snap).find(e.src ?? 0)?.def === 'point-of-view' ? '{who} now has the text of {card}: {text}' : '{who} dreams it’s {card}: {text}', { who, card: CARDS[card.dream].name, text: defOf(card).text })); break;
      case 'promise': flash(e.uid, 'glow'); flash(e.uid, e.what || e.def ? 'note' : 'gain', e.def ? tr('Next card: {omen}', { omen: ARCANA[e.def].name }) : e.what === 'doom' ? tr('Next card burns') : e.what === 'sketch' ? tr('Next Sketch in every room') : e.what ? tr('Next card is silenced') : tr('Next card {n}', { n: signed(e.n!) })); hear(sound.unveil); break;
      case 'snare': floatAt(bays[e.room!].scene.getBoundingClientRect(), 'note', tr(e.side === me ? 'In the last hour, your next card here is destroyed' : 'In the last hour, their next card here is destroyed')); hear(sound.unveil); break;
      // A room that ends the match early has the last word, so then there won't be one.
      case 'seventh': hear(sound.dawn); flash(e.uid, 'glow'); if (new Game(e.snap).dawn > HOURS) { banner('sun', tr('A seventh hour')); say(tr('{who} makes the night an hour longer.', { who })); } break;
      case 'still': flash(e.uid, 'glow'); banner('sun', tr('The sun stands still')); say(tr('{who} makes the sun stand still. The next hour is hour {n} again.', { who, n: e.n! })); break;
      case 'banish': say(tr('{who} is used up and banished.', { who })); if (card) piles[card.owner].banished.el.hidden = false; hear(sound.banish); break;
      case 'safe': flash(e.uid, 'glow'); flash(e.uid, 'note', tr(e.side === me ? 'Your cards can’t be destroyed this hour' : 'Their cards can’t be destroyed this hour')); hear(sound.unveil); break;
      case 'ready': hear(sound.unveil); flash(e.uid, 'note', tr('Ready again')); break;
      // The same for every card, so a Trap can't be told from one that's only kept face down.
      case 'veil': { const again = e.src === e.uid; hear(sound.veil); flash(e.uid, 'note', tr(again ? 'Face down again' : 'Stays face down')); say(tr(again ? '{who} lies face down again.' : '{who} stays face down.', { who })); break; }
      case 'trap': hear(sound.trap); ribbon(e.uid!, 'trap', tr('Trap')); flash(e.uid, 'glow'); say(tr('{who} goes off. {text}', { who, text: card ? defOf(card).text : '' })); break;
      case 'stone': hear(sound.stone); flash(e.uid, 'shake'); ribbon(e.uid!, 'stone', tr('Abilities lost'), 'grey'); say(tr('{who} loses its abilities.', { who })); break;
      case 'mend': hear(sound.transform); flash(e.uid, 'glow'); ribbon(e.uid!, 'check', tr('Abilities back')); say(tr('{who} gets its abilities back.', { who })); break;
      case 'blocked': {
        const what = (e.what ?? 'unveil') as Clash['what'], name = { unveil: tr('Unveil'), display: tr('On Display') }[what as string];
        flash(e.uid, 'shake'); ribbon(e.uid!, CLASH_ICON[what], name ? tr('No {name}', { name }) : tr('Stopped'), 'no');
        say(name ? tr('{who}: its {name} doesn’t work here.', { who, name }) : tr('{who} is stopped.', { who }));
        // A place that stops something has already been heard.
        if (e.srcRoom === undefined) hear(sound.blocked); break;
      }
      case 'resist': flash(e.uid, 'shake', tr('No effect')); hear(sound.blocked); break;
      case 'destroy': say(tr('{who} is destroyed.', { who })); hear(sound.destroy); break;
      case 'discard': say(tr(e.side === me ? 'You discard {card}.' : 'They discard {card}.', { card: CARDS[card?.def ?? 'hidden']?.name ?? tr('a card') })); hear(sound.discard); break;
      case 'bury': say(tr(e.side === me ? 'You bury {card}.' : 'They bury {card}.', { card: titleOf(card) })); hear(sound.bury); break;
      case 'exhume': hear(sound.exhume); say(tr('{who} is exhumed.', { who })); break;
      case 'move': hear(sound.move); say(tr('{who} moves.', { who })); break;
      case 'return': hear(sound.back); say(tr('{who} returns to hand.', { who })); break;
      case 'steal': hear(sound.steal); say(tr('{who} changed sides.', { who })); break;
      case 'stow': hear(old ? sound.back : sound.create, sound.shuffle); say(tr(e.side === me ? '{card} is shuffled into your deck.' : '{card} is shuffled into their deck.', { card: CARDS[e.def!].name })); break;
      case 'summon': hear(old ? sound.arrive : sound.create); say(tr('{who} arrives.', { who })); break;
      case 'give': hear(sound.create); break;
      case 'draw': hear(sound.draw); break;
      case 'transform': hear(sound.transform); say(tr('It turns into {card}.', { card: titleOf(card) })); break;
      case 'reprint': if (visible && card) { hear(sound.transform); flash(e.uid, 'glow'); ribbon(e.uid!, 'change', tr('Cost {cost}, Power {power}', { cost: new Game(e.snap).costOf(card), power: minus(card.base + card.mod) })); } break;
      case 'snuff': hear(sound.snuff); flash(e.uid, 'loss', tr('Put out')); break;
      case 'candles': {
        const n = e.n ?? 0, [home, out] = [e.side === me ? candles : foeName, e.side === me ? foeName : candles].map((x) => x.getBoundingClientRect());
        hear(sound.unveil); say(`${candleNote(e, e.side === me)}.`);
        if (e.when === 'stolen') { const took = n || 1; floatAt(out, 'loss', minus(-took)); floatAt(home, 'note', `+${took} ${tr('now')}`); } else floatAt(home, 'note', `${signed(n)} ${{ now: tr('now'), next: tr('next hour'), always: tr('every hour'), last: tr('in the last hour') }[(e.when ?? 'next') as 'next']}`); break;
      }
      case 'room': if (e.srcRoom === undefined) hear(sound.bolt); break;
      case 'open': { const d = ROOMS[e.snap.rooms[e.room!].def], was = before?.rooms[e.room!]; say(was?.open ? tr('**{was}** turns into **{room}**. {text}', { was: ROOMS[was.def].name, room: d.name, text: d.text }) : tr('**{room}** opens. {text}', { room: d.name, text: d.text })); hear(sound.room); setTimeout(() => sound.voice(d.id, 0.8), pace(520)); break; }
    }
  }

  void gather();
  /** An event of an animation is happening, so the cards in it don't need looking at twice. */
  let happening = false;
  /** Every card with an ability has its own way of using it. What happens in the match happens in the middle of that. */
  const players = troupe({
    root, wall, me, bays, hands: [0, 1].map((side) => (side === me ? handBox : foeHand)), size: () => cardSize(), back,
    card: (uid) => { const x = held.get(uid); return x?.el.isConnected ? x : undefined; },
    rect: (what, side) => (what === 'deck' ? deckRect(side) : what === 'lost' ? lostRect(side) : (side === me ? candles : foeName).getBoundingClientRect()),
    face: (c) => face(defOf(c), numbers(new Game(view), c), false, c.owner === me),
    happen(e, unheard) {
      const x = readUp(e); if (e.t !== 'buff') chron.event(e, x.before);
      view = e.snap; happening = true; paint(meanwhile ? current() : new Game(cloneState(e.snap))); happening = false; quiet = unheard; means(e, x); quiet = false;
    },
    rate: () => (document.querySelector('dialog.sheet') ? 0 : (hurry ? 8 : 1) / SPEED[store.pace]),
  });

  /**
   * The card lifts off its spot on the wall, turns over on the way to you, is held up long enough to read,
   * and goes back to exactly where it hangs. `landed` runs at the moment it touches down.
   */
  async function closeUp(e: GameEvent, kind: 'reveal' | 'touch' | 'commission', landed: () => void): Promise<void> {
    const g = new Game(cloneState(e.snap)), c = g.find(e.uid!), x = held.get(e.uid!);
    const cue = { reveal: sound.reveal, touch: sound.touch, commission: sound.paid }[kind];
    cue();
    if (!c || !x || !store.zoom) { landed(); if (kind !== 'reveal') flash(e.uid, 'glow'); await wait(620); return; }
    const d = defOf(c), mine = c.owner === me, flip = kind === 'reveal';
    const head = flip ? (d.sketch ? h('p.spot-head', null, icon('sketch'), tr('Sketch#one')) : null) : h('p.spot-head', null, icon(kind), kind === 'touch' ? tr('Touched') : tr('Commission finished'));
    const leaf = h('span.leaf', null, face(d, numbers(g, c), false, mine)), big = h('div.card.big', null, leaf);
    const box = h('div.spot', null, h('div.spot-pic', null, big), h('div.placard', null, head, h('h2', null, d.name), h('p.rules', null, textOf(d)), flip && c.stone ? h('p.state.off', null, icon('stone'), tr('It has lost its abilities for as long as it’s on the table.')) : null, ...(flip && c.room >= 0 ? g.clashes(c, c.room) : []).map((x) => h('p.state.off', null, icon(CLASH_ICON[x.what]), `${x.text}.`))));
    box.classList.add(mine ? 'mine' : 'theirs');
    root.append(box);
    shrink(box.lastElementChild as HTMLElement, innerHeight - 24);
    /** The transform that puts the big card exactly over its place on the wall. */
    const home = () => {
      const a = x.el.getBoundingClientRect(), b = { left: big.offsetLeft, top: big.offsetTop, w: big.offsetWidth, h: big.offsetHeight };
      return `translate(${a.left + a.width / 2 - b.left - b.w / 2}px,${a.top + a.height / 2 - b.top - b.h / 2}px) scale(${a.width / b.w})`;
    };
    const near = 'translate(0px,0px) scale(1)';
    x.el.style.visibility = 'hidden';
    big.animate([{ transform: home() }, { transform: near }], { duration: pace(560), easing: 'cubic-bezier(.3,.7,.2,1)' });
    if (flip) turn(leaf, back(mine), pace(560));
    await wait(560 + Math.min(2700, 950 + wordsOf(d).length * 13));
    box.classList.add('leaving');
    big.animate([{ transform: near }, { transform: home() }], { duration: pace(380), easing: 'cubic-bezier(.6,0,.7,.4)', fill: 'forwards' });
    await wait(380);
    landed();
    x.el.style.visibility = '';
    box.remove();
    land(x.leaf);
  }

  /** Two cards go at each other, each with the Power it fights with over it, and the loser is thrown back. */
  async function crossSwords(e: GameEvent): Promise<void> {
    const [a, b] = [held.get(e.uid!), held.get(e.foe!)], [ra, rb] = [rectOf(e.uid), rectOf(e.foe)];
    sound.duel();
    if (!a || !b || !ra || !rb) { await wait(500); return; }
    const dx = rb.left + rb.width / 2 - ra.left - ra.width / 2, dy = rb.top + rb.height / 2 - ra.top - ra.height / 2, far = Math.hypot(dx, dy) || 1, reach = Math.min(0.34, (ra.height * 0.55) / far);
    const tag = (r: DOMRect, n: number, won: boolean) => { const t = h('b.odds', { style: `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px` }, minus(n)); if (e.n) t.classList.add(won ? 'won' : 'beaten'); return t; };
    const cross = h('span.crossed', { style: `left:${ra.left + ra.width / 2 + dx / 2}px;top:${ra.top + ra.height / 2 + dy / 2}px` }, icon('duel'));
    const bits = [cross, tag(ra, e.odds![0], e.n! > 0), tag(rb, e.odds![1], e.n! < 0)];
    root.append(...bits);
    if (!hurry) for (const [x, k, lost] of [[a, 1, e.n! < 0], [b, -1, e.n! > 0]] as const) {
      const to = (f: number) => `translate(${dx * f * k}px,${dy * f * k}px)`;
      x.el.style.zIndex = '8';
      x.leaf.animate([{ transform: 'none' }, { transform: `${to(-0.07)} rotate(${-4 * k}deg)`, offset: 0.24 }, { transform: `${to(reach)} rotate(${5 * k}deg)`, offset: 0.42, easing: 'cubic-bezier(.2,.8,.3,1)' }, { transform: `${to(lost ? -0.12 : 0.02)} rotate(${lost ? -7 * k : 0}deg)`, offset: 0.62 }, { transform: 'none' }],
        { duration: pace(900), easing: 'ease-in' }).onfinish = () => { x.el.style.zIndex = ''; };
    }
    await wait(430);
    if (e.n) { const win = e.n > 0 ? e.uid : e.foe, lost = e.n > 0 ? e.foe : e.uid; flash(win, 'glow'); flash(lost, 'shake'); ribbon(win!, 'duel', tr('Wins')); } else ribbon(e.uid!, 'duel', tr('Draw'), 'grey');
    await wait(560);
    for (const x of bits) x.remove();
  }

  /** A tarot card leaves its reader, is held up to be read, then goes to the card it comes true for. */
  const fortune = (e: GameEvent) => holdUp(h('div.tarot', null, h('img', { src: artUrl('tarot.' + e.def), alt: '' })), icon('tarot'), tr('The tarot comes true'), ARCANA[e.def!], rectOf(e.src), rectOf(e.uid), new Game(e.snap).find(e.src!)?.owner === me);
  /** A picture with a name and a text is held up to be read, on its way from one card to another. */
  async function holdUp(big: HTMLElement, mark: HTMLElement, head: string, omen: { name: string; text: string }, from: DOMRect | undefined, to: DOMRect | undefined, mine: boolean): Promise<void> {
    const box = h('div.spot', null, h('div.spot-pic', null, big), h('div.placard', null, h('p.spot-head', null, mark, head), h('h2', null, omen.name), h('p.rules', null, rules(omen.text))));
    box.classList.add(mine ? 'mine' : 'theirs');
    root.append(box);
    const over = (a?: DOMRect) => (a ? `translate(${a.left + a.width / 2 - big.offsetLeft - big.offsetWidth / 2}px,${a.top + a.height / 2 - big.offsetTop - big.offsetHeight / 2}px) scale(${a.width / big.offsetWidth * 0.5})` : 'scale(.4)');
    const near = 'translate(0px,0px) scale(1)';
    sound.reveal();
    big.animate([{ transform: `${over(from)} rotateY(180deg)` }, { transform: `${near} rotateY(0deg)` }], { duration: pace(620), easing: 'cubic-bezier(.3,.7,.2,1)' });
    await wait(620 + (store.zoom ? 950 + omen.text.length * 14 : 420));
    box.classList.add('leaving');
    big.animate([{ transform: near, opacity: 1 }, { transform: over(to), opacity: 1, offset: 0.85 }, { transform: over(to), opacity: 0 }], { duration: pace(460), easing: 'cubic-bezier(.6,0,.7,.4)', fill: 'forwards' });
    await wait(460);
    sound.unveil();
    box.remove();
  }

  const drapes = bays.map((b) => drape(b.scene.querySelector<HTMLElement>('.drapes')!, 'curtain'));
  /** The curtain is drawn across a room, so it can be changed behind it. */
  async function curtainFalls(r: number): Promise<void> {
    sound.curtain();
    bays[r].el.classList.add('unveiling');
    await drapes[r].draw(false, pace(900));
  }
  /** The curtain is drawn back from a room. */
  async function unveilRoom(r: number): Promise<void> {
    sound.room();
    bays[r].el.classList.add('unveiling');
    await drapes[r].draw(true, pace(1350));
    bays[r].el.classList.remove('unveiling');
  }

  /** How wide a card on the table is. */
  const cardSize = () => bays[0].rows[me].getBoundingClientRect().height * 0.75 || 100;

  function banner(name: IconName | null, text: string, cls = ''): void {
    root.querySelector('.banner')?.remove();
    const el = h('div.banner', null, name && icon(name), h('b', null, text));
    if (cls) el.classList.add(cls);
    root.append(el);
    setTimeout(() => el.remove(), Math.max(500, pace(1250)));
  }

  function roomActs(r: number, s: State, heard = false): void {
    const b = bays[r], box = b.scene.getBoundingClientRect(), tag = h('span.ribbon', { style: `left:${box.left + box.width / 2}px;top:${box.top}px` }, icon('display'), ROOMS[s.rooms[r].def]?.name ?? '');
    b.el.classList.add('acting'); root.append(tag);
    if (!heard) sound.voice(s.rooms[r].def);
    setTimeout(() => { b.el.classList.remove('acting'); tag.remove(); }, pace(1000));
  }

  /** The lantern has just changed hands. */
  function flashLantern(side: Side): void { order[side].animate([{ scale: '1.35', filter: 'brightness(1.6)' }, { scale: '1', filter: 'none' }], { duration: pace(620), easing: 'ease-out' }); }
  /** The house rule is at work: its sign lights up. */
  function houseActs(): DOMRect {
    houseSign.classList.remove('acting'); void houseSign.offsetWidth; houseSign.classList.add('acting');
    return houseSign.getBoundingClientRect();
  }

  /** A room is won whatever the Power there, or goes by Power again. */
  async function claimed(g: Game, r: number): Promise<void> {
    const b = bays[r], side = g.claim(r), by = side === null ? undefined : g.claimant(r, side), room = ROOMS[g.s.rooms[r].def]?.name ?? '';
    if (side === null || !by) {
      const was = b.claim!;
      b.claim = null; tally(g); sound.loss();
      floatAt(b.scores[was].getBoundingClientRect(), 'loss', tr('By Power again'));
      say(tr('{room} goes by Power again.', { room })); chron.claim(g.s, r);
      await wait(900); return;
    }
    ribbon(by.uid, 'display', tr('On Display')); flash(by.uid, 'glow');
    await wait(420);
    stroke(rectOf(by.uid), b.scores[side].getBoundingClientRect(), 'gain');
    await wait(360);
    b.claim = side; tally(g); sound.claim();
    say(`${tr(side === me ? '{room} is yours, whatever the Power' : '{room} is theirs, whatever the Power', { room })}.`); chron.claim(g.s, r, by);
    // The unicorn first, and then what it means, or the words would hang in front of it.
    await wait(1000);
    banner(null, tr(side === me ? 'This room is yours' : 'This room is theirs'), side === me ? 'mine' : 'theirs');
    await wait(1200);
  }

  /**
   * A step of the hour is over, so show what ongoing effects make of it: first who lends, then the light and what it's worth, then every number at once. Each card and
   * room total changes a single time, by all of it together. Then what your cards take off each other's Cost.
   */
  async function settleUp(s: State): Promise<void> {
    const g = new Game(s), cards = ledger.settleCards(g), rooms = ledger.settleRooms(g), look = (n: number) => (n > 0 ? 'lent' : 'dimmed');
    /** Whether it's a card that lends something. It can also be a room, the house rule or an augment. */
    const hangs = (id: string) => Number(id) >= 0, beyond = (id: string) => /^room\d/.test(id);
    const spot = (from: string, room: number) => (from === 'room' ? bays[room].scene.getBoundingClientRect() : beyond(from) ? bays[Number(from.slice(4))].scene.getBoundingClientRect() : from === 'house' ? houseSign.getBoundingClientRect() : rectOf(Number(from)));
    /** Name the cards that lend something for the first time. */
    const announce = (ids: Iterable<string>) => { for (const id of ids) { ribbon(Number(id), 'display', tr('On Display')); flash(Number(id), 'glow'); } };
    if (cards.length || rooms.length) {
      // Cards on the move get there before anything points at them.
      if (cards.some((x) => held.get(x.uid)?.el.getAnimations().length)) await wait(480);
      const roomOf = (x: { uid: number }) => g.find(x.uid)!.room, fresh = [...cards, ...rooms].flatMap((x) => x.fresh), lit = new Set([...cards.filter((x) => x.fresh.includes('room')).map(roomOf), ...fresh.filter(beyond).map((id) => Number(id.slice(4)))]), by = new Set(fresh.filter(hangs)), ruled = cards.some((x) => x.fresh.includes('house'));
      for (const r of lit) roomActs(r, s);
      if (ruled) houseActs();
      announce(by);
      // A card's own augment is named the first time it adds something.
      const own = cards.filter((x) => x.fresh.includes('extra')).flatMap((x) => { const id = g.find(x.uid)?.extra; return id ? [[x.uid, id] as const] : []; });
      for (const [uid, id] of own) { ribbon(uid, medal(id), AUGMENTS[id].name); flash(uid, 'glow'); }
      if (lit.size || by.size || own.length || ruled) await wait(300);
      const others = (x: CardShift) => x.givers.filter((id) => id !== String(x.uid) && id !== 'extra'), outside = (x: RoomShift) => x.givers.filter((id) => id !== 'room'), scoreOf = (x: RoomShift) => bays[x.room].scores[x.side];
      for (const id of new Set([...cards.flatMap(others), ...rooms.flatMap(outside)])) if (hangs(id) && !by.has(id)) flash(Number(id), 'lends');
      const lent = lend([...cards.flatMap((x) => others(x).map((id) => ({ from: spot(id, roomOf(x)), to: rectOf(x.uid), good: x.n > 0 }))),
        ...rooms.flatMap((x) => outside(x).map((id) => ({ from: spot(id, x.room), to: scoreOf(x).getBoundingClientRect(), good: x.n > 0 })))]);
      if (lent) await wait(220);
      // It lands: every sum shows in its own light, and they all go into their numbers together.
      for (const x of cards) {
        players.release(x.uid);
        const card = held.get(x.uid), at = rectOf(x.uid), id = others(x)[0];
        gleam(card?.leaf, id ? spot(id, roomOf(x)) : undefined, x.n > 0, sumTime());
        if (at) sink(root, at, cornerOf(card, 'power'), x.n > 0, signed(x.n), sumTime());
      }
      for (const x of rooms) {
        const id = outside(x)[0], to = scoreOf(x).getBoundingClientRect(), text = x.times === undefined ? signed(x.n) : x.times === 1 ? tr('No longer doubled') : `×${x.times}`;
        gleam(scoreOf(x), id ? spot(id, x.room) : undefined, x.n > 0, sumTime());
        // It comes from the picture: beside the score, or above it where the scores stand under the picture.
        const [across, up] = innerWidth > 820 ? [1.5, 0] : [0, 1.9];
        sink(root, { left: to.left - to.width * across, top: to.top - to.height * up, width: to.width, height: to.height }, to, x.n > 0, text, sumTime());
      }
      await wait(LAND * 0.92);
      for (const x of cards) {
        const c = g.find(x.uid)!, n = numbers(g, c), card = held.get(x.uid);
        if (card) { dress(card, c, n, true); card.el.setAttribute('aria-label', describe(defOf(c), n)); }
        flash(x.uid, look(x.n));
        chron.shift(s, x.uid, x.n, n.power, x.from);
      }
      tally(g);
      const all = [...cards, ...rooms];
      if (all.some((x) => x.n > 0)) sound.gain();
      if (all.some((x) => x.n < 0)) sound.loss();
      await wait(cards.length > 4 ? 620 : 420);
    }
    for (const [r, b] of bays.entries()) if (g.claim(r) !== b.claim) await claimed(g, r);
    const mine = g.player(me).hand, late = mine.filter((c) => !same(cutOf(g, c), toldCuts.get(c.uid)));
    for (const uid of toldCuts.keys()) if (!mine.some((c) => c.uid === uid)) toldCuts.delete(uid);
    // A card that costs 1 already gets no cheaper, so for that one there's nothing to show.
    const moved = late.map((c) => {
      const cut = cutOf(g, c), told = toldCuts.get(c.uid), givers = [...cut.keys()].filter((k) => !told?.has(k)), x = held.get(c.uid);
      // The new Cost only comes out once the discount counts as shown.
      toldCuts.set(c.uid, cut);
      const n = numbers(g, c);
      return { c, x, n, givers, change: n.cost - (x?.n?.cost ?? n.cost) };
    }).filter((m) => m.change);
    if (!moved.length) return;
    const from = new Set(moved.flatMap((m) => m.givers));
    if (from.size) {
      announce(from); await wait(300);
      lend(moved.flatMap((m) => m.givers.map((id) => ({ from: rectOf(Number(id)), to: rectOf(m.c.uid), good: m.change < 0 }))));
      await wait(220);
    }
    for (const { c, x, givers, change } of moved) {
      players.release(c.uid);
      const at = rectOf(c.uid);
      if (!at) continue;
      gleam(x?.leaf, givers.length ? rectOf(Number(givers[0])) : undefined, change < 0, sumTime());
      sink(root, at, cornerOf(x, 'cost'), change < 0, tr('Cost {change}', { change: signed(change) }), sumTime());
    }
    await wait(LAND * 0.92);
    for (const { c, x, n, change } of moved) {
      if (x) { dress(x, c, n, true); x.el.setAttribute('aria-label', describe(defOf(c), n)); }
      flash(c.uid, change < 0 ? 'lent' : 'dimmed');
    }
    sound.tick(); await wait(420);
  }

  async function play(events: GameEvent[]): Promise<void> {
    root.style.setProperty('--pace', String(SPEED[store.pace]));
    let part = 0, acting: number | undefined, last = -1, called = -1;
    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      if (!root.isConnected) return;
      if (BEATS.has(e.t)) hurry = false;
      if (i > last) { last = Ledger.endOf(events, i); ledger.head(new Game(events[last].snap)); }
      if (e.t === 'hour' || e.t === 'end') part = 0;
      const ahead = events.findIndex((x, k) => k > i && (x.t === 'hour' || x.t === 'end'));
      if (ahead > 0) { part = table.live ? 1 : Math.max(part, Math.min(0.92, i / ahead)); setClock(e.snap.hour, part); } else if (e.t === 'end') setClock(e.snap.hour, 1);
      // Whenever a room does something, light the room up first, so it's clear who's responsible.
      // If it has an animation, that says it, and starts right away.
      const q = hurry || i === called ? null : players.cue(events, i, last, view);
      if (e.srcRoom !== undefined && e.srcRoom !== acting && e.t !== 'open') { roomActs(e.srcRoom, e.snap, !!q); if (!q) await wait(420); }
      acting = e.srcRoom;
      // Everything a card or a room does in one go is one animation.
      if (q && await players.perform(q)) {
        const n = q.parts.length - (q.parts.at(-1)!.kind === 'call' ? 1 : 0);
        // What it sets off in another card is shown the usual way.
        if (n < q.parts.length) called = i + n;
        i += n - 1;
        if (n && i === last) await settleUp(events[i].snap);
        continue;
      }
      if (!root.isConnected) return;
      const before = view as State | undefined, redraw = () => { view = e.snap; paint(meanwhile ? current() : new Game(cloneState(e.snap))); };
      if (e.t !== 'buff' && e.t !== 'lock') chron.event(e, before);
      const told = readUp(e), { card, visible, who } = told, from = sourceOf(e);
      if (e.t === 'reveal' && card) shownBy[card.uid] = card.def;
      players.release(e.uid); players.release(e.foe);
      dipped = i === called ? null : players.brush(e, before);
      switch (e.t) {
        case 'hour': {
          const rule = HOUSE[e.snap.house], dawn = new Game(e.snap).dawn, last = e.n! >= dawn, now = new Game(e.snap).turn, again = e.snap.still === 'now', extra = (rule?.candles ?? 0) + (last && !before?.late ? rule?.finale ?? 0 : 0);
          // What the last hour adds to the stake only hangs there once the clock has moved on.
          stake.hold();
          // The house rule is read out before anything else happens.
          if (rule && e.n === 1 && !again) { redraw(); houseActs(); banner(null, rule.name); say(tr('**House rule:** {text}', { text: rule.text })); await wait(1700); } else redraw();
          await settleUp(e.snap);
          if (extra) {
            const to = candles.getBoundingClientRect();
            lend([{ from: houseActs(), to, good: true }]); await wait(260);
            sink(root, to, candleCount.getBoundingClientRect(), true, signed(extra), sumTime()); await wait(LAND * 0.92);
            sound.gain(); await wait(260);
          }
          if (last) music.scene('last'); else if (bench) music.scene('match');
          setClock(e.n!);
          sound.clock();
          if (e.n === 1 || (again && !last)) sound.owl(); else if (last) sound.dawn();
          banner(again ? 'sun' : null, again ? (last ? tr('The last hour again') : tr('Hour {n} again', { n: e.n! })) : last ? tr('Last hour') : tr('Hour {n}', { n: e.n! }));
          say([again ? tr('The sun stood still, so it’s hour {n} again.', { n: e.n! }) : e.n! > HOURS ? tr('{card} keeps the night going for a seventh hour.', { card: CARDS.amaterasu.name }) : last ? tr('The last hour before dawn.') : tr('Hour {n} of {hours}.', { n: e.n!, hours: dawn }), e.snap.players[me].flatHour === now ? tr('Every card costs 4.') : e.snap.players[me].taxHour === now ? tr('Your cards cost 1 more, up to 6.') : ''].join(' ').trim());
          await wait(950); stake.go(); break;
        }
        case 'open': {
          const d = ROOMS[e.snap.rooms[e.room!].def], old = before?.rooms[e.room!];
          if (e.src !== undefined) { stroke(from, bays[e.room!].scene.getBoundingClientRect(), 'plain'); await wait(240); }
          const anew = (e.src !== undefined || meanwhile) && !!old?.open;
          if (anew) await curtainFalls(e.room!);
          say(anew ? tr('**{was}** turns into **{room}**. {text}', { was: ROOMS[old.def].name, room: d.name, text: d.text }) : tr('**{room}** opens. {text}', { room: d.name, text: d.text }));
          const unveiled = unveilRoom(e.room!);
          // You hear a place before you've quite seen it.
          setTimeout(() => sound.voice(d.id, 0.8), pace(520));
          redraw();
          await unveiled;
          await wait(Math.min(2000, 500 + d.text.length * 12)); break;
        }
        case 'draw': sound.draw(); redraw(); await wait(e.side === me ? 420 : 200); break;
        case 'give':
          // What the house lends you comes from its sign.
          maker = from ?? (HOUSE[e.snap.house]?.loan && e.srcRoom === undefined && e.snap.hour === 1 && !e.snap.stood ? houseActs() : undefined);
          if (maker) sound.create(); else sound.draw();
          redraw(); maker = undefined;
          await wait(760); break;
        case 'lock': {
          // Planning is over, so the stake is settled first. Only then does anybody get to see a card.
          if (!bench) { stake.hold(); stake.show(e.snap, new Game(e.snap).dawn); await wait(stake.go()); }
          // Everything that was played lies face down where it goes before anybody reveals. Yours is turned over, theirs follows one card at a time, and then the whole table lies still.
          // It takes as long at any match speed, because it's the only look you get at what they've done before it all starts.
          const was = before && new Game(before), next = new Game(e.snap), down = (c: Card) => !c.revealed && !c.veiled;
          const all = e.snap.rooms.flatMap((r) => [...r.cards[foe], ...r.sketches[foe]]), moved = all.filter((c) => { const at = was?.find(c.uid)?.room ?? -1; return at >= 0 && at !== c.room; });
          const theirs = [...moved, ...all.filter((c) => down(c) && !moved.includes(c))], mineToo = next.table(me).some(down) || e.snap.rooms.some((r) => r.sketches[me].some(down));
          if (theirs.some(down) || mineToo) say(tr('The cards are laid out, face down.'));
          steady = true;
          laying = new Map(theirs.map((c, i) => [c.uid, i * LAY]));
          redraw(); laying.clear();
          for (const c of theirs) { (moved.includes(c) ? sound.move : sound.lay)(); await wait(LAY); }
          if (theirs.length || mineToo) await wait(theirs.length ? STILL + 560 - LAY : STILL + 480);
          steady = false;
          chron.event(e, before);
          const mine = e.snap.first === me;
          banner('lantern', mine ? tr('You reveal first') : tr('They reveal first'), mine ? 'mine' : 'theirs');
          say(mine ? tr('You reveal first.') : tr('They reveal first.'));
          await wait(900); break;
        }
        case 'reveal': {
          say(tr('{who} is revealed.', { who }));
          await closeUp(e, 'reveal', () => { flippedBy = store.zoom ? e.uid : undefined; redraw(); flippedBy = undefined; });
          if (!card || !CARDS[card.def].sketch) sound.hang();
          await wait(380); break;
        }
        case 'touch': case 'commission': {
          say(e.t === 'touch' ? tr('{who} is touched. {text}', { who, text: card ? defOf(card).text : '' }) : tr('{who} finished its Commission.', { who }));
          await closeUp(e, e.t, redraw);
          await wait(200); break;
        }
        case 'progress':
          redraw(); means(e, told); await wait(480); break;
        case 'sense': redraw(); means(e, told); await wait(560); break;
        case 'call': redraw(); means(e, told); await wait(760); break;
        case 'assist': redraw(); if (e.what === 'tie') say(tr('{who} wins the tie.', { who })); else if (e.what === 'duel') say(tr('{card} lends {who} its Power for this duel.', { card: nameOf(e.snap, e.src), who: who.replace(/^./, (x) => x.toLowerCase()) })); ribbon(e.src!, 'display', tr('On Display')); flash(e.src, 'glow'); stroke(from, rectOf(e.uid), 'gain'); sound.unveil(); await wait(560); break;
        case 'seventh': redraw(); means(e, told); sound.unveil(); await wait(1200); break;
        case 'still': {
          redraw(); means(e, told); sound.unveil(); sound.dawn();
          const light = root.appendChild(h('i.standstill', { 'aria-hidden': 'true' }));
          setTimeout(() => light.remove(), Math.max(900, pace(2600)));
          await wait(1500); break;
        }
        case 'trade': {
          // Only the signs travel. The cards, the Sketches pinned to a sign and the numbers stay where they are.
          const two = [bays[e.room!], bays[e.n!]], at = two.map((x) => x.scene.getBoundingClientRect());
          for (const x of at) stroke(from, x, 'plain');
          await wait(260);
          say(tr('Two rooms trade places.')); sound.move(); redraw();
          two.forEach((x, k) => {
            const dx = at[1 - k].left - at[k].left, dy = at[1 - k].top - at[k].top, time = { duration: pace(1100), easing: 'cubic-bezier(.45,0,.3,1)' };
            x.el.style.zIndex = k ? '6' : '5';
            for (const y of [...x.scores, ...x.pins]) y.animate([{ transform: `translate(${-dx}px,${-dy}px)` }, { transform: 'none' }], time);
            x.scene.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], time).onfinish = () => { x.el.style.zIndex = ''; };
          });
          await wait(1300); break;
        }
        case 'merge': {
          // Two cards on the table become one: the other one goes into this.
          if (e.of !== undefined) {
            const it = before && new Game(before).find(e.of), at = rectOf(e.of), into = rectOf(e.uid);
            redraw(); say(tr('{other} and {card} become one card.', { other: nameOf(before ?? e.snap, e.of), card: who }));
            if (it && at && into && !hurry) { sound.lay(); void stow(ghost(root, at, cardSize(), face(defOf(it), undefined, false, it.owner === me)), into, pace(820)); await wait(640); }
            flash(e.uid, 'glow'); land(held.get(e.uid!)!.leaf); await wait(360); break;
          }
          // Every copy comes out of the hand and the deck, and goes into this one.
          const side = e.side!, was = before?.players[side], now = new Set([...e.snap.players[side].hand, ...e.snap.players[side].deck].map((c) => c.uid)), to = rectOf(e.uid), size = cardSize();
          const gone = [...(was?.hand ?? []), ...(was?.deck ?? [])].filter((c) => !now.has(c.uid)).map((c) => (was!.hand.includes(c) ? rectOf(c.uid) : undefined) ?? deckRect(side));
          redraw(); say(trn(e.n!, '{n} copy goes into it.', '{n} copies go into it.'));
          if (to && !hurry) for (const at of gone) { sound.lay(); void stow(ghost(root, at, size * 0.8, card && visible ? face(CARDS[card.def], undefined, false, side === me, lookOf(card.def, card)) : back(side === me)), to, pace(760)); await wait(120); }
          await wait(620); flash(e.uid, 'glow'); land(held.get(e.uid!)!.leaf); await wait(300); break;
        }
        case 'cradle': {
          // It goes from the hand into the arms of whoever asked for it. Your opponent sees that, but not which card it is.
          const at = rectOf(e.uid), into = rectOf(e.src);
          redraw(); say(tr(visible ? '{who} is in the care of {card} until the last hour.' : 'A card from their hand is in the care of {card} until the last hour.', { who, card: nameOf(e.snap, e.src) }));
          if (at && into && !hurry) { sound.lay(); void stow(ghost(root, at, cardSize() * 0.8, card && visible ? face(defOf(card), undefined, false, card.owner === me) : back(false)), into, pace(820)); await wait(680); }
          flash(e.src, 'glow'); flash(e.src, 'note', tr('Until the last hour')); await wait(420); break;
        }
        case 'wish': {
          const wish = WISHES[e.def!], mine = card?.owner === me;
          await holdUp(h('div.boon', null, h('img', { src: artUrl('wish.' + e.def), alt: '' })), icon('unveil'), mine ? tr('Your wish is granted') : tr('Their wish is granted'), wish, rectOf(e.uid), rectOf(e.uid), mine);
          redraw(); flash(e.uid, 'glow'); say(`${wish.name}. ${wish.text}`);
          if (e.def === 'fortune' && mine && !bench) {
            const to = raiseBtn.getBoundingClientRect();
            lend([{ from: rectOf(e.uid), to, good: true }]); await wait(300);
            luck.hidden = false; luck.animate([{ transform: 'scale(2.2)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: pace(420), easing: 'ease-out' });
            sound.coin();
          }
          await wait(420); break;
        }
        case 'frost': stroke(from, rectOf(e.uid), 'plain'); await wait(160); redraw(); means(e, told); await wait(events[i + 1]?.t === 'frost' ? 260 : 760); break;
        case 'omen': {
          redraw();
          if (!visible || !card) break;
          const pic = held.get(e.uid!)?.el.querySelector<HTMLElement>('.omen');
          pic?.animate([{ transform: 'rotateY(90deg) scale(1.25)', filter: 'brightness(2)' }, { transform: 'none', filter: 'none' }], { duration: pace(520), easing: 'cubic-bezier(.2,.8,.3,1)' });
          sound.draw(); say(`${who} turns up ${ARCANA[card.omens.split(' ')[0]].name}.`);
          await wait(520); break;
        }
        case 'dream': {
          // Your opponent's Conjurer has drawn a trick out of your hand. You aren't told until he's on the table.
          if (!visible && e.src === e.uid) { redraw(); break; }
          stroke(from, rectOf(e.uid), 'plain'); redraw();
          means(e, told);
          await wait(visible ? 760 : 160); break;
        }
        case 'fate': await fortune(e); redraw(); flash(e.uid, 'glow'); say(`${ARCANA[e.def!].name} comes true for ${who.replace(/^Y/, 'y').replace(/^T/, 't')}.`); await wait(320); break;
        case 'promise': redraw(); means(e, told); await wait(760); break;
        case 'snare': redraw(); stroke(from, bays[e.room!].scene.getBoundingClientRect(), 'loss'); means(e, told); await wait(900); break;
        case 'safe': redraw(); means(e, told); await wait(760); break;
        case 'ready': redraw(); stroke(from, rectOf(e.uid), 'plain'); means(e, told); await wait(420); break;
        case 'sketch': {
          redraw();
          if (e.def) {
            flash(e.uid, 'glow'); ribbon(e.uid!, 'sketch', CARDS[e.def].name); sound.sketch();
            say(tr('{who} repeats {card}: {text}', { who, card: CARDS[e.def].name, text: CARDS[e.def].text }));
            await wait(1000); break;
          }
          const again = e.src !== undefined && e.src !== e.uid;
          if (again) { ribbon(e.src!, 'display', tr('On Display')); flash(e.src, 'glow'); stroke(from, rectOf(e.uid), 'gain'); await wait(420); }
          flash(e.uid, 'glow'); ribbon(e.uid!, 'sketch', again ? tr('Once more') : tr('Sketch#one')); sound.sketch();
          if (card) say(`${who}: ${CARDS[card.def].text}`);
          await wait(700); break;
        }
        case 'banish': {
          const side = card!.owner, at = rectOf(e.uid);
          say(tr('{who} is used up and banished.', { who }));
          piles[side].banished.el.hidden = false;
          sound.banish();
          if (at && !hurry) void roll(ghost(root, at, Math.max(at.width, cardSize() * 0.8), face(CARDS[card!.def], undefined, false, side === me, lookOf(card!.def, card))), lostRect(side, 'banished'), pace(1100));
          redraw(); await wait(at ? 950 : 150); break;
        }
        case 'duel': {
          redraw();
          if (e.foe === undefined) { flash(e.uid, 'note', tr('Nobody to duel')); say(tr('{who} finds nobody to duel.', { who })); sound.back(); await wait(700); break; }
          const them = nameOf(e.snap, e.foe), low = (s: string) => s.replace(/^./, (x) => x.toLowerCase());
          say(!e.n ? tr('{who} and {them} are evenly matched.', { who, them: low(them) }) : e.n > 0 ? tr('{who} beats {them}.', { who, them: low(them) }) : tr('{who} loses to {them}.', { who, them: low(them) }));
          await crossSwords(e); break;
        }
        // A room or an Hour's start has turned the match around, so the lantern goes to the other side of the table.
        case 'first': redraw(); say(e.side === me ? tr('You reveal first this hour.') : tr('They reveal first this hour.')); flashLantern(e.side!); await wait(520); break;
        case 'full': redraw(); floatAt((e.side === me ? candles : foeName).getBoundingClientRect(), 'note', tr('Every candle spent')); sound.snuff(); await wait(620); break;
        case 'veil': {
          // Whatever keeps it face down moves: the Lady's own veil, or the one over the board. The card itself gives nothing away.
          const now = new Game(e.snap), lady = e.src !== undefined && e.src !== e.uid && !now.hushed ? now.find(e.src) : undefined;
          if (now.hushed) { stirVeil('shroud'); await wait(180); } else if (lady) { stirVeil(String(lady.uid)); stroke(from, rectOf(e.uid), 'plain'); await wait(260); }
          redraw(); means(e, told); await wait(900); break;
        }
        case 'trap': redraw(); means(e, told); await wait(760); break;
        case 'stone': stroke(from, rectOf(e.uid), 'plain'); await wait(180); redraw(); means(e, told); await wait(900); break;
        case 'mend': stroke(from, rectOf(e.uid), 'gain'); await wait(180); redraw(); means(e, told); await wait(800); break;
        case 'cost': redraw(); if (visible) stroke(from, rectOf(e.uid), (e.n ?? 0) <= 0 ? 'gain' : 'loss'); means(e, told); await wait(!visible ? (e.n ? 260 : 160) : e.n ? 620 : 420); break;
        case 'unveil': case 'tick': case 'start': {
          redraw();
          // Another card set this off, so show which one.
          if (from && e.src !== e.uid) { stroke(from, rectOf(e.uid), 'gain'); await wait(260); }
          flash(e.uid, 'glow');
          const tick = e.t !== 'unveil';
          if (visible) ribbon(e.uid!, e.t === 'tick' ? 'hour' : e.t, { unveil: tr('Unveil'), tick: tr('Hour’s end'), start: tr('Hour’s start') }[e.t]);
          (tick ? sound.tickTock : sound.unveil)();
          if (card && visible) say(`${who}: ${wordsOf(defOf(card))}`);
          await wait(tick ? 620 : 520); break;
        }
        case 'extra': {
          redraw();
          const a = AUGMENTS[card?.extra ?? ''];
          if (!a || !visible) break;
          ribbon(e.uid!, medal(a.id), a.name); flash(e.uid, 'glow'); say(`${who}: ${a.name}. ${a.text}`);
          await wait(420); break;
        }
        case 'blocked': {
          redraw();
          // The room has already lit up if it's the room's doing. A card gets the same treatment.
          if (e.src !== undefined) { ribbon(e.src, 'display', tr('On Display')); flash(e.src, 'glow'); stroke(from, rectOf(e.uid), 'loss'); await wait(380); }
          means(e, told);
          await wait(1000); break;
        }
        case 'resist': redraw(); stroke(from, rectOf(e.uid), 'loss'); means(e, told); await wait(650); break;
        case 'buff': {
          if (!visible || !e.n) { redraw(); means(e, told); await wait(90); break; }
          const after = events[i + 1];
          stroke(from, rectOf(e.uid), e.n > 0 ? 'gain' : 'loss');
          if (from && e.src !== e.uid) await wait(200);
          redraw(); means(e, told);
          // One ability hitting many cards reads as a quick run. Anything else gets its own moment.
          await wait(after?.t === 'buff' && after.src === e.src && after.srcRoom === e.srcRoom ? 250 : 640); break;
        }
        case 'destroy': {
          say(tr('{who} is destroyed.', { who }));
          stroke(from, rectOf(e.uid), 'loss'); if (from && e.src !== e.uid) await wait(220);
          const x = held.get(e.uid!), at = rectOf(e.uid);
          sound.destroy();
          // The next card may go at the same moment, when one ability destroys several.
          const together = events[i + 1]?.t === 'destroy' && events[i + 1].src === e.src && events[i + 1].srcRoom === e.srcRoom;
          const gone = at && !hurry ? burn(root, at, x?.leaf.querySelector<HTMLElement>('.face') ?? null, lostRect(card!.owner), pace(2100)) : null;
          redraw();
          await wait(together ? 220 : gone ? 1650 : 200); break;
        }
        case 'discard': {
          const name = CARDS[card?.def ?? 'hidden']?.name ?? tr('a card'), at = rectOf(e.uid), side = e.side!;
          say(tr(side === me ? 'You discard {card}.' : 'They discard {card}.', { card: name }));
          sound.discard();
          if (at && card && !hurry) {
            const size = cardSize(), g = ghost(root, at, size, face(defOf(card), undefined, false, side === me, lookOf(card.def, card)));
            if (side !== me) turn(g.leaf, back(false), pace(420));
            void toss(g, [innerWidth / 2, side === me ? at.top - size * 1.15 : at.bottom + size], lostRect(side), pace(1300));
          }
          redraw(); await wait(at ? 1150 : 200); break;
        }
        case 'bury': {
          const side = e.side!, at = deckRect(side), more = events[i + 1]?.t === 'bury';
          stroke(from, at, 'plain'); if (from) await wait(200);
          say(tr(side === me ? 'You bury {card}.' : 'They bury {card}.', { card: titleOf(card) }));
          sound.bury();
          // It comes off the deck, is turned over so everybody sees what it was, and goes under.
          if (card && !hurry) {
            const size = cardSize(), g = ghost(root, at, size, face(defOf(card), undefined, false, side === me, lookOf(card.def, card)));
            turn(g.leaf, back(side === me), pace(460));
            void toss(g, [at.left + at.width / 2 + size * 1.25, side === me ? at.top - size * 0.8 : at.bottom + size], lostRect(side), pace(1400));
          }
          redraw(); await wait(more ? 820 : 1250); break;
        }
        case 'exhume': {
          const grave = rectOf(e.uid), more = events[i + 1]?.t === 'exhume';
          if (from && e.src !== e.uid) { stroke(from, grave, 'plain'); await wait(260); }
          sound.exhume();
          say(tr('{who} is exhumed.', { who })); redraw();
          await wait(720);
          flash(e.uid, 'glow'); ribbon(e.uid!, 'exhume', tr('Exhumed'));
          await wait(more ? 420 : 760); break;
        }
        case 'move': case 'return': stroke(from, rectOf(e.uid), 'plain'); redraw(); means(e, told); await wait(e.t === 'move' ? 700 : 620); break;
        case 'stow': {
          const side = e.side!, at = rectOf(e.uid) ?? (from && new DOMRect(from.left + from.width / 2 - 20, from.top + from.height / 2 - 27, 40, 54));
          (lastSeen(e.uid!) ? sound.back : sound.create)();
          say(tr(side === me ? '{card} is shuffled into your deck.' : '{card} is shuffled into their deck.', { card: CARDS[e.def!].name }));
          if (at && !hurry) void stow(ghost(root, at, cardSize(), face(CARDS[e.def!], undefined, false, side === me, lookOf(e.def!, card))), deckRect(side), pace(1050));
          await wait(at ? 640 : 60); redraw(); sound.shuffle(); await wait(480); break;
        }
        case 'summon': {
          const old = lastSeen(e.uid!);
          // Called out of a deck or a hand: point at where it's coming from.
          if (old && old.room < 0 && from && e.src !== e.uid && prior(e.uid!)) { stroke(from, prior(e.uid!), 'plain'); await wait(300); }
          maker = from; if (old) sound.arrive(); else sound.create();
          say(tr('{who} arrives.', { who })); redraw(); maker = undefined;
          await wait(940); break;
        }
        case 'transform': stroke(from, rectOf(e.uid), 'plain'); redraw(); means(e, told); await wait(1000); break;
        case 'repaint': {
          stroke(from, rectOf(e.uid), 'gain'); if (from && e.src !== e.uid) await wait(180);
          sound.transform(); say(tr('{card} looks out from under the paint.', { card: titleOf(card) }));
          // The paint is dry before the new card does anything.
          redraw();
          if (visible) { flash(e.uid, 'glow'); ribbon(e.uid!, 'repaint', tr('Repainted')); }
          await wait(1020); break;
        }
        case 'distort': {
          stroke(from, rectOf(e.uid), 'plain'); if (from && e.src !== e.uid) await wait(180);
          sound.distort();
          redraw();
          const x = held.get(e.uid!);
          if (visible && card) {
            if (x) bend(x.leaf, pace(900));
            ribbon(e.uid!, 'distort', tr('Distorted'));
            say(tr('{who} is Distorted. Its Cost is now {cost} and its Power {power}.', { who, cost: new Game(e.snap).costOf(card), power: minus(card.base + card.mod) }));
          } else flash(e.uid, 'glow');
          // One ability bending a whole hand goes a little faster.
          const after = events[i + 1];
          await wait(!visible ? 200 : after?.t === 'distort' && after.src === e.src ? 620 : 980); break;
        }
        case 'steal': stroke(from, rectOf(e.uid), 'plain'); await wait(200); redraw(); means(e, told); await wait(900); break;
        case 'snuff': stroke(from, rectOf(e.uid), 'loss'); redraw(); means(e, told); await wait(700); break;
        case 'stake': redraw(); raised(e); await wait(1000); break;
        case 'due': {
          const b = bays[e.room!], def = ROOMS[e.snap.rooms[e.room!].def], name = def.name;
          redraw(); sound.due(def.id);
          b.el.classList.remove('warns'); void b.el.offsetWidth; b.el.classList.add('warns');
          say(tr(def.shut ? '**{room}** closes after this hour. {text}' : '**{room}** acts at the end of this hour. {text}', { room: name, text: def.text }));
          await wait(1500); b.el.classList.remove('warns'); break;
        }
        case 'widen': redraw(); sound.unveil(); floatAt((e.side === me ? handBox : foeHand).getBoundingClientRect(), 'note', tr('Room for {n} more cards', { n: e.n! })); await wait(620); break;
        case 'reprint': {
          redraw(); if (!visible || !card) break;
          means(e, told); await wait(760); break;
        }
        case 'candles': {
          redraw(); sound.unveil();
          if (e.when === 'stolen') {
            // It goes from one side's candles to the other's, by way of the thief.
            const [out, home] = [e.side === me ? foeName : candles, e.side === me ? candles : foeName].map((x) => x.getBoundingClientRect());
            stroke(out, from ?? home, 'loss'); floatAt(out, 'loss', '−1'); await wait(300);
            stroke(from ?? out, home, 'gain'); say(`${candleNote(e, e.side === me)}.`);
            await wait(200); floatAt(home, 'note', `+1 ${tr('now')}`); await wait(700); break;
          }
          const n = e.n ?? 0, to = (e.side === me ? candles : foeName).getBoundingClientRect(), good = n > 0, when = { now: tr('now'), next: tr('next hour'), always: tr('every hour'), last: tr('in the last hour') }[(e.when ?? 'next') as 'next'];
          stroke(from, to, good ? 'gain' : 'loss');
          say(`${candleNote(e, e.side === me)}.`);
          await wait(160); floatAt(to, 'note', `${signed(n)} ${when}`);
          await wait(760); break;
        }
        case 'room': redraw(); if (e.room !== undefined) { bays[e.room].el.classList.add('opening'); setTimeout(() => bays[e.room!].el.classList.remove('opening'), 900); } if (e.srcRoom === undefined) sound.bolt(); await wait(700); break;
        case 'end':
          stake.hold(); redraw(); await settleUp(e.snap);
          // The stake has doubled already, unless the night ended before its time.
          if (!bench) await wait(stake.go());
          if (bench) { say(tr('Dawn. The night starts over, and everything stays where it is.')); await wait(1300); break; }
          if (isPlayedOut(e.snap.result)) for (const [r, b] of bays.entries()) {
            const w = new Game(e.snap).winning(r);
            b.el.classList.add(w === me ? 'won' : w === null ? 'level' : 'lost');
            sound.verdict(w === me); await wait(560);

          }
          await wait(400); break;
      }
      dipped = undefined;
      // Some abilities only announce what will happen to others.
      const ahead2 = e.t === 'unveil' && !hurry ? players.foretell(e) : null;
      if (ahead2) await players.perform(ahead2);
      if (i === last) await settleUp(e.snap);
    }
  }

  /** With a number, it answers a raise from the same hour, which then counts at once. */
  function raised({ side, n }: GameEvent): void {
    sound.stake();
    banner('coin', side === me ? tr('You raise the stakes') : tr('{opponent} raises the stakes', { opponent: table.opponent }), side === me ? 'mine' : 'theirs');
    const mine = side === me, { opponent } = table;
    say(n ? tr(mine ? 'You raise too. The stake is {stake} now.' : '{opponent} raises too. The stake is {stake} now.', { opponent, stake: florins(n) }) : mine ? tr('You raise the stakes.') : tr('{opponent} raises the stakes.', { opponent }));
    raiseBtn.classList.remove('bump'); void raiseBtn.offsetWidth; raiseBtn.classList.add('bump');
  }

  // ---- turns ------------------------------------------------------------------------------------
  async function run(events: Promise<GameEvent[] | null>): Promise<void> {
    const staged = view && current();
    busy = true; hurry = false; selected = null; hideTip(); putAway();
    watching = !table.live;
    if (staged) paint(staged);
    if (staged) attend();
    if (staged && table.live) say(tr('Your turn is in. Waiting for {opponent}.', { opponent: table.opponent === tr('Your friend') ? tr('your friend') : table.opponent }));
    const list = await events;
    sent = false;
    if (!root.isConnected) return;
    // The turn is yours again, with everything where you had put it.
    if (!list) { busy = hurry = false; say(tr('Your turn is yours again.')); draw(); return; }
    watching = true; spent = 0;
    plan = [];
    await play(list);
    watching = false;
    if (!root.isConnected) return;
    if (bench) changed();
    checkScreen();
    if (view.result) { finish(); return; }
    busy = false; hurry = false;
    say(bench ? tr('Drag cards from “All cards” to either side of a room, then end the hour. Right-click an empty space to summon a goose.') : view.hour >= new Game(view).dawn ? tr('Last hour. Win two of the three rooms.') : tr('Play cards, then end the hour.'));
    draw();
    table.seen?.();
    while (later.length && !busy) later.shift()!();
  }
  const tellCuts = (g: Game) => { toldCuts.clear(); for (const c of g.player(me).hand) toldCuts.set(c.uid, cutOf(g, c)); };
  /** The numbers on screen have to match the match itself. If they ever don't, the technical log says so. */
  function checkScreen(): void {
    const g = new Game(view), on = g.table();
    for (const c of on) {
      const says = held.get(c.uid)?.front?.querySelector('.power')?.textContent, is = minus(g.power(c));
      if (says !== is) log(`  WARN the screen shows ${says ?? 'nothing'} on ${c.def}#${c.uid}, which has ${is}`);
    }
    tellCuts(g);
    g.totals().forEach((t, r) => { if (t.join() !== bays[r].was.join()) log(`  WARN the screen shows ${bays[r].was.join(' to ')} in room ${r + 1}, which is ${t.join(' to ')}`); });
    ledger.sync(g);
    log(`the screen shows ${on.length} cards on the table`);
  }
  const submit = () => {
    if (busy || over || (table.undo && performance.now() - pressed < 350)) return;
    if (coach && !coach.may('end')) return;
    pressed = performance.now();
    putAway();
    remember();
    sound.wind();
    if (table.undo) sent = 'in';
    void run(table.submit({ intents: plan }));
  };
  /** Whether it makes sense to ask for your turn back: not in the last moments, and not again right after asking. */
  const undoable = () => !over && busy && !watching && (sent === 'in' || (!!sent && performance.now() - sent > 4000)) && !!table.live && !table.live.cut && (table.live.left === null || table.live.left > 1500);
  function takeBack(): void {
    // Pressing it over and over would only keep the server busy.
    if (!undoable() || performance.now() - pressed < 350) return;
    pressed = performance.now();
    if (!table.undo?.()) return;
    sound.back();
    // Nothing changes here before the server agrees. If the hour was already being played out, it comes instead, and your turn stands.
    sent = pressed; say(tr('Asking for your turn back…')); draw();
  }
  async function raise(): Promise<void> {
    if (busy || over || (coach && !coach.may('raise'))) return;
    const keep = plan;
    aside(await table.raise());
    plan = keep; draw();
  }
  /** Something that happens while the plan is still being made, without losing the plan. */
  function aside(events: GameEvent[]): void {
    if (!events.length || over) return;
    if (table.live && watching) { later.push(() => aside(events)); return; }
    view = events.at(-1)!.snap;
    if (!busy || table.live) draw();
    for (const e of events) if (e.t === 'stake') { raised(e); chron.event(e, undefined); }
  }
  table.onAside = aside;
  // The hour was played out without your turn, or the match has ended.
  table.onTurn = (events) => { if (over) return; if (watching) later.push(() => void run(Promise.resolve(events))); else void run(Promise.resolve(events)); };
  // The minute hand goes round once. When it's back at the top the hour is over, and whatever you've planned is your turn.
  let late = false;
  table.onLive = ({ left, foe: how, cut }: Live) => {
    if (over || !root.isConnected) return;
    spent = left === null ? 0 : 1 - left / TURN;
    const soon = left !== null && left <= 10_500 && !watching;
    if (!watching && view) setClock(view.hour, spent);
    endBtn.classList.toggle('late', soon && !busy);
    if (soon && !busy && left > 0) { late = !late; (late ? sound.tick10 : sound.tock10)(); }
    const news = cut ? tr('You’ve lost the connection. Trying to get back…') : how === 'away' ? tr('{opponent} lost the connection. If they’re not back when the hour ends, you win.', { opponent: table.opponent }) : '';
    if (news !== lost) { lost = news; tell(); }
    foeIs.hidden = how === 'thinking';
    // An unanswered question gets lost with the connection, and your turn is sent again when it comes back.
    if (cut && sent) sent = 'in';
    if (sent && endBtn.disabled === undoable()) draw();
    if (left !== null && left <= 0 && !busy && view) { if (dragging) dispatchEvent(new Event('pointercancel')); submit(); }
  };

  /** Why the door is shut. */
  const staying = () => tr('You raised, so you stay for this hour, unless {opponent} raises too.', { opponent: table.opponent });
  function askRetreat(): void {
    if (!current().mayRetreat(me)) { sound.stay(); say(staying()); leaveBtn.classList.remove('refused'); void leaveBtn.offsetWidth; leaveBtn.classList.add('refused'); return; }
    const d = modal(h('div.placard.ask', null, h('h2', null, tr('Retreat now?')),
      h('p', null, view.players[me].fortune ? tr('The Genie keeps your stake safe, but the match ends.') : tr('You lose the stake of {stake} and the match ends.', { stake: florins(view.stake) })),
      h('div.row', null, h('button.primary', { onclick: () => {
        d.close();
        if (over) return;
        sound.retreat();
        // While you wait for the other player's turn, the end of the match comes instead of it.
        if (busy) void table.retreat(); else void run(table.retreat());
      } }, tr('Retreat')),
        h('button.quiet', { onclick: () => d.close() }, tr('Keep playing')))));
  }

  function finish(): void {
    // The hour is over, so the board can be looked at again, but not played on.
    over = true; busy = false; hurry = false;
    lost = ''; foeIs.hidden = true; endBtn.classList.remove('late');
    const r = view.result!, won = r.winner === me, level = r.winner === null, rec = store.record;
    if (coach) { draw(); music.scene('menu'); sound.win(); say(tr('You won.')); leaveBtn.title = home; leaveBtn.setAttribute('aria-label', home); leaveBtn.onclick = leave; coach.over(); return; }
    if (level) rec.drawn++; else if (won) rec.won++; else rec.lost++;
    const had = rec.florins, more = finished?.(level ? null : won), extra = rec.florins - had;
    const who = fullName ?? table.opponent, pay = settle(store.museum, rec.florins, view, r, me, deck, new Game(view).totals(), { name: who, lots: offered(played(view, foe, shownBy), played(view, me, shownBy)), rival }, store.wins), { cheer } = pay;
    rec.florins = pay.after;
    const rare = store.museum.lots.filter((x) => x.unique && !x.kept);
    save();
    music.scene('menu');
    (won ? sound.win : sound.lose)();
    const why = r.reason === 'retreat' ? (won ? tr('{opponent} retreated.', { opponent: table.opponent }) : tr('You retreated.'))
      : r.reason === 'forfeit' ? (won ? tr('{opponent} lost the connection and didn’t come back, so the match is yours.', { opponent: table.opponent }) : tr('You lost the connection for too long, so it counts as a forfeit.'))
      : r.reason === 'power' ? tr('Rooms were level, so total Power decided it.') : level ? tr('Rooms and Power were level.') : won ? tr('You won more rooms.') : tr('They won more rooms.');
    draw();
    const purse = h('b', null, String(pay.before - extra));
    const d = modal(h('div.placard.ask.result', null,
      h('h2', null, level ? tr('A draw') : won ? tr('The salon is yours') : tr('They take the salon')),
      h('p', null, why),
      !isPlayedOut(r) ? null : h('div.verdict', null, ...bays.map((b, i) => {
        const x = h('div', null, h('img', { src: artUrl('room.' + view.rooms[i].def), alt: ROOMS[view.rooms[i].def]?.name ?? '' }), h('b', null, minus(b.was[me])), h('span', null, minus(b.was[foe])));
        const end = new Game(view), w = end.winning(i);
        x.classList.add(w === me ? 'won' : w === null ? 'level' : 'lost');
        if (b.claim !== null) x.append(h('small', null, h('i.unicorn'), wonBy(end, i, b.claim)));
        else if (w !== null && b.was[me] === b.was[foe]) x.append(h('small', null, tieBy(end)));
        return x;
      })),
      more?.news,
      h('ul.earned', null, ...[...pay.lines, ...(extra ? [[tr('Draft winnings'), extra] as const] : [])].map(([what, n]) => h('li', null, h('span', null, what), h('b', null, n ? signed(n) : '0'))),
        h('li.total', null, h('span', null, tr('Your purse')), h('span', null, icon('coin'), purse))),
      cheer?.beaten ? h('p.twice', null, tr('You’ve beaten {name} for the first time. It’s in your guest book, and your whole wall draws {n}% more for good.', { name: who, n: FAMOUS })) : null,
      cheer?.minutes ? h('p.twice', null, tr('People heard about it: twice as many visit your museum for {time}.', { time: lasting(cheer.minutes * 60_000) }), cheer.gathered ? ` ${tr('Your {kind} paintings draw {n}% more until you move city.', { kind: tagName('Wild Hunt'), n: cheer.gathered })}` : '') : null,
      pay.market && h('p.twice', null, tr('{room} doubled your florins and mastery points.', { room: pay.market.name })),
      promotions(pay.promoted),
      more?.note,
      h('div.requests', null, ...pay.requests.map((q) => requestRow(q.text, q.to, q.goal, q.pay))),
      h('div.row', null, h('button.primary', { onclick: () => { d.close(); again(); } }, more?.next ?? tr('Play again')),
        more?.next === tr('Visit the auction') ? null : h('button.quiet', { onclick: () => { d.close(); location.hash = '#auction'; } }, tr('Visit the auction')),
        more?.last ? null : h('button.quiet', { onclick: () => { d.close(); leave(); } }, home),
        h('button.quiet', { onclick: () => d.close() }, tr('Look at the rooms')))));
    if (rare.length) uniqueFound(rare, () => { d.close(); location.hash = '#auction'; });
    // Count the coins into the purse.
    const step = Math.sign(pay.after - pay.before + extra);
    let n = pay.before - extra;
    if (step) { const t = setInterval(() => { n += step; purse.textContent = String(n); sound.coin(); if (n === pay.after || !d.isConnected) clearInterval(t); }, 140); }
    leaveBtn.title = home; leaveBtn.setAttribute('aria-label', home); leaveBtn.disabled = false; leaveBtn.onclick = leave;
    say(level ? tr('A draw.') : won ? tr('You won.') : tr('You lost.'));
  }

  music.scene('match');
  sound.shuffle();
  void (ready ?? sleep(0)).then(() => { if (root.isConnected) void run(table.begin()); });
  return root;
}

/** There's a new unique painting in the auction. This lies over the end of the match, so nobody plays on without knowing. */
function uniqueFound(lots: Lot[], go: () => void): void {
  const cards = lots.map((x) => CARDS[x.id].name).join(', '), d = modal(h('div.placard.ask.found', null,
    h('h2', null, trn(lots.length, 'A unique painting', 'Unique paintings')),
    h('div.fan', null, ...lots.map((x) => h('span.card', null, face(CARDS[x.id], { power: x.power, printed: CARDS[x.id].power, cost: CARDS[x.id].cost, printedCost: CARDS[x.id].cost, unique: true })))),
    h('p', null, trn(lots.length, '{cards} is at the auction for {m}, and stays there until you buy it. The card then keeps this name plate for good.', '{cards} are at the auction, and stay there until you buy them. The cards then keep this name plate for good.', { cards, m: florins(price(lots[0].power)) })),
    h('div.row', null, h('button.primary', { onclick: () => { d.close(); go(); } }, tr('Visit the auction')), h('button.quiet', { onclick: () => d.close() }, tr('Not now')))));
  // A click that was meant for Play again mustn't close it.
  d.addEventListener('click', (e) => { if (e.target === d) e.stopImmediatePropagation(); }, true);
}

export function requestRow(text: string, have: number, goal: number, pay: number): HTMLElement {
  const row = h('div.request', null, h('span', null, text), h('b', null, icon('coin'), String(pay)), h('i.bar', { style: `--at:${Math.round((100 * have) / goal)}%` }), h('small', null, have >= goal ? tr('Paid') : tr('{have} of {goal}', { have, goal })));
  if (have >= goal) row.classList.add('paid');
  return row;
}
