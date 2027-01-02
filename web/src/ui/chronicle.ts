import { tr, trn } from '../lang';
import { AUGMENTS } from '../engine/augments';
import { ARCANA, CARDS, WISHES } from '../engine/cards';
import { Game } from '../engine/game';
import { HOUSE } from '../engine/house';
import { ROOMS } from '../engine/rooms';
import type { Card, GameEvent, Side, State } from '../engine/types';
import { defOf, infoFor } from './card';
import { h, iconButton, listed, minus, signed, woven } from './dom';
import { icon, type IconName } from './icons';
import { sound } from './sound';
import { save, store } from './store';

type Bit = Node | string | null;

/** Why something didn't happen. */
const stopped = (what = 'unveil') => (what === 'unveil' ? tr('its Unveil doesn’t happen') : what === 'display' ? tr('its On Display doesn’t work here') : tr('it’s stopped'));
/** "You get 2 more candles next hour." */
export function candleNote(e: GameEvent, mine: boolean): string {
  const by = e.n ?? 1, n = Math.abs(by);
  if (e.when === 'stolen') return tr(mine ? 'You steal {what}' : 'They steal {what}', { what: trn(n || 1, '{n} candle', '{n} candles') });
  if (e.when === 'now') {
    const what = trn(n, '{n} candle', '{n} candles');
    return by < 0 ? tr(mine ? 'You use up {what}' : 'They use up {what}', { what }) : tr(mine ? 'You get {what} now' : 'They get {what} now', { what });
  }
  const what = by < 0 ? trn(n, '{n} fewer candle', '{n} fewer candles') : trn(n, '{n} more candle', '{n} more candles');
  const when = { next: tr('next hour'), always: tr('every hour'), last: tr('in the last hour') }[(e.when ?? 'next') as 'next'];
  return tr(mine ? 'You get {what} {when}' : 'They get {what} {when}', { what, when });
}

