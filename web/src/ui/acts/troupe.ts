import { Game } from '../../engine/game';
import type { Card, EventType, GameEvent, Side, State } from '../../engine/types';
import { other } from '../../engine/types';
import { settle } from '../motion';
import { CAST, ROOM_CAST, TWOFOLD } from './cast';
import { type Shot, shoot, shootPlate, shootPower, shootSign } from './face';
import { MOVES } from './moves';
import { lean, PLACES } from './places';
import { POWER } from './power';
import { type Act, type Copy, GOOD, type Hit, type Kind, type Place, type Scene, stroke } from './scene';
import { begin, type Track } from './sounds';
import { CH, CW, type Look, mix, type Pen, picture, type Piece, type Print, type Pt, seg, smooth, takeUp } from './stage';
import { UNIQUE } from './unique';

// Plays the animations. While one runs, a copy of every card in it is drawn over the table, and the real card is out of sight in the same place.
// The match itself goes on as always: at the right moment of an animation the event happens on the table, and the copy then has the new Power, or a new place to go to.

const ACTS: Record<string, Act> = { ...POWER, ...MOVES, ...UNIQUE, ...PLACES };
/** These use something that's only in that one painting, so whoever borrows the ability has a plainer one, or none. */
const ALONE: Record<string, string | undefined> = { aura: 'paint', haul: 'paint', sunrise: 'paint', pearl: 'paint', stampede: 'wind', arrow: 'print', sunstop: undefined, leap: 'circle', web: 'thread', box: undefined, baskets: 'cards', hatch: 'paint', kabuki: 'taken' };
/** These move the sign themselves. */
const OWN_SIGN = new Set(Object.values(PLACES));
/** These cards have a way of their own already. Only the stroke that came before it is gone. */
const BY_THEMSELVES = new Set(['duel', 'own', 'ember']);
/** Cards whose ability doesn't happen to any card yet, and who it's going to happen to. */
const FORETOLD: Record<string, (s: State, c: Card) => Card[]> = { nightmare: (s, c) => s.players[other(c.owner)].hand };

/** What the animations need to know of the match screen. */
export interface House {
  root: HTMLElement; wall: HTMLElement; me: Side;
  bays: { el: HTMLElement; scene: HTMLElement; rows: HTMLElement[]; pins: HTMLElement[]; scores: HTMLElement[] }[];
  hands: HTMLElement[];
  card(uid: number): { el: HTMLElement; front: HTMLElement | null; key: string; shown: boolean; card: Card } | undefined;
  /** Where the deck, the lost pile, or the candles of a side are. */
  rect(what: 'deck' | 'lost' | 'candles', side: Side): DOMRect;
  /** A fresh face for a card that isn't on the table, and the back of one. */
  face(c: Card): HTMLElement;
  back(mine: boolean): HTMLElement;
  /** How wide a card on the table is. */
  size(): number;
  /** The event happens now: the table changes, and what it means is said. It's `quiet` if the animation has its own sound for it. */
  happen(e: GameEvent, quiet: boolean): void;
  /** How fast time passes, next to a clock. 0 while it stands still. */
  rate(): number;
}
interface Part { e: GameEvent; kind: Kind; def: string; card?: Card; mute?: boolean }
/** An animation that's about to start: which one, whose, and everything that happens in it. */
export interface Cue { act: Act; /** What it's called, for its sounds. */ name: string; src: number; id: string; parts: Part[]; before: State; /** The room that does it, if it isn't a card. */ room?: number; /** Cards that come out of it later on. */ loose?: Card[] }

/** Everything an event does, as far as the animations go. Nothing at all is a `note`: it just happens. */
function kindOf(e: GameEvent, act: Act, seen: boolean, here: boolean): Kind {
  switch (e.t) {
    case 'buff': return seen && e.n ? 'power' : 'note';
    case 'cost': case 'stone': case 'frost': case 'snuff': case 'veil': case 'mend': case 'ready': case 'promise': case 'safe': case 'blocked': case 'resist': case 'still': case 'seventh': return seen ? 'state' : 'note';
    case 'destroy': case 'discard': case 'bury': return 'gone';
    case 'move': case 'return': case 'steal': return here ? 'go' : 'come';
    case 'summon': case 'give': case 'draw': case 'exhume': case 'stow': return here ? 'go' : 'come';
    case 'transform': case 'dream': case 'reprint': return seen ? 'turn' : 'note';
    case 'progress': return act.main.split(' ').includes('progress') ? 'state' : 'note';
    case 'room': return e.srcRoom === undefined ? 'place' : 'note';
    case 'candles': case 'open': case 'snare': return 'place';
    default: return 'note';
  }
}
const has = (list: string | undefined, t: EventType) => !!list && list.split(' ').includes(t);
const find = (s: State | undefined, uid?: number) => (s && uid !== undefined ? new Game(s).find(uid) : undefined);

/** How many times the window has changed its size. */
let resized = 0;
addEventListener('resize', () => { resized++; });

