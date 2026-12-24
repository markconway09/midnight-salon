import { ARCANA, CARDS } from '../engine/cards';
import { Game } from '../engine/game';
import { ROOMS } from '../engine/rooms';
import type { Card, GameEvent, Side, State } from '../engine/types';
import { defOf, infoFor } from './card';
import { h, iconButton, minus, signed } from './dom';
import { icon, type IconName } from './icons';
import { sound } from './sound';
import { save, store } from './store';

type Bit = Node | string | null;

/** "You get 2 more candles next hour." */
export function candleNote(e: GameEvent, who: string): string {
  const n = Math.abs(e.n ?? 1), what = n === 1 ? 'candle' : 'candles';
  if (e.when === 'now') return (e.n ?? 1) < 0 ? `${who} use up ${n} ${what}` : `${who} get ${n} ${what} now`;
  return `${who} get ${n} ${(e.n ?? 1) < 0 ? 'fewer' : 'more'} ${what} ${{ next: 'next hour', always: 'every hour', last: 'in the last hour' }[e.when ?? 'next']}`;
}
const STOPPED: Record<string, string> = { unveil: 'its Unveil doesn’t happen', display: 'its On Display doesn’t work here', hour: 'its Hour’s end doesn’t happen here', sketch: 'it’s stopped' };