/** The match log: a panel beside the rooms that lists what happened, hour by hour. */
export function chronicle(me: Side, opponent: string) {
  const list = h('div.chron-list', { tabindex: '0', role: 'region', 'aria-label': tr('Match log') });
  const el = h('aside.chronicle', null, h('header', null, h('h2', null, tr('Match log')), iconButton('arrow', tr('Hide match log'), () => toggle())), list);
  const button = iconButton('log', tr('Match log'), () => toggle());
  // On a phone the log covers your hand, so it starts closed there and only a wide window remembers it.
  const wide = matchMedia('(min-width: 821px)');
  let open = store.log && wide.matches;
  const set = () => { el.hidden = !open; button.setAttribute('aria-expanded', String(open)); };
  function toggle(): void { open = !open; sound.leaf(); if (wide.matches) { store.log = open; save(); } set(); list.scrollTop = list.scrollHeight; }
  set();

  let hour = h('ol');
  const chapter = (title: string) => { hour = h('ol'); list.append(h('details', { open: true }, h('summary', null, title), hour)); };
  const add = (sub: boolean, mark: IconName | null, ...bits: Bit[]) => {
    const near = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
    const li = h('li', null, mark && icon(mark), h('span', null, ...bits));
    if (sub) li.classList.add('sub');
    hour.append(li);
    if (near) list.scrollTop = list.scrollHeight;
  };

  /** A whole sentence, with cards and rooms you can point at in it. */
  const say = (sub: boolean, mark: IconName | null, text: string, bits: Record<string, Node | string | number> = {}) => add(sub, mark, ...woven(text, bits));
  const strong = (text: string) => h('b', null, text);
  const card = (c: Card | undefined, none = tr('a card')): Node => {
    if (!c || c.def === 'hidden') return document.createTextNode(none);
    const b = strong(CARDS[c.def].name);
    b.classList.add(c.owner === me ? 'mine' : 'theirs');
    infoFor(b, () => ({ def: defOf(c) }));
    return b;
  };
  const place = (s: State, r: number) => (s.rooms[r].open ? ROOMS[s.rooms[r].def]?.name : undefined) ?? tr('room {n}', { n: r + 1 });
  const tone = (n: number) => { const b = h('em', null, signed(n)); b.classList.add(n > 0 ? 'up' : 'down'); return b; };

  return {
    el, button, toggle,
    /** Remember where the log is now. What you get takes out everything that's written after this. */
    mark(): () => void {
      const at = hour, lines = hour.childElementCount, chapters = list.childElementCount;
      return () => { while (list.childElementCount > chapters) list.lastElementChild!.remove(); while (at.childElementCount > lines) at.lastElementChild!.remove(); hour = at; };
    },
    /** Power given or taken by something ongoing, all of it together. */
    shift(s: State, uid: number, n: number, now: number, from: string[]): void {
      const g = new Game(s), c = g.find(uid);
      if (!c || c.room < 0) return;
      const givers = from.filter((id) => id !== String(uid)).map((id) => (id === 'room' ? document.createTextNode(place(s, c.room)) : id === 'house' ? document.createTextNode(tr('the house rule')) : id === 'extra' ? strong(AUGMENTS[c.extra ?? '']?.name ?? '') : card(g.find(Number(id)))));
      if (givers.length) say(true, 'display', '{card} {change} from {givers}, now {now}', { card: card(c), change: tone(n), givers: listed(givers), now: minus(now) });
      else say(true, 'display', '{card} {change}, now {now}', { card: card(c), change: tone(n), now: minus(now) });
    },
    /** A card wins a room whatever the Power there, or none does any more. */
    claim(s: State, r: number, by?: Card): void {
      if (by) say(true, 'display', by.owner === me ? '{card} wins you {room}, whatever the Power' : '{card} wins them {room}, whatever the Power', { card: card(by), room: strong(place(s, r)) });
      else say(true, 'display', '{room} goes by Power again', { room: strong(place(s, r)) });
    },
    /** `before` is the match just before this happened, and `now` the Power on screen just after. */
    event(e: GameEvent, before: State | undefined, now?: number): void {
      const s = e.snap, g = new Game(s), then = before && new Game(before);
      let c = e.uid === undefined ? undefined : g.find(e.uid);
      if (c?.def === 'hidden') c = (e.uid !== undefined && then?.find(e.uid)) || c;
      const sub = e.src !== undefined || e.srcRoom !== undefined, mine = e.side === me;
      const it = card(c), by = e.src === undefined ? null : card(g.find(e.src)), was = () => card(e.uid === undefined ? undefined : then?.find(e.uid)), room = () => strong(place(s, e.room!));
      switch (e.t) {
        case 'hour': {
          chapter(s.still === 'now' ? tr('Hour {n} again', { n: e.n! }) : tr('Hour {n}', { n: e.n! }));
          const rule = HOUSE[s.house];
          if (rule && e.n === 1 && !s.stood) say(false, null, 'House rule: {rule}. {text}', { rule: strong(rule.name), text: rule.text });
          break;
        }
        case 'open': if (e.src !== undefined && before?.rooms[e.room!].open) say(true, null, '{room} turns into {now}', { room: strong(place(before, e.room!)), now: room() }); else say(sub, null, '{room} opens', { room: room() }); break;
        case 'lock':
          add(false, 'lantern', s.first === me ? tr('You reveal first') : tr('{opponent} reveals first', { opponent }));
          // Cards moved by hand have already arrived.
          for (const x of g.table()) { const old = then?.find(x.uid); if (old && old.room >= 0 && old.room !== x.room) say(false, null, '{card} moves to {room}', { card: card(x), room: place(s, x.room) }); }
          break;
        case 'first': add(false, 'lantern', mine ? tr('You reveal first this hour') : tr('{opponent} reveals first this hour', { opponent })); break;
        case 'draw': if (mine) say(sub, null, 'You draw {card}', { card: it }); break;
        case 'give': say(sub, null, mine ? 'You get {card}' : 'They get {card}', { card: it }); break;
        // A Trap was played when it was laid. Now it only turns over.
        case 'reveal': say(false, null, c && g.def(c).trap ? '{card} turns over in {room}' : '{card} is played in {room}', { card: it, room: place(s, e.room!) }); break;
        case 'unveil': say(sub, 'unveil', '{card}: Unveil', { card: it }); break;
        case 'tick': say(sub, 'hour', '{card}: Hour’s end', { card: it }); break;
        case 'start': say(sub, 'start', '{card}: Hour’s start', { card: it }); break;
        case 'duel': {
          const foe = e.foe === undefined ? undefined : g.find(e.foe), [a, b] = e.odds ?? [];
          if (!foe) say(true, 'duel', '{card} finds nobody to duel', { card: it });
          else if (!e.n) say(true, 'duel', '{card} and {foe} draw their duel, {n} each', { card: it, foe: card(foe), n: minus(a!) });
          else say(true, 'duel', '{winner} beats {loser} in a duel, {high} to {low}', { winner: card(e.n > 0 ? c : foe), loser: card(e.n > 0 ? foe : c), high: minus(Math.max(a!, b!)), low: minus(Math.min(a!, b!)) });
          break;
        }
        case 'full': add(false, 'lantern', mine ? trn(e.n!, 'You’ve spent every candle, for {n} hour now', 'You’ve spent every candle, for {n} hours now') : trn(e.n!, 'They’ve spent every candle, for {n} hour now', 'They’ve spent every candle, for {n} hours now')); break;
        case 'veil': if (e.src === e.uid) say(true, null, '{card} lies face down again', { card: it }); else say(false, null, by ? '{card} stays face down in {room} because of {by}' : '{card} stays face down in {room}', { card: card(c, tr('A card')), room: place(s, e.room!), by: by ?? '' }); break;
        case 'trap': say(true, 'trap', '{card}: Trap', { card: it }); break;
        case 'sketch':
          if (e.def) say(true, 'sketch', '{card} repeats {other}', { card: it, other: strong(CARDS[e.def].name) });
          else if (by && e.src !== e.uid) say(true, 'sketch', '{card} is used again by {by}', { card: it, by });
          else say(true, 'sketch', '{card}: Sketch', { card: it });
          break;
        case 'banish': say(sub, 'banish', '{card} is banished', { card: it }); break;
        case 'stone': say(sub, 'stone', '{card} loses its abilities', { card: card(c, tr('A card')) }); break;
        case 'mend': say(sub, 'check', '{card} gets its abilities back', { card: it }); break;
        case 'cost': say(sub, null, !e.n ? '{card} costs nothing next hour' : e.n < 0 ? '{card} costs {n} less' : '{card} costs {n} more', { card: it, n: Math.abs(e.n ?? 0) }); break;
        case 'touch': say(sub, 'touch', '{card} is touched', { card: it }); break;
        case 'commission': say(sub, 'commission', '{card} finishes its Commission', { card: it }); break;
        case 'progress': say(true, 'commission', '{card}: {n} of {goal}', { card: it, n: e.n!, goal: c ? defOf(c).commission?.goal ?? '' : '' }); break;
        case 'sense': say(true, 'commission', '{card} is Sense {n} of 5', { card: it, n: e.n! }); break;
        case 'call': say(sub, 'unveil', e.away ? '{card}: next hour, one card can move away from {room}' : '{card} calls: next hour, one card can move to {room}', { card: it, room: room() }); break;
        case 'buff': if (e.n) say(sub, null, now === undefined ? '{card} {change}' : '{card} {change}, now {now}', { card: it, change: tone(e.n), now: now === undefined ? '' : minus(now) }); break;
        case 'blocked': say(true, e.what === 'sketch' ? 'sketch' : null, by ? '{card}: {what} because of {by}' : '{card}: {what}', { card: it, what: stopped(e.what), by: by ?? '' }); break;
        case 'resist': say(sub, null, '{card} isn’t affected', { card: it }); break;
        case 'destroy': say(sub, null, '{card} is destroyed', { card: it }); break;
        case 'discard': say(sub, null, '{card} is discarded', { card: it }); break;
        case 'bury': say(sub, 'bury', '{card} is buried', { card: it }); break;
        case 'exhume': say(sub, 'exhume', '{card} is exhumed in {room}', { card: it, room: place(s, e.room!) }); break;
        case 'move': if (c && then?.find(c.uid)?.room !== e.room) say(sub, null, '{card} moves to {room}', { card: it, room: place(s, e.room!) }); break;
        case 'return': say(sub, null, '{card} goes back to hand', { card: it }); break;
        case 'stow': say(sub, null, mine ? '{card} goes into your deck' : '{card} goes into their deck', { card: h('b', { class: mine ? 'mine' : 'theirs' }, CARDS[e.def!].name) }); break;
        case 'summon': say(sub, null, '{card} arrives in {room}', { card: it, room: place(s, e.room!) }); break;
        case 'transform': say(sub, null, '{card} becomes {now}', { card: was(), now: it }); break;
        case 'repaint': say(sub, 'repaint', '{card} is repainted as {now}', { card: was(), now: it }); break;
        case 'distort': if (c && c.def !== 'hidden') say(sub, 'distort', '{card} is Distorted: Cost {cost}, Power {power}', { card: it, cost: g.costOf(c), power: minus(g.raw(c)) }); else say(sub, 'distort', '{card} is Distorted', { card: it }); break;
        case 'steal': say(sub, null, '{card} changes sides', { card: it }); break;
        case 'snuff': say(sub, null, '{card} is put out', { card: it }); break;
        case 'assist': if (e.what === 'tie') say(true, 'duel', '{by} wins the tie for {card}', { by: by!, card: it }); else if (e.what === 'duel') say(true, 'duel', '{by} stands in for {card}', { by: by!, card: it }); else say(true, 'coin', '{by} counts as raising the stakes for {card}', { by: by!, card: it }); break;
        case 'seventh': say(sub, 'sun', '{card} makes the night an hour longer', { card: it }); break;
        case 'still': say(sub, 'sun', '{card} makes the sun stand still', { card: it }); break;
        case 'trade': say(sub, null, '{room} and {other} trade places', { room: room(), other: strong(place(s, e.n!)) }); break;
        case 'cradle': say(sub, null, '{card} goes into the care of {by}', { card: card(c, tr('A card')), by: by ?? '' }); break;
        case 'merge': if (e.of !== undefined) { say(sub, null, '{other} and {card} become one', { other: card(then?.find(e.of)), card: it }); break; } add(sub, null, ...woven(trn(e.n!, '{n} copy goes into {card}', '{n} copies go into {card}'), { card: it })); break;
        case 'wish': say(true, 'unveil', '{card} grants a wish: {wish}', { card: it, wish: strong(WISHES[e.def!].name) }); break;
        case 'frost': say(true, 'frozen', by ? '{card} is frozen by {by}' : '{card} is frozen', { card: it, by: by ?? '' }); break;
        case 'dream': if (c?.def === 'hidden' && e.src === e.uid) break; say(sub, c?.fused ? 'touch' : 'dream', e.src === e.uid ? '{card} learns from {other}' : '{card} dreams it’s {other}', { card: it, other: c && c.dream ? strong(CARDS[c.dream].name) : tr('another card') }); break;
        case 'omen': if (c && c.def !== 'hidden') say(sub, 'tarot', '{card} turns up {omen}', { card: it, omen: strong(ARCANA[c.omens.split(' ')[0]].name) }); break;
        case 'fate': say(true, 'tarot', '{omen} comes true for {card}', { omen: strong(ARCANA[e.def!].name), card: it }); break;
        case 'promise':
          if (e.def) say(sub, 'tarot', '{card} keeps {omen} for your next card', { card: it, omen: strong(ARCANA[e.def].name) });
          else if (e.what === 'doom') say(sub, 'doom', '{card} waits to destroy your next card', { card: it });
          else if (e.what) say(sub, 'stone', '{card} waits to take your next card’s abilities', { card: it });
          else say(sub, 'touch', '{card} waits to give your next card {change}', { card: it, change: signed(e.n!) });
          break;
        case 'ready': say(sub, 'touch', '{card} can be touched again', { card: it }); break;
        case 'candles':
          // A room that lights a candle every hour does it out of the blue, so it's named first.
          if (e.srcRoom !== undefined && e.when === 'now') say(false, null, '{room} takes effect', { room: strong(place(s, e.srcRoom)) });
          add(sub, null, candleNote(e, mine)); break;
        case 'snare': say(sub, 'doom', mine ? 'In the last hour, your next card in {room} is destroyed' : 'In the last hour, their next card in {room} is destroyed', { room: room() }); break;
        case 'due': say(sub, 'hour', ROOMS[s.rooms[e.room!].def]?.shut ? '{room} closes after this hour' : '{room} acts at the end of this hour', { room: room() }); break;
        case 'safe': add(sub, 'lock', tr(mine ? 'Your cards can’t be destroyed this hour' : 'Their cards can’t be destroyed this hour')); break;
        case 'widen': add(sub, null, tr(mine ? 'Your hand can hold {n} more cards' : 'Their hand can hold {n} more cards', { n: e.n! })); break;
        case 'reprint': if (c && c.def !== 'hidden') say(sub, 'change', '{card} now has Cost {cost} and Power {power}', { card: it, cost: g.costOf(c), power: minus(g.raw(c)) }); break;
        case 'extra': if (c?.extra && c.def !== 'hidden') say(true, null, '{card}: {augment}', { card: it, augment: strong(AUGMENTS[c.extra].name) }); break;
        case 'room': if (e.room !== undefined) say(sub, null, '{room} takes effect', { room: room() }); break;
        case 'stake': add(false, 'coin', mine ? tr('You raise the stakes') : tr('{opponent} raises the stakes', { opponent })); break;
        case 'end':
          chapter(tr('Dawn'));
          if (s.result!.reason === 'forfeit') add(false, 'door', s.result!.winner === me ? tr('{opponent} is gone, and forfeits', { opponent }) : tr('You were gone too long, and forfeit'));
          else if (s.result!.reason === 'retreat') add(false, 'door', s.result!.winner === me ? tr('{opponent} retreats', { opponent }) : tr('You retreat'));
          else g.totals().forEach((t, r) => say(false, null, '{room}: you {yours}, them {theirs}', { room: strong(place(s, r)), yours: minus(t[me]), theirs: minus(t[me === 0 ? 1 : 0]) }));
          break;
      }
    },
  };
}
