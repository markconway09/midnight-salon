import { ARCANA, CARDS } from '../engine/cards';
import { DARK_ROOM, ROOMS } from '../engine/rooms';
import { Game, cloneState } from '../engine/game';
import { type Card, type Clash, type GameEvent, type Intent, type Side, type State, HOURS, ROOM_SPACES, other } from '../engine/types';
import { log } from '../net/backend';
import type { Table } from '../net/table';
import { candleNote, chronicle } from './chronicle';
import { artUrl, back, CLASH_ICON, defOf, describe, face, hideTip, infoFor, type Numbers, showCard, showRoom, textOf, tipFor } from './card';
import { bend, carry, flake, ghost, land, paintIn, roll, settle as arrive, stow, tilt, toss, travel, turn } from './motion';
import { type Fate, lastLost, openPiles, pile } from './piles';
import { calm, h, iconButton, minus, modal, rules, signed, sleep } from './dom';
import { icon, type IconName } from './icons';
import { florins, settle } from './meta';
import { options } from './options';
import { music, sound } from './sound';
import { save, store } from './store';

const SPEED = { relaxed: 1.45, normal: 1, quick: 0.5 };
/** Events that start a new beat. Clicking skips ahead to the next one. */
const BEATS = new Set(['hour', 'open', 'lock', 'reveal', 'touch', 'commission', 'end']);

/** What surrounds a match: the deck's name, where it leads, and what else a result means. */
export interface Setting {
  deckName: string;
  leave(): void;
  again(): void;
  /** What to call the place `leave` goes to. */
  home: string;
  /** Hears the result (null for a draw). Can add a note to the result window and rename the button that carries on, which may be all that's left to do. */
  finished?(won: boolean | null): { note: HTMLElement; next: string; last: boolean };
}