/** The match log: a panel beside the rooms that lists what happened, hour by hour. */
export function chronicle(me: Side, opponent: string) {
  const list = h('div.chron-list', { tabindex: '0', role: 'region', 'aria-label': 'Match log' });
  const el = h('aside.chronicle', null, h('header', null, h('h2', null, 'Match log'), iconButton('arrow', 'Hide match log', () => toggle())), list);
  const button = iconButton('log', 'Match log', () => toggle());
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

  const card = (c: Card | undefined): Bit => {
    if (!c || c.def === 'hidden') return 'a card';
    const b = h('b', null, CARDS[c.def].name);
    b.classList.add(c.owner === me ? 'mine' : 'theirs');
    infoFor(b, () => ({ def: defOf(c) }));
    return b;
  };
  const place = (s: State, r: number) => (s.rooms[r].open ? ROOMS[s.rooms[r].def]?.name : undefined) ?? `room ${r + 1}`;
  const tone = (n: number) => { const b = h('em', null, signed(n)); b.classList.add(n > 0 ? 'up' : 'down'); return b; };

  return {
    el, button, toggle,
    /** Power given or taken by something ongoing. */
    shift(s: State, uid: number, n: number, now: number, from: string | undefined): void {
      const g = new Game(s), c = g.find(uid);
      if (!c || c.room < 0) return;
      const giver = from === 'room' ? place(s, c.room) : from === undefined || from === String(uid) ? null : card(g.find(Number(from)));
      add(true, 'display', card(c), ' ', tone(n), giver && ' from ', giver, `, now ${minus(now)}`);
    },
    /** `before` is the match just before this happened, and `now` the Power on screen just after. */
    event(e: GameEvent, before: State | undefined, now?: number): void {
      const s = e.snap, g = new Game(s), then = before && new Game(before);
      let c = e.uid === undefined ? undefined : g.find(e.uid);
      if (c?.def === 'hidden') c = (e.uid !== undefined && then?.find(e.uid)) || c;
      const sub = e.src !== undefined || e.srcRoom !== undefined, mine = e.side === me;
      switch (e.t) {
        case 'hour': chapter(`Hour ${e.n}`); break;
        case 'open': if (e.src !== undefined && before?.rooms[e.room!].open) add(true, null, h('b', null, place(before, e.room!)), ' turns into ', h('b', null, place(s, e.room!))); else add(sub, null, h('b', null, place(s, e.room!)), ' opens'); break;
        case 'lock':
          add(false, 'lantern', s.first === me ? 'You reveal first' : `${opponent} reveals first`);
          // Cards moved by hand have already arrived.
          for (const x of g.table()) { const was = then?.find(x.uid); if (was && was.room >= 0 && was.room !== x.room) add(false, null, card(x), ` moves to ${place(s, x.room)}`); }
          break;
        case 'draw': if (mine) add(sub, null, 'You draw ', card(c)); break;
        case 'give': add(sub, null, mine ? 'You get ' : 'They get ', card(c)); break;
        case 'reveal': add(false, null, card(c), ` is played in ${place(s, e.room!)}`); break;
        case 'unveil': add(sub, 'unveil', card(c), ': Unveil'); break;
        case 'tick': add(sub, 'hour', card(c), ': Hour’s end'); break;
        case 'start': add(sub, 'start', card(c), ': Hour’s start'); break;
        case 'sketch': if (e.def) add(true, 'sketch', card(c), ' repeats ', h('b', null, CARDS[e.def].name)); else if (e.src !== undefined && e.src !== e.uid) add(true, 'sketch', card(c), ' is used again by ', card(g.find(e.src))); else add(true, 'sketch', card(c), ': Sketch'); break;
        case 'banish': add(sub, 'banish', card(c), ' is banished'); break;
        case 'stone': add(sub, 'stone', card(c), ' loses its abilities'); break;
        case 'cost': if (!c) add(sub, null, `The 4-Cost cards in ${mine ? 'your' : 'their'} deck cost ${Math.abs(e.n!)} ${e.n! < 0 ? 'less' : 'more'}`); else add(sub, null, card(c), ` costs ${Math.abs(e.n!)} ${e.n! < 0 ? 'less' : 'more'}`); break;
        case 'touch': add(sub, 'touch', card(c), ' is touched'); break;
        case 'commission': add(sub, 'commission', card(c), ' finishes its Commission'); break;
        case 'progress': add(true, 'commission', card(c), ` ${e.n} of ${c ? defOf(c).commission?.goal : ''}`); break;
        case 'buff': if (e.n) add(sub, null, card(c), ' ', tone(e.n), now === undefined ? null : `, now ${minus(now)}`); break;
        case 'blocked': add(true, e.what === 'sketch' ? 'sketch' : null, card(c), `: ${STOPPED[e.what ?? 'unveil'] ?? 'it’s stopped'}`, e.src === undefined ? null : ' because of ', e.src === undefined ? null : card(g.find(e.src))); break;
        case 'resist': add(sub, null, card(c), ' isn’t affected'); break;
        case 'destroy': add(sub, null, card(c), ' is destroyed'); break;
        case 'discard': add(sub, null, card(c), ' is discarded'); break;
        case 'move': if (c && then?.find(c.uid)?.room !== e.room) add(sub, null, card(c), ` moves to ${place(s, e.room!)}`); break;
        case 'return': add(sub, null, card(c), ' goes back to hand'); break;
        case 'stow': add(sub, null, h('b', { class: mine ? 'mine' : 'theirs' }, CARDS[e.def!].name), ` goes into ${mine ? 'your' : 'their'} deck`); break;
        case 'summon': add(sub, null, card(c), ` arrives in ${place(s, e.room!)}`); break;
        case 'transform': add(sub, null, card(e.uid === undefined ? undefined : then?.find(e.uid)), ' becomes ', card(c)); break;
        case 'repaint': add(sub, 'repaint', card(e.uid === undefined ? undefined : then?.find(e.uid)), ' is repainted as ', card(c)); break;
        case 'distort': add(sub, 'distort', card(c), c && c.def !== 'hidden' ? ` is Distorted: Cost ${g.costOf(c)}, Power ${minus(g.raw(c))}` : ' is Distorted'); break;
        case 'steal': add(sub, null, card(c), ' changes sides'); break;
        case 'snuff': add(sub, null, card(c), ' is put out'); break;
        case 'assist': add(true, 'coin', card(g.find(e.src!)), ' counts as raising the stakes for ', card(c)); break;
        case 'dream': add(sub, 'dream', card(c), e.src === e.uid ? ' learns from ' : ' dreams it’s ', c && c.dream ? h('b', null, CARDS[c.dream].name) : 'another card'); break;
        case 'omen': if (c && c.def !== 'hidden') add(sub, 'tarot', card(c), ' turns up ', h('b', null, ARCANA[c.omens.split(' ')[0]].name)); break;
        case 'fate': add(true, 'tarot', h('b', null, ARCANA[e.def!].name), ' comes true for ', card(c)); break;
        case 'promise': if (e.def) add(sub, 'tarot', card(c), ' keeps ', h('b', null, ARCANA[e.def].name), ' for your next card'); else if (e.what) add(sub, 'stone', card(c), ' waits to take your next card’s abilities'); else add(sub, 'touch', card(c), ` waits to give your next card ${tone(e.n!).textContent}`); break;
        case 'ready': add(sub, 'touch', card(c), ' can be touched again'); break;
        case 'candles': add(sub, null, candleNote(e, mine ? 'You' : 'They')); break;
        case 'room': if (e.room !== undefined) add(sub, null, h('b', null, place(s, e.room)), ' takes effect'); break;
        case 'stake': add(false, 'coin', mine ? 'You raise the stakes' : `${opponent} raises the stakes`); break;
        case 'end':
          chapter('Dawn');
          if (s.result!.reason === 'retreat') add(false, 'door', s.result!.winner === me ? `${opponent} retreats` : 'You retreat');
          else g.totals().forEach((t, r) => add(false, null, h('b', null, place(s, r)), `: you ${minus(t[me])}, them ${minus(t[me === 0 ? 1 : 0])}`));
          break;
      }
    },
  };
}