export function troupe(house: House) {
  interface Cast extends Copy { key: string; sign?: number; again: number; drift: Place; drifts: number; released: number; plate?: HTMLElement; hides: boolean; aims?: Place; lostAt?: number; fromPile?: boolean; /** What it looked like before is still needed. */ seenOld?: boolean; /** The sign it hangs on, and leans out with. */ on?: Cast }
  interface Run { s: Scene; act: Act; copies: Map<number, Cast>; prints: Set<Print>; next: number; layers: { z: number; n: number; draw: () => void }[]; freed: (() => void) | null; over: boolean; rolls: Map<string, WebGLTexture>; begun: boolean; mute: Set<Hit>; /** What you hear. */ track?: Track | null }
  const runs = new Set<Run>();
  let frame = 0, guard = 0, last = 0, clock = 0, point = 1, across = 1, down = 1, seen = -1;
  /** How big everything is. Asking makes the browser work out the whole page, so it isn’t done for every frame. */
  const measure = () => { seen = resized; point = Math.max(0.05, house.size() / CW); across = innerWidth; down = innerHeight; };

  // ---- pictures of cards -------------------------------------------------------------------------
  const grain = (el: HTMLElement) => Math.min(3, Math.max(1, devicePixelRatio || 1) * Math.max(1, house.size() / Math.max(8, el.offsetWidth)));
  const print = (p: Pen, r: Run, shot: Shot | null): Print | null => { if (!shot) return null; const x: Print = { t: p.print(shot.cv), over: shot.over, keep: shot.keep, art: shot.art }; r.prints.add(x); return x; };
  const blank = (p: Pen): Print => ({ t: p.pic('none'), over: [0, 0], keep: [9, 9, 10, 10], art: [0, 0, 1, 1] });
  /** A picture of a card that isn't anywhere on the table. It's hung up out of sight for a moment. */
  function aside(p: Pen, r: Run, front: HTMLElement): Print | null {
    const leaf = document.createElement('span'), el = document.createElement('div'); leaf.className = 'leaf'; el.className = 'card ghost'; leaf.append(front); el.append(leaf); el.style.cssText = `--cw:${house.size()}px;left:-2000px;top:0;visibility:hidden`; house.root.append(el);
    const x = print(p, r, shoot(front, Math.max(1, devicePixelRatio || 1))); el.remove(); return x;
  }

  // ---- places --------------------------------------------------------------------------------------
  const placed = (el: HTMLElement): Place | null => { const r = el.getBoundingClientRect(); return r.width ? { x: (r.left + r.width / 2) / point, y: (r.top + r.height / 2) / point, b: el.offsetWidth / point / CW, r: ((parseFloat(getComputedStyle(el).rotate) || 0) * Math.PI) / 180 } : null; };
  const at = (r: DOMRect): Place => ({ x: (r.left + r.width / 2) / point, y: (r.top + r.height / 2) / point, b: Math.max(0.12, r.width / point / CW), r: 0 });
  const box = (r: DOMRect) => [r.left / point, r.top / point, r.right / point, r.bottom / point];
  /** Where a card is that you can't see: in a deck, or on the lost pile. */
  function kept(s: State | undefined, uid: number): Place | null {
    for (const side of [0, 1] as Side[]) { const p = s?.players[side], here = (l?: Card[]) => !!l?.some((c) => c.uid === uid); if (here(p?.deck)) return at(house.rect('deck', side)); if (here(p?.discard) || here(p?.destroyed) || here(p?.banished)) return at(house.rect('lost', side)); const hers = p?.cradle.find((c) => c.uid === uid), x = hers && house.card(hers.mark), q = x && placed(x.el); if (q) return { ...q, b: q.b * 0.5 }; }
    return null;
  }
  /** About where a card is going to be, before the table has changed. */
  function aim(s: State, uid: number): Pt | null {
    const c = find(s, uid); if (!c) return null;
    if (c.room >= 0) { const list = s.rooms[c.room].cards[c.owner], i = list.findIndex((x) => x.uid === uid), b = house.bays[c.room]; if (i < 0) { const q = at(b.pins[c.owner].getBoundingClientRect()); return [q.x, q.y]; } const r = b.rows[c.owner].getBoundingClientRect(), w = house.size(), step = Math.min(w * 1.06, (r.width - w) / Math.max(1, list.length - 1)); return [(r.left + r.width / 2 + (i - (list.length - 1) / 2) * step) / point, (r.top + r.height / 2) / point]; }
    for (const side of [0, 1] as Side[]) { const p = s.players[side], i = p.hand.findIndex((x) => x.uid === uid); if (i >= 0) { const r = house.hands[side].getBoundingClientRect(), one = house.hands[side].querySelector<HTMLElement>('.card')?.offsetWidth ?? house.size(), step = Math.min(one * 1.04, (r.width - one) / Math.max(1, p.hand.length - 1)); return [(r.left + r.width / 2 + (i - (p.hand.length - 1) / 2) * step) / point, (r.top + r.height / 2) / point]; } }
    const q = kept(s, uid); return q && [q.x, q.y];
  }

  // ---- copies --------------------------------------------------------------------------------------
  function copy(p: Pen, uid: number, id: string, to: Place, face: Print, bw = CW, bh = CH): Cast {
    return { uid, id, z: 10, gone: false, ghost: false, now: face, old: face, turns: false, was: { ...to }, to: { ...to }, moved: -9, free: false, hx: to.x, hy: to.y, bw, bh, front: null, el: null, worn: '', taken: false, since: 0, key: '', again: -1, drift: { x: 0, y: 0, b: 0, r: 0 }, drifts: -9, released: -1, hides: true,
      face, x: to.x, y: to.y, w: bw * to.b, h: bh * to.b, rot: to.r, scl: 1, sx: 1, sy: 1, skew: [0, 0], mode: 0, p: 0, q: 0, seed: 0, lit: 0, glow: 0, halo: GOOD, tone: null, alpha: 1, shade: 0, at: [0.5, 0.5] };
  }
  /** Take a card into an animation, from wherever it is. */
  function enter(p: Pen, r: Run, uid: number, before: State, e?: GameEvent): Cast {
    const had = r.copies.get(uid); if (had) return had;
    release(uid, true);
    const x = house.card(uid), c = find(before, uid) ?? find(e?.snap, uid), id = c?.def ?? 'hidden';
    // One that's still on its way gets there now, so it's measured where it belongs.
    if (x) settle(x.el);
    let m: Cast; const spot = x?.el.isConnected ? placed(x.el) : null;
    if (x && spot && x.front) {
      const face = print(p, r, shoot(x.front, grain(x.front))) ?? blank(p); m = copy(p, uid, id, spot, face, CW, (CW * x.el.offsetHeight) / x.el.offsetWidth); m.el = x.el; m.front = x.front; m.key = looks(x);
      x.el.style.transition = 'none';
    } else { m = copy(p, uid, id, kept(before, uid) ?? (e && kept(e.snap, uid)) ?? at(house.bays[1].scene.getBoundingClientRect()), blank(p)); m.ghost = true; }
    r.copies.set(uid, m); return m;
  }
  /** What a card looks like now, in one line. */
  const looks = (x: { key: string; el: HTMLElement }) => `${x.key}|${['iced', 'snuffed', 'veiled', 'veils', 'hung'].filter((k) => x.el.classList.contains(k)).join()}`;

  // ---- what happens in which animation --------------------------------------------------------------
  /** Whose ability this is. A card that has taken over somebody's ability has the animation of that one as well. */
  function actor(e: GameEvent, before: State | undefined): { c: Card; act: string | undefined } | undefined {
    if (e.src === undefined || e.srcRoom !== undefined) return undefined;
    let c = find(before, e.src); if (!c || c.def === 'hidden') c = find(e.snap, e.src); if (!c || c.def === 'hidden') return undefined;
    let act: string | undefined = TWOFOLD[c.dream || c.def]?.[e.t] ?? CAST[c.dream || c.def]; if (act && act in ALONE && c.dream && c.dream !== c.def) act = ALONE[act];
    // He digs cards up, and he comes back himself.
    if (c.def === 'guide-of-souls' && e.uid === e.src) act = 'ashes';
    return { c, act };
  }
  /** Which animation the events from number `i` on are, up to number `end`, if they are one. */
  function cue(events: GameEvent[], i: number, end: number, before: State | undefined): Cue | null {
    const first = events[i], room = first.srcRoom, who = room === undefined ? before && actor(first, before) : { c: undefined, act: ROOM_CAST[first.snap.rooms[room].def] }, act = who?.act ? ACTS[who.act] : undefined; if (!who || !act || !before) return null;
    const parts: Part[] = []; let main = false, was = before;
    for (let k = i; k <= end; k++) {
      const e = events[k], after = e.t === act.then && parts.some((x) => x.e.uid === e.uid); if (!after && (e.src !== first.src || e.srcRoom !== room)) break;
      // The other thing it does is an animation of its own.
      if (who.c && (TWOFOLD[who.c.dream || who.c.def]?.[e.t] ?? who.act) !== who.act) break;
      if (after) { parts.push({ e, kind: 'gone', card: find(e.snap, e.uid), def: find(was, e.uid)?.def ?? 'hidden' }); was = e.snap; continue; }
      const quiet = e.t === 'progress' || e.t === 'sense' || (e.t === 'room' && room !== undefined && !parts.length);
      const call = !has(act.main, e.t) && has(act.calls, e.t) || (e.t === 'sketch' && !!act.calls?.includes('sketch')); if (!call && !has(act.main, e.t) && !has(act.also, e.t) && !(quiet && (parts.length || e.t === 'room'))) break;
      const c = find(e.snap, e.uid), seen = !c || c.def !== 'hidden', here = e.uid !== undefined && !!house.card(e.uid) && !parts.some((x) => x.e.uid === e.uid && (x.kind === 'gone' || (x.e.t === 'stow' && x.kind === 'go')));
      const kind = call ? 'call' : kindOf(e, act, seen, here || parts.some((x) => x.e.uid === e.uid && x.kind === 'come'));
      if (call && (e.uid === undefined || e.uid === e.src && e.t === 'unveil')) break;
      parts.push({ e, kind, card: c, def: c && c.def !== 'hidden' ? c.def : find(was, e.uid)?.def ?? 'hidden' }); main ||= kind !== 'note' && (has(act.main, e.t) || call); was = e.snap;
      if (call) break;
    }
    while (parts.length && parts[parts.length - 1].kind === 'note' && parts[parts.length - 1].e.t !== 'progress') parts.pop();
    if (!main) return null;
    // Power or a cost that changes before the main thing is painted on first, so nobody waits for it.
    const lead = act.early ? 0 : parts.findIndex((x) => x.kind !== 'note' && !((x.e.t === 'buff' || x.e.t === 'cost') && !has(act.main, x.e.t)));
    const ahead = lead > 0 && parts.slice(0, lead).some((x) => x.kind !== 'note'), list = ahead ? parts.slice(0, lead) : parts, name = ahead ? 'paint' : who.act!;
    // In Whitby it's the card that was played who drinks, and not the room.
    const drinker = name === 'drink' && room !== undefined ? list.find((x) => x.e.t === 'buff' && x.e.n! > 0) : undefined;
    return { act: ACTS[name], name, src: drinker?.e.uid ?? first.src ?? -50 - room!, id: drinker?.def ?? who.c?.def ?? `room.${first.snap.rooms[room!].def}`, parts: list, before, room, loose: name === 'box' ? spilled(events, i, first.src!) : undefined };
  }
  /** The Sketches that Pandora is about to play. */
  function spilled(events: GameEvent[], i: number, src: number): Card[] {
    const owner = find(events[i].snap, src)?.owner, out: Card[] = [];
    for (let k = i + 1; k < events.length && out.length < 3; k++) { const e = events[k]; if (e.t === 'hour' || e.t === 'end') break; if (e.t !== 'reveal') continue; const c = find(e.snap, e.uid); if (!c || c.owner !== owner || !e.snap.rooms.some((r) => r.sketches.some((l) => l.some((x) => x.uid === c.uid)))) break; out.push(c); }
    return out;
  }

  /** Get everything ready, and play. Resolves when the match can go on. It can't say yes if there's nothing to draw with. */
  async function perform(q: Cue): Promise<boolean> {
    const p = takeUp(); if (!p) return false;
    measure();
    // Paintings that aren't on the table yet may still have to be fetched.
    const ids = new Set([q.id, ...q.parts.flatMap((x) => [x.def, x.card?.def ?? 'hidden']), ...(q.loose ?? []).map((c) => c.def)]), wait: Promise<unknown>[] = []; for (const id of ids) if (id !== 'hidden') { p.pic(id); const im = picture(`./art/${encodeURIComponent(id)}.webp`); if (!im.complete) wait.push(im.decode().catch(() => 0)); }
    for (const x of q.parts) if (x.e.t === 'open') { const im = picture(`./art/${encodeURIComponent('room.' + x.e.snap.rooms[x.e.room!].def)}.webp`); if (!im.complete) wait.push(im.decode().catch(() => 0)); }
    if (wait.length) await Promise.race([Promise.all(wait), new Promise((ok) => setTimeout(ok, 700))]);
    if (!house.root.isConnected || p.gone()) return false;
    p.cv.hidden = false; if (p.cv.parentElement !== house.root) house.root.append(p.cv);

    const r = { copies: new Map(), prints: new Set(), rolls: new Map(), mute: new Set() } as unknown as Run, sign = q.room === undefined ? undefined : signOf(p, r, q.room, q.before), me = q.src > 0 ? enter(p, r, q.src, q.before, q.parts[0].e) : copy(p, q.src, q.id, { ...sign!.to, b: 1, r: 0 }, blank(p)), about = q.src > 0 ? q.src : q.parts.find((x) => x.e.uid !== undefined)?.e.uid, owner = find(q.before, about)?.owner ?? find(q.parts[0].e.snap, about)?.owner ?? house.me; me.id = q.id;
    if (q.src < 0) { me.ghost = true; r.copies.set(q.src, me); }
    const hits: Hit[] = [], rooms = new Set<number>(), add = (c: Cast, x: Part, o: Partial<Hit> = {}): Hit => { const h: Hit = { e: x.e, c, kind: x.kind, at: -1, n: x.e.n ?? 0, good: goodFor(x.e), self: c === me, done: false, aim: [c.to.x, c.to.y], ...o }; hits.push(h); if (x.mute) r.mute.add(h); return h; };
    const roomOf = (s: State, uid?: number) => { const c = find(s, uid); if (c && c.room >= 0) rooms.add(c.room); };
    const spot = (key: number, d: DOMRect) => { let c = r.copies.get(key); if (!c) { c = copy(p, key, q.id, at(d), blank(p), d.width / point, d.height / point); c.to.b = c.was.b = 1; c.ghost = true; r.copies.set(key, c); } return c; };
    for (const x of q.parts) {
      const { e } = x;
      if (x.kind === 'note') { add(me, x); continue; }
      if (x.kind === 'place') {
        if (e.t === 'candles') {
          const side = e.side!, victim = e.when === 'stolen' ? other(side) : side, d = house.rect('candles', victim); add(spot(-10 - victim, d), x, { good: e.when !== 'stolen' && (e.n ?? 0) > 0, box: box(d) });
          // A stolen candle goes on to whoever has it now.
          if (e.when === 'stolen') { const d2 = house.rect('candles', side); add(spot(-10 - side, d2), { ...x, mute: true }, { good: true, n: e.n || 1, box: box(d2) }); }
        } else if (e.t === 'open') { rooms.add(e.room!); add(signOf(p, r, e.room!, q.before), x); }
        else { rooms.add(e.room!); const d = (e.t === 'room' ? house.bays[e.room!].el : house.bays[e.room!].scene).getBoundingClientRect(); add(spot(-20 - e.room!, d), x, { box: box(d), good: false }); }
        continue;
      }
      const fresh = x.kind === 'come' && !r.copies.has(e.uid!), c = enter(p, r, e.uid!, q.before, e), h = add(c, x); roomOf(q.before, e.uid); roomOf(e.snap, e.uid); h.aim = aim(e.snap, e.uid!) ?? h.aim;
      if (e.of !== undefined && house.card(e.of)) h.from = enter(p, r, e.of, q.before);
      if (c.id === 'hidden') c.id = x.def;
      if (fresh && c.ghost) { c.ghost = false; const from = kept(q.before, e.uid!); c.fromPile = !!from; c.was = { ...(from ?? { x: me.to.x, y: me.to.y, b: me.to.b * 0.9, r: 0 }) }; c.to = { ...c.was }; }
      // A card you've only seen the back of shows what it is on its way out.
      if (x.kind === 'gone' && x.card && x.def !== 'hidden') {
        if (e.t === 'bury') { const d = at(house.rect('deck', e.side!)); c.ghost = false; c.was = { ...d }; c.to = { ...d }; c.turns = true; c.old = print(p, r, shootBack(e.side! === house.me)) ?? c.old; c.now = aside(p, r, house.face(x.card)) ?? c.now; }
        else if (!c.ghost && !house.card(e.uid!)?.shown) { c.turns = true; c.old = c.now; c.now = aside(p, r, house.face(x.card)) ?? c.now; }
        else if (c.ghost) { c.now = c.old = aside(p, r, house.face(x.card)) ?? c.now; c.ghost = false; }
      }
    }
    if (q.room !== undefined) { rooms.clear(); rooms.add(q.room); } else if (!rooms.size) roomOf(q.before, q.src);
    // Nothing that's going somewhere itself leans out with the sign.
    for (const h of hits) h.c !== me && delete (h.c as Cast).on;
    const bays = house.bays.map((b) => box(b.el.getBoundingClientRect())), loose = (q.loose ?? []).map((x, i) => copy(p, -70 - i, x.def, { ...me.to }, aside(p, r, house.face(x)) ?? blank(p)));
    const signs = [...(rooms.size ? rooms : [0, 1, 2])].map((n) => bays[n]), room = signs.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
    const near: Copy[] = []; if (q.act.near) for (const n of rooms) for (const side of q.before.rooms[n].cards) for (const c of side) if (!r.copies.has(c.uid) && house.card(c.uid)) { near.push(enter(p, r, c.uid, q.before)); if (near.length % 5 === 0) await new Promise((ok) => { const t = setTimeout(ok, 60); requestAnimationFrame(() => { clearTimeout(t); ok(0); }); }); }
    if (!house.root.isConnected) return false;

    const lost = at(house.rect('lost', owner)), deck = at(house.rect('deck', owner));
    r.s = scene(p, r, { me, hits, near, room, bays, loose, sign, lost: [lost.x, lost.y], deck: [deck.x, deck.y] }); r.act = q.act; r.next = 0; r.layers = []; r.over = false; r.begun = false;
    arrange(r); r.track = begin(q.name, q.id, hits, r.mute); const done = new Promise<void>((ok) => { r.freed = ok; }); runs.add(r); roll(true); await done; return true;
  }
  const shootBack = (mine: boolean) => { const leaf = document.createElement('span'), el = document.createElement('div'), b = house.back(mine); leaf.className = 'leaf'; el.className = 'card ghost'; leaf.append(b); el.append(leaf); el.style.cssText = `--cw:${house.size()}px;left:-2000px;top:0;visibility:hidden`; house.root.append(el); const s = shoot(b, Math.max(1, devicePixelRatio || 1)); el.remove(); return s; };
  const goodFor = (e: GameEvent) => (e.t === 'cost' ? (e.n ?? 0) <= 0 : e.t === 'buff' || e.t === 'candles' ? (e.n ?? 0) > 0 : !['stone', 'frost', 'snuff', 'blocked', 'resist', 'veil'].includes(e.t));
  /** Everything happens in the order it happened in the match, so no moment comes before the one before it. */
  function arrange(r: Run): void {
    const { s } = r, want = { free: 0, end: 0 }; r.act.plan(s); [want.free, want.end] = [s.free, s.end]; let t = 0, late = 0;
    for (const h of s.hits) { if (h.kind === 'note') { h.at = t; continue; } late = Math.max(late, t - h.at); h.at = t = Math.max(h.at, t); }
    s.free = Math.max(want.free, t + (s.hits[s.hits.length - 1]?.kind === 'call' ? 0 : 0.3)) + 0; s.end = Math.max(want.end + late, s.free + 0.1);
  }

  /** A room's sign, with its scores and its Sketches, which stay where they are in front of it. */
  function signOf(p: Pen, r: Run, n: number, before: State): Cast {
    const key = -30 - n, had = r.copies.get(key); if (had) return had; const b = house.bays[n], el = b.scene, d = el.getBoundingClientRect(), g = Math.max(1, devicePixelRatio || 1), c = copy(p, key, 'sign', { ...at(d), b: 1 }, print(p, r, shootSign(el, g)) ?? blank(p), d.width / point, d.height / point);
    c.sign = n; c.el = el; r.copies.set(key, c);
    b.scores.forEach((x, i) => { const q = x.getBoundingClientRect(), y = copy(p, -40 - n * 2 - i, 'sign', { ...at(q), b: 1 }, print(p, r, shootPlate(x, g)) ?? blank(p), q.width / point, q.height / point); y.z = 15; y.plate = x; y.hides = false; y.on = c; r.copies.set(y.uid, y); });
    for (const x of before.rooms[n].sketches.flat()) if (house.card(x.uid)) enter(p, r, x.uid, before).on = c;
    return c;
  }

  // ---- a scene -------------------------------------------------------------------------------------
  function scene(p: Pen, r: Run, o: Pick<Scene, 'me' | 'hits' | 'near' | 'room' | 'bays' | 'loose' | 'sign' | 'lost' | 'deck'>): Scene {
    const known = (k: string) => (k === 'hidden' || k === 'sign' || k === '' ? 'none' : k); let z = 0;
    return { ...o, t: 0, W: across / point, H: down / point, extra: [], dim: 1, jar: [0, 0], free: 0, end: 0,
      over: (at2, draw) => { r.layers.push({ z: at2, n: z++, draw }); },
      band: (a, b, c) => p.band(a, b, c), bit: (a, b, c, d, e, f) => p.bit(a, b, c, d, e, f), fill: (a, b, c) => p.fill(a, b, c), rings: (a, b, c, d) => p.rings(a, b, c, d), lava: (a) => p.lava(a),
      pic: (k: Piece | string) => p.pic(known(k)), pal: (id) => p.paint(known(id) === 'none' ? 'pearl' : id),
      roll(c, n) {
        const m = c as Cast, key = `${m.uid} ${n}`; if (!m.front || m.ghost) return; let t = r.rolls.get(key); if (!t) { const cv = shootPower(m.front, String(n), grain(m.front)); if (!cv) return; t = p.print(cv); r.rolls.set(key, t); }
        const [a, b, c2, d] = m.now.keep; if (a > 1) return; r.layers.push({ z: m.z + 0.2, n: z++, draw: () => p.bit(t, m.x + ((a + c2) / 2 - 0.5) * m.w * m.scl, m.y + ((b + d) / 2 - 0.5) * m.h * m.scl, (c2 - a) * m.w * m.scl, (d - b) * m.h * m.scl, { rot: m.rot }) });
      } };
  }

  /** Look at a card again after the table has changed: what it looks like now, and where it belongs. */
  function look(p: Pen, r: Run, c: Cast, hit?: Hit): void {
    if (c.taken) return;
    if (c.plate) { const f = print(p, r, shootPlate(c.plate, Math.max(1, devicePixelRatio || 1))); if (f) c.now = c.old = f; return; }
    if (c.sign !== undefined) { if (hit) { const f = print(p, r, shootSign(c.el!, Math.max(1, devicePixelRatio || 1))); c.old = c.now; if (f) c.now = f; } return; }
    const x = c.uid > 0 ? house.card(c.uid) : undefined, el = x?.el.isConnected ? x.el : null, { t } = r.s, trip = hit && (hit.kind === 'go' || hit.kind === 'come'), change = hit && ['go', 'come', 'gone', 'turn', 'state'].includes(hit.kind) && hit.e.t !== 'cost';
    if (el && x?.front) {
      if (c.el !== el) { c.el = el; el.style.transition = 'none'; c.bh = (CW * el.offsetHeight) / Math.max(1, el.offsetWidth); }
      const fresh = c.front !== x.front, moving = !!x.front.querySelector('canvas'), key = looks(x); c.front = x.front;
      // Borders that move are painted a moment later than the card itself. Until then it keeps the look it had.
      if (key !== c.key && !change && fresh && moving && c.key) { c.key = key; c.again = t + 0.09; }
      else if (key !== c.key || change) {
        const f = print(p, r, shoot(x.front, grain(x.front))), back = c.now, facing = !!c.key && c.key.startsWith('back') !== key.startsWith('back'); if (f) { if (change) { c.old = hit!.kind === 'come' ? f : back; c.seenOld = true; } else if (!c.seenOld) c.old = f; c.now = f; }
        if (trip) { c.turns = facing || (hit!.kind === 'come' && hit!.e.t !== 'give' && !key.startsWith('back') && !!c.fromPile); if (hit!.kind === 'come' && c.turns) c.old = print(p, r, shootBack(x.card.owner === house.me)) ?? c.now; }
        c.key = key; if (moving) c.again = t + 0.09;
      }
      const to = placed(el); if (!to) return;
      if (trip) { const m = now(c, t); c.was = hit!.kind === 'come' ? c.was : m; c.to = to; c.moved = t; c.drifts = -9; c.ghost = false; }
      else if (Math.hypot(to.x - c.to.x, to.y - c.to.y) > 0.6 || Math.abs(to.b - c.to.b) > 0.004 || Math.abs(to.r - c.to.r) > 0.004) { const k = 1 - smooth(seg(t, c.drifts, c.drifts + 0.35)), d = c.drift; c.drift = { x: c.aims!.x + d.x * k - to.x, y: c.aims!.y + d.y * k - to.y, b: c.aims!.b + d.b * k - to.b, r: c.aims!.r + d.r * k - to.r }; c.drifts = t; c.aims = to; }
      if (trip) c.aims = { ...to };
    } else if (hit) {
      c.el = null; if (!change) return; c.old = c.now;
      if (trip) { const q = kept(hit.e.snap, c.uid); if (q) { c.was = hit.kind === 'come' ? c.was : now(c, t); c.to = q; c.aims = { ...q }; c.moved = t; c.drifts = -9; c.ghost = false; if (hit.kind === 'come') { const d = find(hit.e.snap, c.uid) ?? undefined, id = hit.e.def ?? d?.def; if (d && id && id !== 'hidden') { c.now = c.old = aside(p, r, house.face(d.def === 'hidden' ? { ...d, def: id } : d)) ?? c.now; c.id = id; } } } }
    } else if (c.el && c.uid > 0) { c.el = null; c.lostAt = t; }
  }
  const now = (c: Cast, t: number): Place => { const k = smooth(seg(t, c.moved, c.moved + 0.5)); return { x: mix(c.was.x, c.to.x, k), y: mix(c.was.y, c.to.y, k), b: mix(c.was.b, c.to.b, k), r: mix(c.was.r, c.to.r, k) }; };

  /** Put a copy back to how it would be without any animation. */
  function fresh(c: Cast, t: number): void {
    const a = (c.aims ??= { ...c.to }), k = 1 - smooth(seg(t, c.drifts, c.drifts + 0.35)), d = c.drift; c.to = k > 0 ? { x: a.x + d.x * k, y: a.y + d.y * k, b: a.b + d.b * k, r: a.r + d.r * k } : { ...a };
    const h = now(c, t); Object.assign(c, { face: c.now, next: undefined, raw: undefined, x: h.x, y: h.y, w: c.bw * h.b, h: c.bh * h.b, rot: h.r, scl: 1, sx: 1, sy: 1, skew: [0, 0], mode: 0, p: 0, q: 0, seed: 0.37, lit: 0, glow: 0, halo: GOOD, tone: null, alpha: 1, shade: 0, at: [0.5, 0.5], bites: undefined, rings: undefined, src: undefined, hx: h.x, hy: h.y, gone: false, free: false, z: c.plate ? 15 : c.el?.closest('.pins') ? 16 : 10 });
  }

  /** Scores and Sketches lean out with the sign they're on. */
  function follow(c: Cast, o: Cast): void { const dx = (c.hx - o.hx) * o.scl, dy = (c.hy - o.hy) * o.scl, ca = Math.cos(o.rot), sa = Math.sin(o.rot); c.x = o.x + dx * ca - dy * sa; c.y = o.y + dx * sa + dy * ca; c.scl *= o.scl; c.rot += o.rot; c.z = o.z + (c.plate ? 0.5 : 0.6); }

  // ---- time ----------------------------------------------------------------------------------------
  function roll(soon = false): void { if (!frame) { if (soon) last = performance.now(); frame = requestAnimationFrame(tick); clearTimeout(guard); guard = window.setTimeout(() => { cancelAnimationFrame(frame); tick(performance.now()); }, 260); } }
  function tick(time: number): void {
    clearTimeout(guard); frame = 0; const p = takeUp(), dt = Math.min(0.3, Math.max(0, (time - last) / 1000)) * house.rate(); last = Math.max(last, time); clock += dt;
    if (!house.root.isConnected || !p) { for (const r of [...runs]) finish(r, p); return; }
    if (seen !== resized) measure(); const queue: { z: number; n: number; draw: () => void }[] = []; let dim = 1, jar: Pt = [0, 0];
    for (const r of [...runs]) {
      const { s } = r; s.t += r.begun ? dt : 0; r.track?.play(s.t, house.rate());
      const due = s.hits.slice(r.next).filter((h) => h.at <= s.t); r.next += due.length;
      for (const h of due) { h.done = true; if (r.mute.has(h) || h.kind === 'call') continue; house.happen(h.e, !!r.track && h.kind !== 'note'); for (const c of r.copies.values()) look(p, r, c, h.c === c ? h : undefined); for (const o of runs) if (o !== r) for (const c of o.copies.values()) look(p, o, c); }
      for (const c of r.copies.values()) if (c.again > 0 && s.t > c.again && c.front && !c.taken) { c.again = -1; const f = print(p, r, shoot(c.front, grain(c.front))); if (f) { if (c.old === c.now) c.old = f; c.now = f; } }
    }
    p.size(across, down, point); p.T = clock;
    [...runs].forEach((r, n) => {
      const { s } = r; r.layers = []; s.W = p.W; s.H = p.H; s.dim = 1; s.jar = [0, 0]; s.extra = []; for (const c of r.copies.values()) fresh(c, s.t); r.act.run(s);
      if (s.sign && !OWN_SIGN.has(r.act)) lean(s, 0, Math.min(1.5, s.free));
      for (const c of r.copies.values()) if (c.on) follow(c, c.on);
      // For the first and the last moment the real card is already, or still, there as well.
      const out = 1 - seg(s.t, s.end - 0.12, s.end);
      for (const c of r.copies.values()) { if (c.ghost) c.gone = true; if (c.taken) { c.alpha *= 1 - seg(clock, c.released, c.released + 0.12); if (c.alpha <= 0) c.gone = true; } else if (c.el) c.alpha *= out; else if (c.uid > 0 && c.lostAt !== undefined) c.alpha *= 1 - seg(s.t, c.lostAt, c.lostAt + 0.3); }
      const draw = (c: Look & { z: number }) => ({ z: c.z, n: -1, draw: () => p.card({ ...c, x: c.x + s.jar[0], y: c.y + s.jar[1] }) });
      queue.push(...[...[...r.copies.values()].filter((c) => !c.gone), ...s.extra.filter((c) => !c.gone).map((c) => ({ ...c, alpha: c.alpha * (c.taken ? 0 : 1) }))].map(draw).map((x) => ({ ...x, z: x.z + n * 0.01 })), ...r.layers); dim = Math.min(dim, mix(1, s.dim, out)); jar = [jar[0] + s.jar[0], jar[1] + s.jar[1]];
      // From here on the copies are what you see.
      for (const c of r.copies.values()) if (c.el && !c.taken && c.hides) { const hide = s.t < s.end - 0.12; if (c.sign !== undefined) c.el.classList.toggle('acted', hide); else c.el.style.opacity = hide ? '0' : ''; }
      r.begun = true;
    });
    if (dim < 0.999) p.fill([0, 0, 0.02], 1 - dim); queue.sort((a, b) => a.z - b.z || a.n - b.n).forEach((x) => x.draw());
    const shake = jar[0] || jar[1] ? `${(jar[0] * point).toFixed(1)}px ${(jar[1] * point).toFixed(1)}px` : ''; if (house.wall.style.translate !== shake) house.wall.style.translate = shake;
    for (const r of [...runs]) { if (r.s.t >= r.s.free) { r.freed?.(); r.freed = null; } if (r.s.t >= r.s.end) finish(r, p); }
    if (runs.size) roll(); else p.cv.hidden = true;
  }
  /** Give everything back: the real cards are there again, and the graphics card forgets the copies. */
  function finish(r: Run, p: Pen | null): void {
    for (const h of r.s.hits.slice(r.next)) if (!h.done && !r.mute.has(h) && h.kind !== 'call' && house.root.isConnected) house.happen(h.e, !!r.track && h.kind !== 'note');
    runs.delete(r); for (const c of r.copies.values()) if (!c.taken) show(c);
    if (p && !p.gone()) { for (const x of r.prints) p.forget(x.t); for (const t of r.rolls.values()) p.forget(t); } r.freed?.(); r.freed = null; if (!runs.size) house.wall.style.translate = '';
  }
  function show(c: Cast): void { if (!c.el) return; if (c.sign !== undefined) c.el.classList.remove('acted'); else { c.el.style.opacity = ''; const { el } = c; requestAnimationFrame(() => { el.style.transition = ''; }); } }
  /** Something else happens to a card now, so the animation that still had it lets go. */
  function release(uid: number | undefined, quick = false): void { if (uid === undefined) return; for (const r of runs) { const c = r.copies.get(uid); if (c && !c.taken) { show(c); c.taken = true; c.released = quick ? -9 : clock; } } }

  return {
    cue, perform, release,
    /** Whether an animation has this card right now, so nothing else should move it. */
    holds: (uid: number) => { for (const r of runs) { const c = r.copies.get(uid); if (c && !c.taken) return true; } return false; },
    /** The table has been drawn anew while animations were still settling. */
    moved(): void { const p = runs.size ? takeUp() : null; if (p) measure(); if (p) for (const r of runs) if (r.begun) for (const c of r.copies.values()) look(p, r, c); },
    /** What an ability leaves of the usual stroke: nothing, the card's own paint, or today's. */
    brush(e: GameEvent, before: State | undefined): string | null | undefined { if (e.t === 'repaint' || e.t === 'distort') return null; const who = actor(e, before); return !who ? undefined : who.act && BY_THEMSELVES.has(who.act) && e.t === 'destroy' ? null : who.c.def; },
    /** One stroke of a card's own paint, without an animation round it. */
    dab(id: string, from: DOMRect, to: DOMRect): boolean {
      const p = takeUp(); if (!p) return false; measure(); p.cv.hidden = false; if (p.cv.parentElement !== house.root) house.root.append(p.cv);
      const r = { copies: new Map(), prints: new Set(), rolls: new Map(), mute: new Set(), next: 0, layers: [], freed: null, over: false, begun: false } as unknown as Run, a = at(from), z = at(to), me = copy(p, 0, id, a, blank(p)); me.ghost = true;
      r.s = scene(p, r, { me, hits: [], near: [], room: [0, 0, 1, 1], bays: [], loose: [], lost: [0, 0], deck: [0, 0] }); r.s.end = 0.92; r.act = { main: '', plan() {}, run: (s) => stroke(s, [a.x, a.y], [z.x, z.y], 0, s.pal(id)) }; runs.add(r); roll(runs.size === 1); return true;
    },
    /** What a card says will happen to others, before it does: who it's about, if that has an animation. */
    foretell(e: GameEvent): Cue | null {
      const c = find(e.snap, e.uid), who = c && FORETOLD[c.def]?.(e.snap, c), act = c && ACTS[CAST[c.def]]; if (!c || !act || !who?.length) return null;
      return { act, name: CAST[c.def], src: c.uid, id: c.def, before: e.snap, parts: who.map((x): Part => ({ e: { ...e, t: 'cost', uid: x.uid, src: c.uid, n: 1 }, kind: 'state', def: x.def, card: x, mute: true })) };
    },
  };
}
export type Troupe = ReturnType<typeof troupe>;