export function matchScreen(table: Table, deck: string[], { deckName, leave, again, home, finished }: Setting): HTMLElement {
  const me = table.side, foe = other(me);
  let view: State;              // the last state the table told us about
  let plan: Intent[] = [];
  let busy = true;
  let selected: number | null = null;
  let over = false;
  let hurry = false;

  // ---- fixed furniture --------------------------------------------------------------------------
  const foeHand = h('div.foe-hand', { 'aria-label': 'Opponent’s hand' });
  const foeName = h('div.who.theirs', null, h('span.first', { title: 'Reveals first this hour' }, icon('lantern')), h('b', null, table.opponent), foeHand);
  const myName = h('div.who.mine', null, h('span.first', { title: 'Reveals first this hour' }, icon('lantern')), h('b', null, store.museum.name));
  const handBox = h('div.hand', { 'aria-label': 'Your hand' });
  const caption = h('p.caption', { 'aria-live': 'polite' });

  // A real watch from about 1790, and the button that ends the hour. The night runs from one o'clock to six.
  const hourHand = h('i.hand-hour'), minuteHand = h('i.hand-minute');
  /** Set the time. `part` is how far through the hour's reveals we are, from 0 to 1. */
  const setClock = (hour: number, part = 0) => { hourHand.style.rotate = `${(hour + part) * 30}deg`; minuteHand.style.rotate = `${(hour + part) * 360}deg`; };
  const endLabel = h('b', null, 'End hour');
  const endBtn = h('button.clock', { onclick: () => submit() }, h('span.dial', null, hourHand, h('i.hub'), minuteHand), endLabel);
  const hourCount = h('span.tally');
  const candles = h('div.candles', { role: 'img' }), candleCount = h('span.tally', { 'aria-hidden': 'true' });
  const undoBtn = iconButton('undo', 'Undo', () => { plan.pop(); selected = null; sound.back(); draw(); });

  // Stake: a pile of coins you press to raise, with a florin beside it for each player who has.
  const coins = h('span.coins');
  const stakeNow = h('b');
  const stakeNext = h('small');
  const seals = [h('i.seal'), h('i.seal')];
  seals[foe].classList.add('theirs'); seals[me].classList.add('mine');
  seals[foe].title = `${table.opponent} raised`; seals[me].title = 'You raised';
  const raiseBtn = h('button.stake', { onclick: () => raise() }, coins, stakeNow, h('span.raise-chip', null, icon('arrow'), '×2'));
  const leaveBtn = iconButton('door', 'Retreat', () => askRetreat());
  const optionsBtn = iconButton('gear', 'Options', () => options());
  const chron = chronicle(me, table.opponent);

  // Everything that isn't in play: what's left to draw, and what's been lost. Click to look through it.
  const piles = [0, 1].map((side) => ({
    deck: pile('deck', 'Deck', () => showPiles(side as Side, 'deck')),
    lost: pile('lost', 'Lost', () => showPiles(side as Side, view?.players[side].discard.length && !view.players[side].destroyed.length ? 'discard' : 'destroyed')),
    banished: pile('banished', 'Banished', () => showPiles(side as Side, 'banished')),
  }));
  foeName.append(h('div.piles', null, piles[foe].deck.el, piles[foe].lost.el, piles[foe].banished.el));
  /** Whether the deck can fill the portfolio at all. If not, it stays off the table until something else does. */
  const sketches = deck.some((id) => CARDS[id]?.sketch);
  const showPiles = (side: Side, tab: Fate) => { if (view && (!busy || over)) { hideTip(); sound.pick(); openPiles(current().s, side, me, { name: deckName, cards: deck }, side === me ? tab : tab === 'deck' ? 'discard' : tab); } };
  const deckRect = (side: Side) => piles[side].deck.el.querySelector('.stack')!.getBoundingClientRect();
  const lostRect = (side: Side, kind: 'lost' | 'banished' = 'lost') => piles[side][kind].el.querySelector('.stack')!.getBoundingClientRect();

  const bays = [0, 1, 2].map((r) => {
    const name = h('b'), text = h('span');
    const scores = [h('span.score', null, h('i', null, '0')), h('span.score', null, h('i', null, '0'))];
    const rows = [h('div.row-cards'), h('div.row-cards')];
    const plate = h('button.plate', { onclick: () => { const d = ROOMS[view.rooms[r].def]; if (d && !busy) showRoom(d); } }, name, text);
    // Sketches hang from pins on the picture itself, so they don't take a space from either side.
    const pins = [h('div.pins'), h('div.pins')];
    pins[foe].classList.add('theirs'); pins[me].classList.add('mine');
    const scene = h('div.scene', null, h('div.drapes', null, h('i'), h('i')), plate, scores[foe], scores[me], pins[foe], pins[me]);
    scores[foe].classList.add('theirs'); scores[me].classList.add('mine');
    rows[foe].classList.add('theirs'); rows[me].classList.add('mine');
    const drop = h('button.drop', { onclick: () => tryAct(r) }, 'Play here');
    // What this room would do to the card you're holding, or why it won't take it.
    const notes = h('div.notes', { role: 'status' });
    const el = h('section.bay', { 'data-room': r }, rows[foe], scene, rows[me], notes, drop);
    el.addEventListener('click', (e) => { if (selected !== null && !busy && !over && !(e.target as Element).closest('.card, .plate, .drop')) tryAct(r); });
    return { el, name, text, scene, scores, rows, pins, notes, said: '', drop, was: [0, 0] };
  });
  const touchBtn = h('button.touch-now', { onclick: () => tryTouch() }, icon('touch'), 'Touch');

  const root = h('main.match', null,
    h('header.lintel', null, foeName, h('div.right', null, chron.button, optionsBtn, leaveBtn)),
    h('div.bays', null, ...bays.map((b) => b.el)),
    chron.el,
    caption,
    h('footer.sill', null,
      h('div.stakes', null, myName, h('div.purse', null, seals[me], raiseBtn, seals[foe]), stakeNext),
      h('div.piles', null, piles[me].deck.el, piles[me].lost.el, piles[me].banished.el),
      handBox,
      h('div.go', null, h('div.supply', null, candles, h('div.row', null, candleCount, undoBtn)), h('div.time', null, hourCount, endBtn))),
    touchBtn);

  // ---- cards ------------------------------------------------------------------------------------
  interface Held { el: HTMLButtonElement; leaf: HTMLElement; front: HTMLElement | null; key: string; card: Card; shown: boolean; n?: Numbers }
  const held = new Map<number, Held>();

  const current = (): Game => {
    const g = new Game(cloneState(view));
    if (!busy) plan = plan.filter((i) => g.stage(me, i));
    return g;
  };
  /** The match as it would be without one of your planned cards. */
  const without = (uid: number): Game => {
    const g = new Game(cloneState(view));
    for (const i of plan) if (i.uid !== uid) g.stage(me, i);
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
    infoFor(el, () => (mine.shown ? { def: defOf(mine.card), n: mine.n } : null));
    el.addEventListener('pointerdown', (e) => startDrag(e, mine));
    el.addEventListener('click', () => { if (!justDragged) tap(mine); });
    return x;
  }

  /**
   * What ongoing effects give each card, as far as the player has been shown. While an hour plays out, a card's
   * Power only counts these, so every bonus is seen arriving from the card or room it comes from.
   */
  type Parts = Map<string, number>;
  interface Shift { uid: number; n: number; now: number; from: string }
  const told = new Map<number, Parts>();
  const partsOf = (g: Game, c: Card): Parts => new Map(g.parts(c).map((p) => [p.from === 'room' ? 'room' : String(p.from.uid), p.n]));
  /** The same for a side's bonuses in a room, by source. One that multiplies has an x in front. */
  const bonusOf = (g: Game, r: number, side: Side): Parts => {
    const out: Parts = new Map();
    for (const b of g.bonuses(r, side)) {
      const id = b.from === 'room' ? 'room' : String(b.from.uid), key = b.by ? `x${id}` : id;
      out.set(key, b.by ? (out.get(key) ?? 1) * b.by : (out.get(key) ?? 0) + (b.n ?? 0));
    }
    return out;
  };
  const toldRooms = [0, 1, 2].map((): Parts[] => [new Map(), new Map()]);
  /** And for what your cards on the table take off the Cost of a card in your hand. */
  const cutOf = (g: Game, c: Card): Parts => { const out: Parts = new Map(); for (const x of g.discounts(c)) out.set(String(x.from.uid), (out.get(String(x.from.uid)) ?? 0) + x.n); return out; };
  const toldCuts = new Map<number, Parts>();
  const same = (a: Parts, b: Parts = new Map()) => a.size === b.size && [...a].every(([k, n]) => b.get(k) === n);
  const seenOf = (g: Game, c: Card): Parts => (c.room < 0 || !c.revealed ? new Map() : busy ? told.get(c.uid) ?? new Map() : partsOf(g, c));
  /** Ongoing effects that have changed and haven't been shown yet, grouped by where they come from. */
  function untold(g: Game): Shift[] {
    const out: Shift[] = [], on = g.table();
    for (const uid of told.keys()) if (!on.some((c) => c.uid === uid)) told.delete(uid);
    for (const c of on) {
      const was = told.get(c.uid), now = partsOf(g, c);
      for (const from of new Set([...now.keys(), ...(was?.keys() ?? [])])) {
        const n = (now.get(from) ?? 0) - (was?.get(from) ?? 0);
        if (n) out.push({ uid: c.uid, n, now: now.get(from) ?? 0, from });
      }
    }
    const rank = (x: Shift) => (x.from === String(x.uid) ? 2e9 : x.from === 'room' ? 1e9 + g.find(x.uid)!.room : Number(x.from));
    return out.sort((a, b) => rank(a) - rank(b));
  }

  /** What the room stops a card from doing. Once it's face up, its Unveil and anything the room did to it are in the past. */
  const offOf = (g: Game, c: Card): Clash[] => (c.room < 0 || c.def === 'hidden' ? []
    : g.clashes(c, c.room).filter((x) => !c.revealed || ['display', 'hour', 'touch', 'pinned'].includes(x.what)));

  const numbers = (g: Game, c: Card): Numbers => {
    const d = defOf(c), seen = seenOf(g, c), own = g.raw(c);
    // A discount is only on the card once it has been seen arriving.
    const cut = busy && c.room < 0 && c.owner === me && c.def !== 'hidden' && !same(cutOf(g, c), toldCuts.get(c.uid)) ? held.get(c.uid)?.n?.cost : undefined;
    const name = (from: string) => (from === 'room' ? ROOMS[g.s.rooms[c.room].def].name : from === String(c.uid) ? 'Its own ability' : CARDS[g.find(Number(from))?.def ?? '']?.name ?? 'A card that has left');
    return {
      power: [...seen.values()].reduce((a, n) => a + n, own), printed: d.power, cost: c.room >= 0 ? Math.max(0, c.cost + c.costMod) : cut ?? g.costOf(c), printedCost: d.cost, live: c, off: offOf(g, c),
      why: () => [['Printed on the card', d.power], ...(own === d.power ? [] : [['Lasting changes', own - d.power] as [string, number]]), ...[...seen].map(([from, n]) => [name(from), n] as [string, number])],
    };
  };

  /** Give a card the face it should have now. Returns the one it had, if that was different. */
  function dress(x: Held, c: Card, n: Numbers, visible: boolean): HTMLElement | null {
    const key = visible ? [c.def, c.dream, c.omens.split(' ')[0], c.omens && c.mark, c.owner, c.room >= 0, n.power, n.cost, c.snuffed, c.touched, c.progress, c.done, c.stone, ...(n.off ?? []).map((o) => o.what)].join() : `back${c.owner}`, was = x.front;
    x.n = n;
    if (x.key === key) return null;
    const next = visible ? face(defOf(c), n, false, c.owner === me) : back(c.owner === me);
    if (was) was.replaceWith(next); else x.leaf.prepend(next);
    x.key = key; x.front = next;
    return was;
  }

  /** A side's Power in a room, counting only what has been shown. */
  function shownTotal(g: Game, r: number, side: Side): number {
    let v = 0, times = 1;
    for (const c of g.at(r, side)) v += numbers(g, c).power;
    for (const [key, n] of busy ? toldRooms[r][side] : bonusOf(g, r, side)) if (key.startsWith('x')) times *= n; else v += n;
    return v > 0 ? v * times : v;
  }
  /** Put the Power of each side on the rooms. */
  function tally(g: Game): void {
    g.s.rooms.forEach((_, r) => {
      const b = bays[r], t = [0, 1].map((side) => shownTotal(g, r, side as Side));
      for (const side of [0, 1] as Side[]) {
        const el = b.scores[side];
        if (b.was[side] !== t[side]) {
          el.firstElementChild!.textContent = minus(t[side]);
          el.classList.remove('up', 'down'); void el.offsetWidth; el.classList.add(t[side] > b.was[side] ? 'up' : 'down');
          b.was[side] = t[side];
        }
        el.classList.toggle('ahead', t[side] > t[other(side)]);
        el.setAttribute('aria-label', `${side === me ? 'Your' : 'Their'} Power here: ${t[side]}`);
      }
    });
  }

  /**
   * Draw a state. Cards keep their element, so moving between zones animates from where they were, and new
   * cards come from wherever they were kept: the deck, the lost pile, or nowhere at all if they've just been made.
   * Returns the ongoing effects that are different now, so playback can point them out.
   */
  let lamps = { hour: 0, n: 0 };
  const landing = { lost: [0, 0], banished: [0, 0] };
  let drawn: State | undefined, flippedBy: number | undefined, maker: DOMRect | undefined;
  function paint(g: Game): Shift[] {
    const s = g.s, turned: [Held, HTMLElement][] = [], prior = drawn;
    drawn = s;
    const before = new Map<number, DOMRect>();
    for (const [uid, x] of held) if (x.el.isConnected) { before.set(uid, x.el.getBoundingClientRect()); arrive(x.el); }
    const live = new Set<number>(), still = busy || over;
    const staged = new Set(busy ? [] : plan.map((i) => i.uid));
    const touching = new Set(busy ? [] : plan.filter((i) => i.type === 'touch').map((i) => i.uid));

    const place = (c: Card, box: HTMLElement, at: number) => {
      live.add(c.uid);
      const x = elementFor(c);
      // A new painting on the same card: whatever the old one did for itself went with it, and isn't a loss.
      if (x.card.def !== c.def) told.get(c.uid)?.delete(String(c.uid));
      // Once the hour ends, everything played lies face down until its turn comes.
      const visible = c.def !== 'hidden' && !(busy && c.room >= 0 && !c.revealed), inPlay = c.room >= 0, d = defOf(c), n = numbers(g, c), was = dress(x, c, n, visible);
      if (was && (x.shown !== visible || (visible && x.card.def !== c.def)) && c.uid !== flippedBy) turned.push([x, was]);
      x.card = c; x.shown = visible;
      const canMove = !still && c.owner === me && inPlay && g.canMoveAtAll(c);
      const canTouch = !still && c.owner === me && !g.whyNotTouch(c);
      const affordable = !inPlay && [0, 1, 2].some((r) => !g.whyNotPlay(me, c, r));
      const cls = { hung: inPlay, waiting: inPlay && !c.revealed, staged: staged.has(c.uid), touching: touching.has(c.uid), movable: canMove, touchable: canTouch,
        selected: c.uid === selected, snuffed: c.snuffed, dear: !inPlay && !still && !affordable && c.owner === me, playable: !still && affordable && c.owner === me };
      if (x.el.classList.contains('dragging')) Object.assign(cls, { dragging: true });
      x.el.className = ['card', ...Object.entries(cls).filter(([, on]) => on).map(([k]) => k)].join(' ');
      x.el.setAttribute('aria-label', visible ? describe(d, n) + (canTouch ? ' Can be touched.' : '') : 'Face-down card');
      if (box.children[at] !== x.el) box.insertBefore(x.el, box.children[at] ?? null);
    };

    s.rooms.forEach((room, r) => {
      const b = bays[r], def = room.open ? ROOMS[room.def] ?? DARK_ROOM : DARK_ROOM;
      b.el.classList.toggle('dark', !room.open);
      b.name.textContent = room.open ? def.name : 'Dark room';
      b.text.textContent = room.open ? def.text.replaceAll('**', '') : `Opens in hour ${r + 1}`;
      b.scene.style.backgroundImage = room.open ? `url("${artUrl('room.' + def.id)}")` : '';
      for (const side of [0, 1] as Side[]) {
        room.cards[side].forEach((c, i) => place(c, b.rows[side], i));
        room.sketches[side].forEach((c, i) => place(c, b.pins[side], i));
        b.rows[side].style.setProperty('--spaces', String(g.spaces(r) ?? ROOM_SPACES));
      }
      b.el.classList.toggle('locked', room.lock[me] === s.hour);
    });
    tally(g);
    // Your hand is held in a shallow fan.
    const n = s.players[me].hand.length;
    handBox.style.setProperty('--n', String(n));
    s.players[me].hand.forEach((c, i) => {
      place(c, handBox, i);
      const off = i - (n - 1) / 2, el = held.get(c.uid)!.el;
      el.style.setProperty('--fan', `${(off * 1.7).toFixed(2)}deg`); el.style.setProperty('--dip', `${(off * off * 1.6).toFixed(1)}px`);
    });
    s.players[foe].hand.forEach((c, i) => place(c, foeHand, i));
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
      const used = `${side === me ? 'You’ve' : 'They’ve'} had ${gone} ${gone === 1 ? 'card' : 'cards'} banished`;
      piles[side].banished.el.title = used; piles[side].banished.el.setAttribute('aria-label', used);
      const [a, b] = [`${side === me ? 'Your' : 'Their'} deck: ${p.deck.length} cards left`, `${side === me ? 'You’ve' : 'They’ve'} had ${p.discard.length} cards discarded and ${p.destroyed.length} destroyed`];
      piles[side].deck.el.title = a; piles[side].deck.el.setAttribute('aria-label', a); piles[side].lost.el.title = b; piles[side].lost.el.setAttribute('aria-label', b);
    }

    for (const [uid, x] of held) if (!live.has(uid)) { x.el.remove(); held.delete(uid); }
    if (!calm.matches) {
      let dealt = 0;
      for (const uid of live) {
        const x = held.get(uid)!, from = before.get(uid), side = x.card.owner;
        if (x.el.classList.contains('dragging')) continue;
        if (from?.width) { travel(x.el, x.leaf, from, busy ? pace(560) : 300, 0, !turned.some(([t]) => t === x)); continue; }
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
    }
    for (const [x, was] of turned) turn(x.leaf, was, pace(busy ? 480 : 380));

    const p = s.players[me];
    root.dataset.hour = String(s.hour);
    if (!still) setClock(s.hour);
    foeName.classList.toggle('goes-first', s.first === foe); myName.classList.toggle('goes-first', s.first === me);

    // Candles: one drawn for each you had this hour. Spent ones go out.
    const c = selected === null ? undefined : g.find(selected);
    if (lamps.hour !== s.hour) lamps = { hour: s.hour, n: 0 };
    const all = lamps.n = Math.max(lamps.n, view.players[me].candles, p.candles), need = c && c.room < 0 ? g.costOf(c) : 0;
    while (candles.children.length > all) candles.lastChild!.remove();
    while (candles.children.length < all) candles.append(h('i.candle', null, h('i.flame'), h('i.smoke')));
    [...candles.children].forEach((x, i) => { x.classList.toggle('out', i >= p.candles); x.classList.toggle('need', i < p.candles && i >= p.candles - need); });
    candles.setAttribute('aria-label', `${p.candles} of ${all} candles left`);
    candles.title = `${p.candles} of ${all} candles left`;
    candles.classList.toggle('many', all > 7);
    candleCount.replaceChildren(h('b', null, String(p.candles)), `/${all}`);
    hourCount.replaceChildren('Hour ', h('b', null, String(s.hour)), `/${HOURS}`);

    // Stake
    if (coins.children.length !== s.stake) coins.replaceChildren(...Array.from({ length: Math.min(16, s.stake) }, (_, i) => { const x = icon('coin'); x.style.setProperty('--i', String(i)); x.style.left = `${(i % 2) * 22}px`; x.style.bottom = `${Math.floor(i / 2) * 7 - 10}px`; return x; }));
    stakeNow.textContent = String(s.stake);
    const next = s.stake * 2 ** s.pending * (s.hour >= HOURS ? 2 : 1);
    stakeNext.textContent = s.result || next === s.stake ? '' : `${next} ${s.hour >= HOURS ? 'at dawn' : 'next hour'}`;
    seals.forEach((x, side) => x.classList.toggle('on', s.players[side].raised));
    raiseBtn.disabled = busy || over || p.raised;
    raiseBtn.classList.toggle('raised', p.raised);
    const tell = p.raised ? `Stake: ${florins(s.stake)}. You’ve already raised.` : `Raise: double the stake of ${florins(s.stake)} from next hour`;
    raiseBtn.title = tell; raiseBtn.setAttribute('aria-label', tell);

    const idle = !busy && !over && !p.hand.some((x) => [0, 1, 2].some((r) => !g.whyNotPlay(me, x, r)));
    endBtn.disabled = busy || over;
    endBtn.classList.toggle('done', idle); endBtn.classList.toggle('running', busy && !over);
    endLabel.textContent = over ? 'Dawn' : busy ? 'Revealing' : s.hour === HOURS ? 'Finish' : 'End hour';
    undoBtn.disabled = still || !plan.length;
    leaveBtn.disabled = busy && !over;

    bays.forEach((b, r) => {
      const ok = !!c && !still && (c.room < 0 ? !g.whyNotPlay(me, c, r) : !g.whyNotMove(c, r));
      b.el.classList.toggle('target', ok);
      b.drop.hidden = !ok;
      b.drop.textContent = c && c.room >= 0 ? 'Move here' : c && g.isSketch(c) ? 'Use here' : 'Play here';
    });
    warn(g, still ? undefined : c);
    const t = c && !still && c.owner === me && !g.whyNotTouch(c) ? held.get(c.uid)!.el.getBoundingClientRect() : null;
    touchBtn.hidden = !t;
    if (t) { touchBtn.style.left = `${t.left + t.width / 2}px`; touchBtn.style.top = `${t.top - 20}px`; }
    return busy ? untold(g) : [];
  }
  const draw = () => paint(current());

  /**
   * While you hold a card, every room says what would go wrong with it there: which ability it would stop, and which
   * card or rule is behind that. A room that won't take the card at all says why. `at` is the room you're pointing at.
   */
  function warn(g: Game, c: Card | undefined, at: number | null = null): void {
    for (const el of root.querySelectorAll('.culprit')) el.classList.remove('culprit');
    const moving = !!c && c.room >= 0;
    const why = [0, 1, 2].map((r) => (!c || (moving && r === c.room) ? null : moving ? g.whyNotMove(c, r) : g.whyNotPlay(me, c, r)));
    // When every room says the same thing, like the card costing too much, it's only said where you point.
    const same = why.every((w) => w && w === why[0]);
    bays.forEach((b, r) => {
      const no = why[r], bad = !c || no || (moving && r === c.room) ? [] : g.clashes(c, r).filter((x) => !moving || ['display', 'hour', 'touch', 'pinned'].includes(x.what));
      for (const x of bad) if (x.by !== undefined) held.get(x.by)?.el.classList.add('culprit');
      b.el.classList.toggle('clash', bad.some((x) => x.by === undefined));
      const say = no ? (same && at !== r ? '' : no) : bad.map((x) => x.text).join();
      if (b.said === say) return;
      b.said = say; b.el.classList.remove('refused');
      b.notes.replaceChildren(...(!say ? [] : no ? [h('p.no', null, no.startsWith('Costs') ? null : icon('shut'), no)] : bad.map((x) => h('p', null, struck(x), x.text))));
    });
  }
  const struck = (x: Clash) => h('span.struck-icon', null, icon(CLASH_ICON[x.what]));

  /** A room turns your card away, and says why right there. */
  let refusing = 0;
  function refuse(r: number, why: string): void {
    const b = bays[r], dear = why.startsWith('Costs');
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
    if (plan.some((i) => i.uid === c.uid && i.type !== 'move')) {
      plan = plan.filter((i) => i.uid !== c.uid); selected = null; sound.back(); draw(); return;
    }
    const canAct = c.owner === me && (c.room < 0 || g.canMoveAtAll(c) || !g.whyNotTouch(c));
    if (!canAct || over) { showCard(defOf(c), x.n); return; }
    if (selected === c.uid) { selected = null; draw(); showCard(defOf(c), x.n); return; }
    selected = c.uid;
    sound.pick();
    draw();
  }

  function tryAct(room: number, uid = selected): void {
    if (uid === null || busy || over) return;
    const g = current(), c = g.find(uid);
    if (!c) return;
    const intent: Intent = { type: c.room < 0 ? 'play' : 'move', uid, room };
    const why = intent.type === 'play' ? g.whyNotPlay(me, c, room) : g.whyNotMove(c, room);
    selected = null;
    if (!why) { plan.push(intent); (intent.type === 'move' ? sound.move : g.isSketch(c) ? sound.back : sound.hang)(); }
    draw();
    if (why) refuse(room, why);
  }
  function tryTouch(): void {
    if (selected === null || busy || over) return;
    plan.push({ type: 'touch', uid: selected });
    selected = null;
    sound.touch();
    draw();
  }

  let dragging = false, justDragged = false, spring: ReturnType<typeof carry> | null = null;
  function startDrag(e: PointerEvent, x: Held): void {
    if (busy || over || e.button !== 0 || !x.shown || x.card.owner !== me) return;
    const isStaged = plan.some((i) => i.uid === x.card.uid && i.type === 'play');
    const g = isStaged ? without(x.card.uid) : current(), c = g.find(x.card.uid);
    if (!c) return;
    if (c.room >= 0 && !isStaged && !g.canMoveAtAll(c)) return;
    const { clientX: x0, clientY: y0 } = e;
    const roomAt = (ev: PointerEvent) => {
      const b = document.elementsFromPoint(ev.clientX, ev.clientY).find((n) => (n as HTMLElement).dataset?.room) as HTMLElement | undefined;
      return b ? Number(b.dataset.room) : null;
    };
    let at: number | null = null;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (!dragging) {
        if (Math.hypot(dx, dy) < 7) return;
        dragging = true; hideTip(); sound.pick();
        selected = c.uid;
        draw();
        touchBtn.hidden = true;
        x.el.classList.add('dragging');
        spring = carry(x.el, x.leaf);
        bays.forEach((b, r) => { b.drop.hidden = true; b.el.classList.toggle('target', !(c.room < 0 ? g.whyNotPlay(me, c, r) : g.whyNotMove(c, r))); });
        warn(g, c);
      }
      spring?.to(dx, dy);
      const r = roomAt(ev);
      bays.forEach((b, i) => b.el.classList.toggle('over', i === r));
      if (r !== at) { at = r; warn(g, c, r); }
    };
    const done = (ev: PointerEvent) => {
      removeEventListener('pointermove', onMove); removeEventListener('pointerup', done); removeEventListener('pointercancel', done);
      bays.forEach((b) => b.el.classList.remove('over'));
      if (!dragging) return;
      const r = ev.type === 'pointerup' ? roomAt(ev) : null;
      dragging = false; justDragged = true; setTimeout(() => { justDragged = false; }, 0);
      // Let go: the card is still where the spring had it, so it flies on from exactly there.
      const at = x.el.getBoundingClientRect();
      x.el.classList.remove('dragging'); spring?.drop(); spring = null;
      selected = null;
      if (isStaged) plan = plan.filter((i) => i.uid !== c.uid);
      if (r !== null) tryAct(r, c.uid); else draw();
      arrive(x.el);
      travel(x.el, x.leaf, at, 260);
    };
    addEventListener('pointermove', onMove); addEventListener('pointerup', done); addEventListener('pointercancel', done);
  }

  const onKey = (e: KeyboardEvent) => {
    if (!root.isConnected) { removeEventListener('keydown', onKey); return; }
    if (document.querySelector('dialog[open]')) return;
    if (busy && (e.key === ' ' || e.key === 'Enter')) { skip(); e.preventDefault(); }
    if (e.key === 'Escape' && selected !== null) { selected = null; draw(); }
    if (selected !== null && ['1', '2', '3'].includes(e.key)) tryAct(Number(e.key) - 1);
  };
  addEventListener('keydown', onKey);

  // ---- playback ---------------------------------------------------------------------------------
  const pace = (ms: number) => (hurry ? ms * 0.12 : ms * SPEED[store.pace]);
  let wake: (() => void) | null = null;
  /** Let time pass. The match holds still while a window is open, so you can read a card halfway through an hour. */
  const wait = (ms: number) => new Promise<void>((resolve) => {
    const done = () => { clearTimeout(t); wake = null; resolve(); };
    const t = setTimeout(done, pace(ms));
    wake = done;
  }).then(async () => { while (document.querySelector('dialog.sheet') && root.isConnected) await sleep(120); });
  /** Hurry through to the next beat. */
  const skip = () => { hurry = true; wake?.(); };
  root.addEventListener('click', (e) => { if (busy && !over && !(e.target as HTMLElement).closest('.lintel button')) skip(); });

  const say = (text: string) => { caption.replaceChildren(rules(text)); };
  /** Was this card anywhere in the match before now? Read it before drawing the next state. */
  const lastSeen = (uid: number) => (drawn ? new Game(drawn).find(uid) : undefined);
  const nameOf = (s: State, uid?: number) => {
    const c = uid === undefined ? undefined : new Game(s).find(uid);
    if (!c) return '';
    // A card going back to their hand is hidden from now on, but you saw which one it was.
    const def = c.def === 'hidden' ? lastSeen(c.uid)?.def ?? c.def : c.def;
    return `${c.owner === me ? 'Your' : 'Their'} ${def === 'hidden' ? 'card' : CARDS[def].name.replace(/^The /, '')}`;
  };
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
    if (!el?.isConnected) { const r = rectOf(uid); if (r && text) floatAt(r, cls, text); return; }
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
  function ribbon(uid: number, name: IconName, text: string, cls = ''): void {
    const r = rectOf(uid);
    if (!r) return;
    const el = h('span.ribbon', { style: `left:${r.left + r.width / 2}px;top:${r.top}px` }, cls === 'no' ? h('span.struck-icon', null, icon(name)) : icon(name), text);
    if (cls) el.classList.add(cls);
    root.append(el);
    setTimeout(() => el.remove(), pace(900));
  }

  /** A brush stroke from whatever caused an effect to whatever it hit. */
  function stroke(from: DOMRect | undefined, to: DOMRect | undefined, cls: string): void {
    if (!from || !to || calm.matches || hurry) return;
    const x0 = from.left + from.width / 2, y0 = from.top + from.height / 2, x1 = to.left + to.width / 2, y1 = to.top + to.height / 2;
    const far = Math.hypot(x1 - x0, y1 - y0);
    if (far < 30) return;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.setAttribute('class', `stroke ${cls}`);
    // Bow the stroke to one side, like a flick of the wrist.
    const bow = Math.min(90, far * 0.22) * (x1 >= x0 ? 1 : -1), mx = (x0 + x1) / 2 + ((y1 - y0) / far) * bow, my = (y0 + y1) / 2 - ((x1 - x0) / far) * bow;
    path.setAttribute('d', `M${x0} ${y0}Q${mx} ${my} ${x1} ${y1}`);
    svg.append(path);
    root.append(svg);
    const len = path.getTotalLength();
    path.style.strokeDasharray = String(len);
    path.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0, offset: 0.45 }, { strokeDashoffset: 0, opacity: 1, offset: 0.6 }, { strokeDashoffset: 0, opacity: 0 }], { duration: Math.max(320, pace(620)), easing: 'ease-out', fill: 'forwards' })
      .onfinish = () => svg.remove();
  }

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
    const head = flip ? (d.sketch ? h('p.spot-head', null, icon('sketch'), 'Sketch') : null) : h('p.spot-head', null, icon(kind), kind === 'touch' ? 'Touched' : 'Commission finished');
    const leaf = h('span.leaf', null, face(d, numbers(g, c), false, mine)), big = h('div.card.big', null, leaf);
    const box = h('div.spot', null, h('div.spot-pic', null, big), h('div.placard', null, head, h('h2', null, d.name), h('p.rules', null, textOf(d)), ...(flip && c.room >= 0 ? g.clashes(c, c.room) : []).map((x) => h('p.state.off', null, icon(CLASH_ICON[x.what]), `${x.text}.`))));
    box.classList.add(mine ? 'mine' : 'theirs');
    root.append(box);
    /** The transform that puts the big card exactly over its place on the wall. */
    const home = () => {
      const a = x.el.getBoundingClientRect(), b = { left: big.offsetLeft, top: big.offsetTop, w: big.offsetWidth, h: big.offsetHeight };
      return `translate(${a.left + a.width / 2 - b.left - b.w / 2}px,${a.top + a.height / 2 - b.top - b.h / 2}px) scale(${a.width / b.w})`;
    };
    const near = 'translate(0px,0px) scale(1)';
    x.el.style.visibility = 'hidden';
    if (!calm.matches) {
      big.animate([{ transform: home() }, { transform: near }], { duration: pace(560), easing: 'cubic-bezier(.3,.7,.2,1)' });
      if (flip) turn(leaf, back(mine), pace(560));
    }
    await wait(560 + Math.min(2700, 950 + d.text.length * 13));
    box.classList.add('leaving');
    if (!calm.matches) big.animate([{ transform: near }, { transform: home() }], { duration: pace(380), easing: 'cubic-bezier(.6,0,.7,.4)', fill: 'forwards' });
    await wait(380);
    landed();
    x.el.style.visibility = '';
    box.remove();
    land(x.leaf);
  }

  /** A tarot card leaves its reader, is held up to be read, then goes to the card it comes true for. */
  async function fortune(e: GameEvent): Promise<void> {
    const omen = ARCANA[e.def!], from = rectOf(e.src), to = rectOf(e.uid), mine = new Game(e.snap).find(e.src!)?.owner === me;
    const big = h('div.tarot', null, h('img', { src: artUrl('tarot.' + e.def), alt: '' }));
    const box = h('div.spot', null, h('div.spot-pic', null, big), h('div.placard', null, h('p.spot-head', null, icon('tarot'), 'The tarot comes true'), h('h2', null, omen.name), h('p.rules', null, rules(`After you play your next card, ${omen.text}`))));
    box.classList.add(mine ? 'mine' : 'theirs');
    root.append(box);
    const over = (a?: DOMRect) => (a ? `translate(${a.left + a.width / 2 - big.offsetLeft - big.offsetWidth / 2}px,${a.top + a.height / 2 - big.offsetTop - big.offsetHeight / 2}px) scale(${a.width / big.offsetWidth * 0.5})` : 'scale(.4)');
    const near = 'translate(0px,0px) scale(1)';
    sound.reveal();
    if (!calm.matches) big.animate([{ transform: `${over(from)} rotateY(180deg)` }, { transform: `${near} rotateY(0deg)` }], { duration: pace(620), easing: 'cubic-bezier(.3,.7,.2,1)' });
    await wait(620 + (store.zoom ? 950 + omen.text.length * 14 : 420));
    box.classList.add('leaving');
    if (!calm.matches) big.animate([{ transform: near, opacity: 1 }, { transform: over(to), opacity: 1, offset: 0.85 }, { transform: over(to), opacity: 0 }], { duration: pace(460), easing: 'cubic-bezier(.6,0,.7,.4)', fill: 'forwards' });
    await wait(460);
    sound.unveil();
    box.remove();
  }

  /** The curtain is drawn across a room, so it can be changed behind it. */
  async function curtainFalls(r: number): Promise<void> {
    if (calm.matches) return;
    const b = bays[r];
    sound.creak();
    b.el.classList.add('unveiling');
    [...b.scene.querySelector('.drapes')!.children].forEach((half, i) => half.animate([
      { transform: `translateX(${i ? 105 : -105}%) scaleX(.12) skewX(0deg)` }, { transform: `translateX(0%) scaleX(.5) skewX(${i ? -5 : 5}deg)`, offset: 0.5 }, { transform: 'translateX(0%) scaleX(1) skewX(0deg)' },
    ], { duration: pace(700), easing: 'ease-in-out', fill: 'forwards' }));
    await wait(760);
  }
  /** The curtain is drawn back from a room. */
  async function unveilRoom(r: number): Promise<void> {
    const b = bays[r], drapes = b.scene.querySelector<HTMLElement>('.drapes')!;
    sound.room();
    if (!calm.matches) {
      b.el.classList.add('unveiling');
      const ms = pace(1300);
      [...drapes.children].forEach((half, i) => half.animate([
        { transform: 'translateX(0%) scaleX(1) skewX(0deg)' },
        { transform: `translateX(0%) scaleX(1.03) skewX(${i ? 2 : -2}deg)`, offset: 0.12 },
        { transform: `translateX(0%) scaleX(.45) skewX(${i ? -7 : 7}deg)`, offset: 0.55 },
        { transform: `translateX(0%) scaleX(.16) skewX(${i ? 2 : -2}deg)`, offset: 0.85 },
        { transform: `translateX(${i ? 105 : -105}%) scaleX(.12) skewX(0deg)` },
      ], { duration: ms, easing: 'ease-in-out', fill: 'forwards' }));
      await wait(1300);
      b.el.classList.remove('unveiling');
      for (const half of drapes.children) half.getAnimations().forEach((a) => a.cancel());
    }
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

  function roomActs(r: number, s: State): void {
    const b = bays[r], box = b.scene.getBoundingClientRect(), tag = h('span.ribbon', { style: `left:${box.left + box.width / 2}px;top:${box.top}px` }, icon('display'), ROOMS[s.rooms[r].def]?.name ?? '');
    b.el.classList.add('acting'); root.append(tag);
    setTimeout(() => { b.el.classList.remove('acting'); tag.remove(); }, pace(1000));
  }

  async function play(events: GameEvent[]): Promise<void> {
    root.style.setProperty('--pace', String(SPEED[store.pace]));
    let part = 0, acting: number | undefined;
    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      if (!root.isConnected) return;
      if (BEATS.has(e.t)) hurry = false;
      if (e.t === 'hour' || e.t === 'end') part = 0;
      const ahead = events.findIndex((x, k) => k > i && (x.t === 'hour' || x.t === 'end'));
      if (ahead > 0) { part = Math.max(part, Math.min(0.92, i / ahead)); setClock(e.snap.hour, part); } else if (e.t === 'end') setClock(e.snap.hour, 1);
      // Whenever a room does something, light the room up first, so it's clear who's responsible.
      if (e.srcRoom !== undefined && e.srcRoom !== acting && e.t !== 'open') { roomActs(e.srcRoom, e.snap); await wait(420); }
      acting = e.srcRoom;
      /** Draw the new state, then point out every ongoing effect that changed, one at a time and from its source. */
      const before = view as State | undefined, redraw = () => { view = e.snap; return paint(new Game(cloneState(e.snap))); };
      if (e.t !== 'buff') chron.event(e, before);
      /** Then what a side gains in a room, and what your cards take off each other's Cost. */
      const showRest = async () => {
        const g = new Game(e.snap);
        for (const side of [0, 1] as Side[]) for (let r = 0; r < 3; r++) {
          const now = bonusOf(g, r, side), seen = toldRooms[r][side];
          for (const key of new Set([...seen.keys(), ...now.keys()])) {
            const n = now.get(key), was = seen.get(key), id = key.replace('x', ''), times = key !== id;
            if (n === was) continue;
            const src = id === 'room' ? undefined : rectOf(Number(id)), to = bays[r].scores[side].getBoundingClientRect(), good = times ? !!n : (n ?? 0) > (was ?? 0);
            if (src && held.get(Number(id))?.el.getAnimations().length) await wait(420);
            if (src && n && was === undefined) { ribbon(Number(id), 'display', 'On Display'); flash(Number(id), 'glow'); await wait(300); stroke(src, to, good ? 'gain' : 'loss'); await wait(220); }
            if (n) seen.set(key, n); else seen.delete(key);
            tally(new Game(view));
            floatAt(to, good ? 'gain' : 'loss', times ? (n ? `×${n}` : 'No longer doubled') : signed((n ?? 0) - (was ?? 0)));
            (good ? sound.gain : sound.loss)();
            await wait(460);
          }
        }
        const mine = g.player(me).hand, late = mine.filter((c) => !same(cutOf(g, c), toldCuts.get(c.uid)));
        for (const uid of toldCuts.keys()) if (!mine.some((c) => c.uid === uid)) toldCuts.delete(uid);
        const from = new Set(late.flatMap((c) => [...cutOf(g, c).keys()].filter((k) => !toldCuts.get(c.uid)?.has(k))));
        for (const id of from) { ribbon(Number(id), 'display', 'On Display'); flash(Number(id), 'glow'); await wait(300); for (const c of late) if (cutOf(g, c).has(id)) stroke(rectOf(Number(id)), rectOf(c.uid), 'gain'); await wait(260); }
        if (late.length) {
          for (const c of late) {
            const was = [...toldCuts.get(c.uid)?.values() ?? []].reduce((a, n) => a + n, 0), now = [...cutOf(g, c).values()].reduce((a, n) => a + n, 0), x = held.get(c.uid);
            toldCuts.set(c.uid, cutOf(g, c));
            const n = numbers(g, c), change = n.cost - (x?.n?.cost ?? n.cost);
            if (x) { dress(x, c, n, true); x.el.setAttribute('aria-label', describe(defOf(c), n)); }
            if (now !== was && (change || from.size)) flash(c.uid, now < was ? 'gain' : 'loss', change ? `Cost ${signed(change)}` : undefined);
          }
          sound.tick(); await wait(620);
        }
      };
      const show = async (drawnAlready?: Shift[]) => {
        const due = drawnAlready ?? redraw(), g = new Game(e.snap);
        // Cards on the move get there before anything points at them.
        if (due.some((x) => held.get(x.uid)?.el.getAnimations().length)) await wait(480);
        let giver = '';
        for (const x of due) {
          const c = g.find(x.uid)!, good = x.n > 0, own = x.from === String(x.uid), seen = told.get(x.uid) ?? new Map<string, number>();
          const src = x.from === 'room' ? bays[c.room].scene.getBoundingClientRect() : rectOf(Number(x.from));
          // An effect that has just reached this card is named at its source. One that ended isn't a hit, so it gets no stroke.
          const key = x.from === 'room' ? `room${c.room}` : x.from, gives = x.n * x.now > 0;
          if (gives && !seen.has(x.from) && key !== giver) {
            giver = key;
            if (x.from === 'room') roomActs(c.room, e.snap); else { ribbon(Number(x.from), 'display', 'On Display'); if (!own) flash(Number(x.from), 'glow'); }
            await wait(300);
          }
          if (gives && !own) { stroke(src, rectOf(x.uid), good ? 'gain' : 'loss'); await wait(due.length > 4 ? 90 : 190); }
          if (x.now) seen.set(x.from, x.now); else seen.delete(x.from);
          told.set(x.uid, seen);
          const card = held.get(x.uid), now = new Game(view), n = numbers(now, now.find(x.uid)!);
          if (card) { dress(card, now.find(x.uid)!, n, true); card.el.setAttribute('aria-label', describe(defOf(now.find(x.uid)!), n)); }
          tally(now);
          flash(x.uid, good ? 'gain' : 'loss', signed(x.n));
          (good ? sound.gain : sound.loss)();
          chron.shift(e.snap, x.uid, x.n, n.power, x.from);
          await wait(due.length > 4 ? 200 : 380);
        }
        if (due.length) await wait(260);
        await showRest();
      };
      const card = e.uid === undefined ? undefined : new Game(e.snap).find(e.uid);
      const visible = !card || card.def !== 'hidden';
      const who = nameOf(e.snap, e.uid), from = sourceOf(e);
      switch (e.t) {
        case 'hour':
          await show();
          if (e.n === HOURS) music.scene('last');
          setClock(e.n!);
          sound.clock();
          banner(null, e.n === HOURS ? 'Last hour' : `Hour ${e.n}`);
          say(`${e.n === HOURS ? 'The last hour before dawn.' : `Hour ${e.n} of ${HOURS}.`}${e.snap.players[me].flatHour === e.n ? ' Every card costs 4.' : e.snap.players[me].taxHour === e.n ? ' Your cards cost 1 more.' : ''}`);
          await wait(950); break;
        case 'open': {
          const d = ROOMS[e.snap.rooms[e.room!].def], old = before?.rooms[e.room!];
          if (e.src !== undefined) { stroke(from, bays[e.room!].scene.getBoundingClientRect(), 'plain'); await wait(240); if (old?.open) await curtainFalls(e.room!); }
          say(e.src !== undefined && old?.open ? `**${ROOMS[old.def].name}** turns into **${d.name}**. ${d.text}` : `**${d.name}** opens. ${d.text}`);
          const unveiled = unveilRoom(e.room!);
          await show();
          await unveiled;
          await wait(Math.min(2000, 500 + d.text.length * 12)); break;
        }
        case 'draw': sound.draw(); await show(); await wait(e.side === me ? 420 : 200); break;
        case 'give':
          maker = from; if (from) sound.create(); else sound.draw();
          await show(); maker = undefined;
          await wait(760); break;
        case 'lock': {
          await show();
          const mine = e.snap.first === me;
          banner('lantern', mine ? 'You reveal first' : 'They reveal first', mine ? 'mine' : 'theirs');
          say(mine ? 'You reveal first.' : 'They reveal first.');
          await wait(900); break;
        }
        case 'reveal': {
          say(`${who} is revealed.`);
          let due: Shift[] = [];
          await closeUp(e, 'reveal', () => { flippedBy = store.zoom ? e.uid : undefined; due = redraw(); flippedBy = undefined; });
          if (!card || !CARDS[card.def].sketch) sound.hang();
          await wait(240);
          await show(due); await wait(140); break;
        }
        case 'touch': case 'commission': {
          say(e.t === 'touch' ? `${who} is touched. ${card ? defOf(card).text : ''}` : `${who} finished its Commission.`);
          let due: Shift[] = [];
          await closeUp(e, e.t, () => { due = redraw(); });
          await show(due); await wait(200); break;
        }
        case 'progress':
          await show(); sound.tick(); flash(e.uid, 'note', `${e.n}/${card ? defOf(card).commission?.goal : ''}`); await wait(480); break;
        case 'assist': await show(); ribbon(e.src!, 'display', 'On Display'); flash(e.src, 'glow'); stroke(from, rectOf(e.uid), 'gain'); sound.unveil(); await wait(560); break;
        case 'omen': {
          await show();
          if (!visible || !card) break;
          const pic = held.get(e.uid!)?.el.querySelector<HTMLElement>('.omen');
          if (!calm.matches) pic?.animate([{ transform: 'rotateY(90deg) scale(1.25)', filter: 'brightness(2)' }, { transform: 'none', filter: 'none' }], { duration: pace(520), easing: 'cubic-bezier(.2,.8,.3,1)' });
          sound.draw(); say(`${who} turns up ${ARCANA[card.omens.split(' ')[0]].name}.`);
          await wait(520); break;
        }
        case 'dream': {
          stroke(from, rectOf(e.uid), 'plain'); await show();
          if (visible && card) { sound.dream(); flash(e.uid, 'glow'); ribbon(e.uid!, 'dream', CARDS[card.dream].name); say(`${who} ${e.src === e.uid ? 'learns from' : 'dreams it’s'} ${CARDS[card.dream].name}: ${defOf(card).text}`); }
          await wait(visible ? 760 : 160); break;
        }
        case 'fate': await fortune(e); await show(); flash(e.uid, 'glow'); say(`${ARCANA[e.def!].name} comes true for ${who.replace(/^Y/, 'y').replace(/^T/, 't')}.`); await wait(320); break;
        case 'promise': await show(); flash(e.uid, 'glow'); flash(e.uid, e.what || e.def ? 'note' : 'gain', e.def ? `Next card: ${ARCANA[e.def].name}` : e.what ? 'Next card is silenced' : `Next card ${signed(e.n!)}`); sound.unveil(); await wait(760); break;
        case 'ready': await show(); stroke(from, rectOf(e.uid), 'plain'); sound.unveil(); flash(e.uid, 'note', 'Ready again'); await wait(420); break;
        case 'sketch': {
          await show();
          if (e.def) {
            flash(e.uid, 'glow'); ribbon(e.uid!, 'sketch', CARDS[e.def].name); sound.sketch();
            say(`${who} repeats ${CARDS[e.def].name}: ${CARDS[e.def].text}`);
            await wait(1000); break;
          }
          const again = e.src !== undefined && e.src !== e.uid;
          if (again) { ribbon(e.src!, 'display', 'On Display'); flash(e.src, 'glow'); stroke(from, rectOf(e.uid), 'gain'); await wait(420); }
          flash(e.uid, 'glow'); ribbon(e.uid!, 'sketch', again ? 'Once more' : 'Sketch'); sound.sketch();
          if (card) say(`${who}: ${CARDS[card.def].text}`);
          await wait(700); break;
        }
        case 'banish': {
          const side = card!.owner, at = rectOf(e.uid);
          say(`${who} is used up and banished.`);
          piles[side].banished.el.hidden = false;
          sound.banish();
          if (at && !hurry) void roll(ghost(root, at, Math.max(at.width, cardSize() * 0.8), face(CARDS[card!.def], undefined, false, side === me)), lostRect(side, 'banished'), pace(1100));
          await show(); await wait(at ? 950 : 150); break;
        }
        case 'stone': stroke(from, rectOf(e.uid), 'plain'); await wait(180); sound.stone(); await show(); flash(e.uid, 'shake'); ribbon(e.uid!, 'stone', 'Abilities lost', 'grey'); say(`${who} loses its abilities.`); await wait(900); break;
        case 'cost': {
          await show(); sound.tick();
          const less = e.n! < 0;
          // Cards that are still in the deck: the deck itself says so.
          if (!card) {
            const deck = deckRect(e.side!);
            stroke(from, deck, less ? 'gain' : 'loss'); await wait(160); floatAt(deck, less ? 'gain' : 'loss', `Cost ${signed(e.n!)}`);
            say(`The 4-Cost cards in ${e.side === me ? 'your' : 'their'} deck cost ${Math.abs(e.n!)} ${less ? 'less' : 'more'}.`);
            await wait(760); break;
          }
          if (visible) { stroke(from, rectOf(e.uid), less ? 'gain' : 'loss'); flash(e.uid, less ? 'gain' : 'loss', `Cost ${signed(e.n!)}`); }
          say(`${who} costs ${Math.abs(e.n!)} ${less ? 'less' : 'more'}.`);
          await wait(visible ? 620 : 260); break;
        }
        case 'unveil': case 'tick': case 'start': {
          await show();
          // Another card set this off, so show which one.
          if (from && e.src !== e.uid) { stroke(from, rectOf(e.uid), 'gain'); await wait(260); }
          flash(e.uid, 'glow');
          const tick = e.t !== 'unveil';
          if (visible) ribbon(e.uid!, e.t === 'tick' ? 'hour' : e.t, { unveil: 'Unveil', tick: 'Hour’s end', start: 'Hour’s start' }[e.t]);
          (tick ? sound.tickTock : sound.unveil)();
          if (card && visible) say(`${who}: ${defOf(card).text}`);
          await wait(tick ? 620 : 520); break;
        }
        case 'blocked': {
          await show();
          const what = e.what ?? 'unveil', name = { unveil: 'Unveil', display: 'On Display', hour: 'Hour’s end' }[what as string];
          // The room has already lit up if it's the room's doing. A card gets the same treatment.
          if (e.src !== undefined) { ribbon(e.src, 'display', 'On Display'); flash(e.src, 'glow'); stroke(from, rectOf(e.uid), 'loss'); await wait(380); }
          flash(e.uid, 'shake'); ribbon(e.uid!, CLASH_ICON[what], name ? `No ${name}` : 'Stopped', 'no');
          say(name ? `${who}: its ${name} doesn’t work here.` : `${who} is stopped.`);
          sound.blocked(); await wait(1000); break;
        }
        case 'resist': await show(); stroke(from, rectOf(e.uid), 'loss'); flash(e.uid, 'shake', 'No effect'); sound.blocked(); await wait(650); break;
        case 'buff': {
          if (!visible || !e.n) { const due = redraw(); chron.event(e, before); await show(due); await wait(90); break; }
          const good = e.n > 0, after = events[i + 1];
          stroke(from, rectOf(e.uid), good ? 'gain' : 'loss');
          if (from && e.src !== e.uid) await wait(200);
          const due = redraw();
          chron.event(e, before, held.get(e.uid!)?.n?.power);
          flash(e.uid, good ? 'gain' : 'loss', signed(e.n)); (good ? sound.gain : sound.loss)();
          // One ability hitting many cards reads as a quick run. Anything else gets its own moment.
          await wait(after?.t === 'buff' && after.src === e.src && after.srcRoom === e.srcRoom && !due.length ? 250 : 640);
          await show(due); break;
        }
        case 'destroy': {
          say(`${who} is destroyed.`);
          stroke(from, rectOf(e.uid), 'loss'); if (from && e.src !== e.uid) await wait(220);
          const x = held.get(e.uid!), at = rectOf(e.uid);
          sound.destroy();
          // The next card may go at the same moment, when one ability destroys several.
          const together = events[i + 1]?.t === 'destroy' && events[i + 1].src === e.src && events[i + 1].srcRoom === e.srcRoom;
          const gone = at && !hurry ? flake(root, at, x?.leaf.querySelector('.face img') ?? null, lostRect(card!.owner), pace(1150)) : null;
          await show();
          await wait(together ? 260 : gone ? 1000 : 200); break;
        }
        case 'discard': {
          const name = CARDS[card?.def ?? 'hidden']?.name ?? 'a card', at = rectOf(e.uid), side = e.side!;
          say(side === me ? `You discard ${name}.` : `They discard ${name}.`);
          sound.discard();
          if (at && card && !hurry) {
            const size = cardSize(), g = ghost(root, at, size, face(defOf(card), undefined, false, side === me));
            if (side !== me) turn(g.leaf, back(false), pace(420));
            void toss(g, [innerWidth / 2, side === me ? at.top - size * 1.15 : at.bottom + size], lostRect(side), pace(1300));
          }
          await show(); await wait(at ? 1150 : 200); break;
        }
        case 'move': stroke(from, rectOf(e.uid), 'plain'); say(`${who} moves.`); sound.move(); await show(); await wait(700); break;
        case 'return': stroke(from, rectOf(e.uid), 'plain'); say(`${who} returns to hand.`); sound.back(); await show(); await wait(620); break;
        case 'stow': {
          const side = e.side!, at = rectOf(e.uid) ?? (from && new DOMRect(from.left + from.width / 2 - 20, from.top + from.height / 2 - 27, 40, 54));
          (lastSeen(e.uid!) ? sound.back : sound.create)();
          say(`${CARDS[e.def!].name} is shuffled into ${side === me ? 'your' : 'their'} deck.`);
          if (at && !hurry) void stow(ghost(root, at, cardSize(), face(CARDS[e.def!], undefined, false, side === me)), deckRect(side), pace(1050));
          await wait(at ? 640 : 60); await show(); sound.shuffle(); await wait(480); break;
        }
        case 'summon': {
          const old = lastSeen(e.uid!);
          // Called out of a deck or a hand: point at where it's coming from.
          if (old && old.room < 0 && from && e.src !== e.uid && prior(e.uid!)) { stroke(from, prior(e.uid!), 'plain'); await wait(300); }
          maker = from; if (old) sound.arrive(); else sound.create();
          say(`${who} arrives.`); const due = redraw(); maker = undefined;
          await wait(520); await show(due); await wait(420); break;
        }
        case 'transform': sound.transform(); stroke(from, rectOf(e.uid), 'plain'); say(`Now it’s ${who.replace(/^Your|^Their/, 'a')}.`); { const due = redraw(); await wait(760); await show(due); } await wait(240); break;
        case 'repaint': {
          stroke(from, rectOf(e.uid), 'gain'); if (from && e.src !== e.uid) await wait(180);
          sound.transform(); say(`${who.replace(/^Your|^Their/, 'A')} looks out from under the paint.`);
          // The paint is dry before the new card does anything.
          const due = redraw();
          if (visible) { flash(e.uid, 'glow'); ribbon(e.uid!, 'repaint', 'Repainted'); }
          await wait(860); await show(due); await wait(160); break;
        }
        case 'distort': {
          stroke(from, rectOf(e.uid), 'plain'); if (from && e.src !== e.uid) await wait(180);
          sound.distort();
          const due = redraw(), x = held.get(e.uid!);
          if (visible && card) {
            if (x) bend(x.leaf, pace(900));
            ribbon(e.uid!, 'distort', 'Distorted');
            say(`${who} is Distorted. Its Cost is now ${new Game(e.snap).costOf(card)} and its Power ${minus(card.base + card.mod)}.`);
          } else flash(e.uid, 'glow');
          // One ability bending a whole hand goes a little faster.
          const after = events[i + 1];
          await wait(!visible ? 200 : after?.t === 'distort' && after.src === e.src ? 620 : 980); await show(due); break;
        }
        case 'steal': stroke(from, rectOf(e.uid), 'plain'); await wait(200); sound.steal(); say(`${who} changed sides.`); await show(); await wait(900); break;
        case 'snuff': stroke(from, rectOf(e.uid), 'loss'); sound.snuff(); await show(); flash(e.uid, 'loss', 'Put out'); await wait(700); break;
        case 'stake': await show(); raised(e.side!); await wait(1000); break;
        case 'candles': {
          await show(); sound.unveil();
          const n = e.n ?? 0, to = (e.side === me ? candles : foeName).getBoundingClientRect(), good = n > 0, when = { now: 'now', next: 'next hour', always: 'every hour', last: 'in the last hour' }[e.when ?? 'next'];
          stroke(from, to, good ? 'gain' : 'loss');
          say(`${candleNote(e, e.side === me ? 'You' : 'They')}.`);
          await wait(160); floatAt(to, 'note', `${signed(n)} ${when}`);
          await wait(760); break;
        }
        case 'room': await show(); if (e.room !== undefined) { bays[e.room].el.classList.add('opening'); setTimeout(() => bays[e.room!].el.classList.remove('opening'), 900); } sound.creak(); await wait(700); break;
        case 'end':
          await show();
          if (e.snap.result?.reason !== 'retreat') for (const b of bays) {
            const [a, z] = [b.was[me], b.was[foe]];
            b.el.classList.add(a > z ? 'won' : a < z ? 'lost' : 'level');
            sound.verdict(a > z); await wait(560);

          }
          await wait(400); break;
      }
    }
  }

  function raised(side: Side): void {
    sound.stake();
    banner('coin', side === me ? 'You raise the stakes' : `${table.opponent} raises the stakes`, side === me ? 'mine' : 'theirs');
    say(side === me ? 'You raise the stakes.' : `${table.opponent} raises the stakes.`);
    raiseBtn.classList.remove('bump'); void raiseBtn.offsetWidth; raiseBtn.classList.add('bump');
  }

  // ---- turns ------------------------------------------------------------------------------------
  async function run(events: Promise<GameEvent[]>): Promise<void> {
    const staged = view && current();
    busy = true; hurry = false; selected = null; hideTip();
    if (staged) paint(staged);
    const list = await events;
    plan = [];
    await play(list);
    if (!root.isConnected) return;
    checkScreen();
    if (view.result) { finish(); return; }
    busy = false; hurry = false;
    say(view.hour === HOURS ? 'Last hour. Win two of the three rooms.' : 'Play cards, then end the hour.');
    draw();
  }
  /** The numbers on screen have to match the match itself. If they ever don't, the technical log says so. */
  function checkScreen(): void {
    const g = new Game(view), on = g.table();
    for (const c of on) {
      const says = held.get(c.uid)?.front?.querySelector('.power')?.textContent, is = minus(g.power(c));
      if (says !== is) log(`  WARN the screen shows ${says ?? 'nothing'} on ${c.def}#${c.uid}, which has ${is}`);
      told.set(c.uid, partsOf(g, c));
    }
    for (let r = 0; r < 3; r++) for (const side of [0, 1] as Side[]) toldRooms[r][side] = bonusOf(g, r, side);
    toldCuts.clear(); for (const c of g.player(me).hand) toldCuts.set(c.uid, cutOf(g, c));
    g.totals().forEach((t, r) => { if (t.join() !== bays[r].was.join()) log(`  WARN the screen shows ${bays[r].was.join(' to ')} in room ${r + 1}, which is ${t.join(' to ')}`); });
    log(`the screen shows ${on.length} cards on the table`);
  }
  const submit = () => { if (!busy && !over) { sound.wind(); void run(table.submit({ intents: plan })); } };
  async function raise(): Promise<void> {
    if (busy || over) return;
    const keep = plan;
    aside(await table.raise());
    plan = keep; draw();
  }
  /** Something that happens while the plan is still being made, without losing the plan. */
  function aside(events: GameEvent[]): void {
    if (!events.length) return;
    view = events.at(-1)!.snap;
    if (!busy) draw();
    for (const e of events) if (e.t === 'stake') { raised(e.side!); chron.event(e, undefined); }
  }
  table.onAside = aside;

  function askRetreat(): void {
    const d = modal(h('div.placard.ask', null, h('h2', null, 'Retreat now?'),
      h('p', null, `You lose the stake of ${florins(view.stake)} and the match ends.`),
      h('div.row', null, h('button.primary', { onclick: () => { d.close(); sound.retreat(); void run(table.retreat()); } }, 'Retreat'),
        h('button.quiet', { onclick: () => d.close() }, 'Keep playing'))));
  }

  function finish(): void {
    // The hour is over, so the board can be looked at again, but not played on.
    over = true; busy = false; hurry = false;
    const r = view.result!, won = r.winner === me, level = r.winner === null, rec = store.record;
    if (level) rec.drawn++; else if (won) rec.won++; else rec.lost++;
    const had = rec.florins, more = finished?.(level ? null : won), extra = rec.florins - had;
    const pay = settle(store.museum, rec.florins, view, r, me, deck, new Game(view).totals());
    rec.florins = pay.after;
    save();
    music.scene('menu');
    (won ? sound.win : sound.lose)();
    const why = r.reason === 'retreat' ? (won ? `${table.opponent} retreated.` : 'You retreated.')
      : r.reason === 'power' ? 'Rooms were level, so total Power decided it.' : level ? 'Rooms and Power were level.' : won ? 'You won more rooms.' : 'They won more rooms.';
    draw();
    const purse = h('b', null, String(pay.before - extra));
    const d = modal(h('div.placard.ask.result', null,
      h('h2', null, level ? 'A draw' : won ? 'The salon is yours' : 'They take the salon'),
      h('p', null, why),
      r.reason === 'retreat' ? null : h('div.verdict', null, ...bays.map((b, i) => {
        const x = h('div', null, h('img', { src: artUrl('room.' + view.rooms[i].def), alt: ROOMS[view.rooms[i].def]?.name ?? '' }), h('b', null, minus(b.was[me])), h('span', null, minus(b.was[foe])));
        x.classList.add(b.was[me] > b.was[foe] ? 'won' : b.was[me] < b.was[foe] ? 'lost' : 'level');
        return x;
      })),
      h('ul.earned', null, ...[...pay.lines, ...(extra ? [['Draft winnings', extra] as const] : [])].map(([what, n]) => h('li', null, h('span', null, what), h('b', null, n ? signed(n) : '0'))),
        h('li.total', null, h('span', null, 'Your purse'), h('span', null, icon('coin'), purse))),
      more?.note,
      h('div.requests', null, ...pay.requests.map((q) => requestRow(q.text, q.to, q.goal, q.pay))),
      h('div.row', null, h('button.primary', { onclick: () => { d.close(); again(); } }, more?.next ?? 'Play again'),
        h('button.quiet', { onclick: () => { d.close(); location.hash = '#museum'; } }, 'Visit the auction'),
        more?.last ? null : h('button.quiet', { onclick: () => { d.close(); leave(); } }, home),
        h('button.quiet', { onclick: () => d.close() }, 'Look at the rooms'))));
    // Count the coins into the purse.
    const step = Math.sign(pay.after - pay.before + extra);
    let n = pay.before - extra;
    if (step) { const t = setInterval(() => { n += step; purse.textContent = String(n); sound.coin(); if (n === pay.after || !d.isConnected) clearInterval(t); }, 140); }
    leaveBtn.title = home; leaveBtn.setAttribute('aria-label', home); leaveBtn.disabled = false; leaveBtn.onclick = leave;
    say(level ? 'A draw.' : won ? 'You won.' : 'You lost.');
  }

  music.scene('match');
  sound.shuffle();
  setTimeout(() => { void run(table.begin()); }, 0);
  return root;
}

export function requestRow(text: string, have: number, goal: number, pay: number): HTMLElement {
  const row = h('div.request', null, h('span', null, text), h('b', null, icon('coin'), String(pay)), h('i.bar', { style: `--at:${Math.round((100 * have) / goal)}%` }), h('small', null, have >= goal ? 'Paid' : `${have} of ${goal}`));
  if (have >= goal) row.classList.add('paid');
  return row;
}
