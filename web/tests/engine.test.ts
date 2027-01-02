import { describe, expect, it } from 'vitest';
import { CARDS, COLLECTION } from '../src/engine/cards';
import { ARCHETYPES, MAX_TAGS, SHELVES, standing, STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { ROOM_LIST } from '../src/engine/rooms';
import { DECK_SIZE, HAND_LIMIT, type Card, type Side } from '../src/engine/types';
import { playOut } from './play';

const PLAIN = ['field-of-crows', 'lily-pond', 'quiet-town'];
const blank = STARTER_DECKS[3].cards;
/** A match with dark rooms and empty hands, so each test controls exactly what is on the table. */
function lab(rooms = PLAIN): Game {
  const g = Game.create({ seed: 5, decks: [blank, blank], rooms });
  for (const r of g.s.rooms) r.open = false;
  for (const p of g.s.players) { p.hand = []; p.deck = []; p.candles = 20; }
  return g;
}
const put = (g: Game, side: Side, id: string, room = 0): Card => g.summon(side, id, room)!;
const hold = (g: Game, side: Side, id: string): Card => g.give(side, id)!;
function play(g: Game, side: Side, id: string, room = 0): Card {
  const c = hold(g, side, id);
  g.player(side).candles = 20;
  g.resolve(side === 0 ? [[{ type: 'play', uid: c.uid, room }], []] : [[], [{ type: 'play', uid: c.uid, room }]]);
  return c;
}

describe('collection', () => {
  it('has unique ids and complete text', () => {
    expect(new Set(COLLECTION.map((c) => c.id)).size).toBe(COLLECTION.length);
    for (const c of COLLECTION) { expect(c.text.length).toBeGreaterThan(5); expect(c.tags.length).toBeGreaterThan(0); }
  });
  it('labels every Unveil and On Display ability in the text', () => {
    for (const c of COLLECTION) {
      expect(!!c.unveil, c.id).toBe(c.text.includes('**Unveil:**'));
      expect(!!c.display, c.id).toBe(c.text.includes('**On Display:**'));
      expect(!!(c.hour ?? c.lostHour), c.id).toBe(c.text.includes('**Hour’s end:**'));
      expect(!!c.start, c.id).toBe(c.text.includes('**Hour’s start:**'));
      expect(!!c.touch, c.id).toBe(c.text.includes('**Touch:**'));
      expect(!!c.commission, c.id).toBe(c.text.includes('**Commission:**') && c.text.includes('**Reward:**'));
    }
  });
  it('has legal starter decks', () => {
    for (const d of STARTER_DECKS) {
      expect(new Set(d.cards).size, d.id).toBe(DECK_SIZE);
      for (const id of d.cards) { expect(CARDS[id], `${d.id}: ${id}`).toBeDefined(); expect(CARDS[id].token).toBeFalsy(); }
    }
    expect(new Set(STARTER_DECKS.map((d) => d.id)).size).toBe(STARTER_DECKS.length);
    expect(new Set(STARTER_DECKS.map((d) => d.name)).size).toBe(STARTER_DECKS.length);
  });
  it('fills the bookcase: two or more decks for every archetype, and one place for each', () => {
    expect(SHELVES.slice().sort()).toEqual(Object.keys(ARCHETYPES).sort());
    for (const tag of SHELVES) expect(standing(STARTER_DECKS, tag).length, tag).toBeGreaterThanOrEqual(2);
    for (const d of STARTER_DECKS) {
      expect(d.tags.length, d.id).toBeGreaterThanOrEqual(1);
      expect(d.tags.length, d.id).toBeLessThanOrEqual(MAX_TAGS);
      // A deck belongs to what its cards say it does.
      for (const t of d.tags) expect(d.cards.filter((id) => CARDS[id].tags.includes(t)).length, `${d.id}: ${t}`).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('match flow', () => {
  it('deals three cards plus one draw, and gives one candle in hour 1', () => {
    const g = Game.create({ seed: 1, decks: [blank, blank], rooms: ['chalk-cliffs', 'snowy-pass', 'night-cafe'] });
    expect(g.s.players[0].hand.length).toBe(4);
    expect(g.s.players[0].candles).toBe(1);
    expect(g.s.rooms.map((r) => r.open)).toEqual([true, false, false]);
  });
  it('ends after six hours and doubles the stake', () => {
    const g = lab();
    for (let i = 0; i < 6; i++) g.resolve([[], []]);
    expect(g.s.result).toMatchObject({ winner: null, florins: 0 });
    expect(g.s.stake).toBe(2);
  });
  it('reaches eight florins when both players raise', () => {
    const g = lab();
    put(g, 0, 'red-dragon'); put(g, 0, 'red-dragon', 1);
    g.raise(0); g.raise(1);
    expect(g.raise(0)).toBe(false);
    for (let i = 0; i < 6; i++) g.resolve([[], []]);
    expect(g.s.result).toMatchObject({ winner: 0, florins: 8, reason: 'rooms' });
  });
  it('makes the first raise count at once when it is answered in the same hour', () => {
    const g = lab();
    g.raise(0); expect(g.s.stake).toBe(1);
    expect([g.mayRetreat(0), g.mayRetreat(1)]).toEqual([false, true]);
    g.raise(1); expect(g.s.stake).toBe(2);
    expect([g.mayRetreat(0), g.mayRetreat(1)]).toEqual([true, false]);
    g.resolve([[], []]); expect(g.s.stake).toBe(4);
    expect([g.mayRetreat(0), g.mayRetreat(1)]).toEqual([true, true]);
  });
  it('settles the stake as soon as planning is over, before any card is revealed, and never doubles twice for the last hour', () => {
    const at = (g: Game, t: string) => g.takeEvents().find((x) => x.t === t)!.snap.stake;
    const g = new Game(lab().s, true); g.raise(0); g.takeEvents(); g.resolve([[], []]); expect(at(g, 'lock')).toBe(2);
    while (g.s.hour < 6) g.resolve([[], []]);
    g.takeEvents(); expect(g.s.stake).toBe(2); g.resolve([[], []]); expect(at(g, 'lock')).toBe(4); expect(g.s.stake).toBe(4);
    // Amaterasu adds a seventh hour, so the sixth isn't the last one and doubles nothing.
    const k = lab(); while (k.s.hour < 5) k.resolve([[], []]);
    const c = hold(k, 0, 'amaterasu'); k.resolve([[{ type: 'play', uid: c.uid, room: 0 }], []]); k.resolve([[], []]); expect([k.s.hour, k.s.stake, k.s.result]).toEqual([7, 1, null]); k.resolve([[], []]); expect([k.s.stake, !!k.s.result]).toEqual([2, true]);
  });
  it('costs only the current stake to retreat', () => {
    const g = lab();
    g.raise(1);
    g.retreat(0);
    expect(g.s.result).toEqual({ winner: 1, florins: 1, reason: 'retreat' });
  });
  it('rejects plays that are too expensive or into a full room', () => {
    const g = lab();
    const c = hold(g, 0, 'red-dragon');
    g.player(0).candles = c.cost - 1;
    expect(g.stage(0, { type: 'play', uid: c.uid, room: 0 })).toBe(false);
    g.player(0).candles = c.cost;
    for (let i = 0; i < 4; i++) put(g, 0, 'goose');
    expect(g.stage(0, { type: 'play', uid: c.uid, room: 0 })).toBe(false);
    expect(g.stage(0, { type: 'play', uid: c.uid, room: 1 })).toBe(true);
  });
  it('is deterministic for a given seed', () => {
    const run = () => JSON.stringify(playOut(77, [STARTER_DECKS[0].cards, STARTER_DECKS[5].cards]).s);
    expect(run()).toBe(run());
  });
  it('hides the opponent’s hand, deck, face-down cards and dark rooms', () => {
    const g = Game.create({ seed: 3, decks: [STARTER_DECKS[0].cards, STARTER_DECKS[1].cards] });
    const v = g.viewFor(0);
    expect([...v.players[1].hand, ...v.players[1].deck].every((c) => c.def === 'hidden')).toBe(true);
    expect(v.rooms.slice(1).every((r) => r.def === 'dark')).toBe(true);
    expect(v.players[0].hand.some((c) => c.def === 'hidden')).toBe(false);
  });
});

describe('cards', () => {
  it('destroy: Pomegranate Queen rises with a candle and Smoking Skull grows', () => {
    const g = lab();
    const q = put(g, 0, 'pomegranate-queen'), k = put(g, 0, 'smoking-skull', 1);
    const f = play(g, 0, 'flea-wraith');
    expect(q.room).toBeGreaterThanOrEqual(0); expect(g.player(0).destroyed).toEqual([]); expect(g.raw(q)).toBe(CARDS['pomegranate-queen'].power + 2);
    expect(g.player(0).candles).toBe(g.s.hour + 1);
    // Discarded, she does the same, and the candle comes even when there's no space for her.
    const p = g.give(0, 'pomegranate-queen')!; g.discard(p); expect(p.room).toBeGreaterThanOrEqual(0);
    for (const r of [0, 1, 2]) while (g.hasSpace(r, 0)) put(g, 0, 'milkmaid', r);
    const last = g.give(0, 'pomegranate-queen')!; g.discard(last); expect(g.player(0).discard).toContain(last); g.resolve([[], []]); expect(g.player(0).candles).toBe(g.s.hour + 2);
    expect(g.raw(k)).toBe(CARDS['smoking-skull'].power + 2);
    expect(g.raw(f)).toBe(CARDS['flea-wraith'].power + 4);
  });
  it('discard: Emperor Moth lands and Memento Mori counts it', () => {
    const g = lab();
    const m = put(g, 0, 'memento-mori'), moth = hold(g, 0, 'emperor-moth');
    g.discard(moth);
    expect(moth.room).toBeGreaterThanOrEqual(0);
    expect(g.raw(moth)).toBe(CARDS['emperor-moth'].power + 3);
    expect(g.power(m)).toBe(CARDS['memento-mori'].power + 2);
  });
  it('move: Ferryman fetches Young Hare, and Cloud Dragon gets cheaper', () => {
    const g = lab();
    const h = put(g, 0, 'young-hare'), d = hold(g, 0, 'cloud-dragon');
    play(g, 0, 'ferryman', 1);
    expect(h.room).toBe(1);
    expect(g.raw(h)).toBe(CARDS['young-hare'].power + 2);
    expect(g.costOf(d)).toBe(5);
  });
  it('Knight-Errant can only be moved once', () => {
    const g = lab();
    const k = put(g, 0, 'knight-errant');
    g.resolve([[{ type: 'move', uid: k.uid, room: 1 }], []]);
    expect(k.room).toBe(1);
    g.resolve([[{ type: 'move', uid: k.uid, room: 2 }], []]);
    expect(k.room).toBe(1);
  });
  it('Wounded Angel turns lost Power into gains', () => {
    const g = lab();
    const a = put(g, 0, 'wounded-angel');
    g.buff(a, -3);
    expect(g.raw(a)).toBe(CARDS['wounded-angel'].power + 3);
  });
  it('Priestess doubles only the first Unveil each hour', () => {
    const g = lab();
    put(g, 0, 'priestess-of-fumes');
    const x = hold(g, 0, 'milkmaid'), y = hold(g, 0, 'milkmaid');
    g.player(0).candles = 10;
    g.resolve([[{ type: 'play', uid: x.uid, room: 0 }, { type: 'play', uid: y.uid, room: 0 }], []]);
    expect(g.player(0).stats.unveils).toBe(3);
  });
  it('Vacuum Philosopher silences enemy Unveil abilities', () => {
    const g = lab();
    put(g, 1, 'vacuum-philosopher');
    play(g, 0, 'goose-girl');
    expect(g.table(0).length).toBe(1);
  });
  it('Candle Snuffer puts out On Display abilities', () => {
    const g = lab();
    const h = put(g, 1, 'hooded-friar');
    expect(g.power(h)).toBe(CARDS['hooded-friar'].power + 3);
    play(g, 0, 'candle-snuffer');
    expect(g.power(h)).toBe(CARDS['hooded-friar'].power);
  });
  it('Magic Circle locks the room for exactly one hour', () => {
    const g = lab();
    play(g, 0, 'magic-circle');
    const c = hold(g, 1, 'goose-girl');
    expect(g.whyNotPlay(1, c, 0)).toMatch(/kept out/);
    g.resolve([[], []]);
    expect(g.whyNotPlay(1, c, 0)).toBeNull();
  });
  it('Lute Player returns a card at a discount and The Understudy grows', () => {
    const g = lab();
    const u = put(g, 0, 'understudy');
    play(g, 0, 'lute-player');
    expect(g.player(0).hand).toContain(u);
    expect(g.costOf(u)).toBe(0);
    expect(g.raw(u)).toBe(CARDS.understudy.power + 3);
  });
  it('River Bend sends the next card each player plays there to the other side, once, after its Unveil', () => {
    const g = lab(['river-bend', 'lily-pond', 'field-of-crows']);
    g.s.rooms[0].open = true;
    const old = put(g, 0, 'red-dragon'), a = play(g, 0, 'street-urchin'), b = play(g, 0, 'milkmaid'), e = play(g, 1, 'medusa');
    expect([old.owner, a.owner, b.owner, e.owner]).toEqual([0, 1, 0, 0]);
    expect(g.s.rooms[0].cards[1]).toEqual([a]); expect(a.mod).toBe(1); // it counted the Dragon before it left
  });
  it('River Bend can’t move a card that’s fixed to the wall, or put one where there’s no space', () => {
    const g = lab(['river-bend', 'lily-pond', 'field-of-crows']); g.s.rooms[0].open = true;
    const finch = play(g, 0, 'chained-goldfinch'), next = play(g, 0, 'old-shoes'); expect([finch.owner, next.owner]).toEqual([0, 0]);
    const h = lab(['river-bend', 'lily-pond', 'field-of-crows']); h.s.rooms[0].open = true; for (let i = 0; i < 4; i++) put(h, 1, 'old-shoes');
    const stays = play(h, 0, 'milkmaid'); expect([stays.owner, stays.room]).toEqual([0, 0]);
  });
  it('the Erupting Mountain goes off at the end of hour 3, and only then', () => {
    const g = lab(['erupting-mountain', 'lily-pond', 'field-of-crows']); g.s.rooms[0].open = true;
    const a = put(g, 0, 'red-dragon'), e = put(g, 1, 'medusa');
    while (g.s.hour < 3) { g.resolve([[], []]); expect([a.room, e.room]).toEqual([0, 0]); }
    g.resolve([[], []]); expect([a.room, e.room]).toEqual([-1, -1]);
    const late = put(g, 0, 'red-dragon'); g.resolve([[], []]); g.resolve([[], []]); expect(late.room).toBe(0);
  });
  it('the Last Voyage takes one card from each hand in the whole match', () => {
    const g = lab(['last-voyage', 'lily-pond', 'field-of-crows']); g.s.rooms[0].open = true;
    const lost = () => g.s.players.map((p) => p.stats.discarded);
    for (const s of [0, 1] as Side[]) for (let i = 0; i < 3; i++) g.give(s, 'old-shoes');
    play(g, 0, 'milkmaid'); expect(lost()).toEqual([1, 0]);
    play(g, 0, 'milkmaid'); expect(lost()).toEqual([1, 0]);
    play(g, 1, 'milkmaid'); expect(lost()).toEqual([1, 1]);
  });
});

describe('Touch', () => {
  const touch = (g: Game, side: Side, ...cards: Card[]) => {
    const plan = cards.map((c) => ({ type: 'touch' as const, uid: c.uid }));
    g.resolve(side === 0 ? [plan, []] : [[], plan]);
  };
  it('works once per match, and the Music Master uses one from each other room without spending it', () => {
    const g = lab();
    const s = put(g, 0, 'sleeper');
    touch(g, 0, s);
    expect(g.raw(s)).toBe(10);
    touch(g, 0, s);
    expect(g.raw(s)).toBe(10);
    const fresh = put(g, 0, 'sleeper', 2), beside = put(g, 0, 'sleeper', 1), m = put(g, 0, 'music-master', 1);
    touch(g, 0, m);
    expect([s, fresh, beside].map((c) => g.raw(c))).toEqual([20, 10, 5]); expect(fresh.touched).toBe(false);
    touch(g, 0, fresh);
    expect(g.raw(fresh)).toBe(20);
    // One in each room, however many there are, and two of them don’t set each other off for ever.
    const h = lab(), two = [put(h, 0, 'sleeper'), put(h, 0, 'sleeper')], other = put(h, 0, 'music-master', 2), first = put(h, 0, 'music-master', 1);
    touch(h, 0, first);
    expect(two.map((c) => h.raw(c) / 5).reduce((a, b) => a * b)).toBe(4); expect([first.touched, other.touched]).toEqual([true, false]);
  });
  it('can’t be staged twice in one hour, or by the other player', () => {
    const g = lab();
    const s = put(g, 0, 'sleeper');
    expect(g.stage(1, { type: 'touch', uid: s.uid })).toBe(false);
    expect(g.stage(0, { type: 'touch', uid: s.uid })).toBe(true);
    expect(g.stage(0, { type: 'touch', uid: s.uid })).toBe(false);
  });
  it('happens in the order you chose', () => {
    const g = lab();
    const singer = put(g, 0, 'spanish-singer'), s = put(g, 0, 'sleeper');
    touch(g, 0, singer, s);
    expect(g.raw(s)).toBe(14);
  });
  it('is reset when the card goes back to hand', () => {
    const g = lab();
    const s = put(g, 0, 'sleeper');
    touch(g, 0, s);
    g.returnToHand(s);
    expect(s.touched).toBe(false);
  });
});

describe('order of an hour', () => {
  it('moves cards before revealing any', () => {
    const g = lab();
    const m = put(g, 0, 'pig'), p = put(g, 0, 'reverend-on-ice');
    const c = hold(g, 1, 'hooded-friar');
    g.s.first = 1; g.recording = true;
    g.resolve([[{ type: 'move', uid: p.uid, room: 1 }], [{ type: 'play', uid: c.uid, room: 0 }]]);
    const seen = g.events.map((e) => e.t).filter((t) => t === 'move' || t === 'reveal');
    expect(m.room).toBe(0);
    expect(seen).toEqual(['move', 'reveal']);
  });
  it('ends with rooms, then cards, then Commissions', () => {
    const g = lab(['lily-pond', 'field-of-crows', 'falling-rocket']);
    g.s.rooms[2].open = true;
    put(g, 0, 'sleeper', 2);
    put(g, 1, 'evening-prayer', 1);
    const d = put(g, 0, 'dragon-slayer');
    d.progress = 1;
    g.recording = true;
    g.resolve([[], []]);
    const at = (f: (e: (typeof g.events)[number]) => boolean) => g.events.findIndex(f);
    const room = at((e) => e.t === 'buff' && e.srcRoom === 2), card = at((e) => e.t === 'tick'), job = at((e) => e.t === 'commission');
    expect(room).toBeGreaterThan(-1);
    expect(card).toBeGreaterThan(room);
    expect(job).toBeGreaterThan(card);
  });
  it('holds a finished Commission’s reward until the end of the hour, and loses it with the card', () => {
    const g = lab();
    const f = put(g, 0, 'gleaners');
    g.player(0).deck = [g.make(0, 'sleeper')];
    for (let i = 0; i < 2; i++) g.destroy(put(g, 0, 'hooded-friar'));
    expect(f.progress).toBe(2);
    expect(g.player(0).hand.length).toBe(0);
    g.destroy(f);
    g.resolve([[], []]);
    expect(g.player(0).hand.length).toBe(1);
  });
});

describe('Commissions', () => {
  it('Floor Scrapers pay out once your side is full, and only once', () => {
    const g = lab();
    const f = put(g, 0, 'floor-scrapers');
    play(g, 0, 'hooded-friar', 1);
    expect(f.progress).toBe(1);
    play(g, 0, 'hooded-friar');
    expect(f.progress).toBe(2);
    play(g, 0, 'hooded-friar');
    expect([f.progress, f.done]).toEqual([3, false]);
    play(g, 0, 'hooded-friar');
    expect(f.done).toBe(true);
    expect(g.at(0, 0).map((c) => c.mod)).toEqual([2, 2, 2, 2]);
    g.destroy(g.at(0, 0)[3]); play(g, 0, 'hooded-friar');
    expect(g.raw(f)).toBe(CARDS['floor-scrapers'].power + 2);
    expect(g.player(0).stats.commissions).toBe(1);
  });
  it('Sailing Party needs all three rooms and pays a candle every hour from then on', () => {
    const g = lab();
    const s = put(g, 0, 'sailing-party');
    for (const r of [0, 0, 1]) play(g, 0, 'hooded-friar', r);
    expect(s.progress).toBe(2);
    play(g, 0, 'hooded-friar', 2);
    expect(s.done).toBe(true);
    expect(g.player(0).candles).toBe(g.s.hour + 1); g.resolve([[], []]); expect(g.player(0).candles).toBe(g.s.hour + 1);
  });
  it('Barge Haulers count candles actually spent', () => {
    const g = lab();
    const b = put(g, 0, 'barge-haulers');
    play(g, 0, 'harvest-king', 1);
    expect(b.progress).toBe(5);
  });
  it('Dragon Slayer strikes after winning two hours', () => {
    const g = lab();
    const d = put(g, 0, 'dragon-slayer'), e = put(g, 1, 'golden-helmet');
    g.resolve([[], []]);
    expect(e.room).toBe(0);
    g.resolve([[], []]);
    expect(d.done).toBe(true);
    expect(g.player(1).destroyed).toContain(e);
  });
  it('ignores what your opponent does', () => {
    const g = lab();
    const f = put(g, 0, 'floor-scrapers');
    play(g, 1, 'hooded-friar');
    expect(f.progress).toBe(1); // only themselves
  });
});

describe('Hour’s end', () => {
  it('Evening Bell counts unspent candles', () => {
    const g = lab();
    const b = put(g, 0, 'evening-prayer');
    g.player(0).candles = 2;
    g.resolve([[], []]);
    expect(g.raw(b)).toBe(CARDS['evening-prayer'].power + 2);
  });
  it('events name the card behind each effect', () => {
    const g = lab();
    const x = put(g, 0, 'writing-on-the-wall'), e = put(g, 1, 'red-dragon');
    g.recording = true;
    g.resolve([[], []]);
    expect(g.takeEvents().find((v) => v.t === 'buff')).toMatchObject({ uid: e.uid, src: x.uid, n: -1 });
  });
});

describe('whole matches', () => {
  const check = (g: Game) => {
    const seen = new Set<number>();
    g.s.rooms.forEach((r, i) => ([0, 1] as Side[]).forEach((s) => {
      expect(r.cards[s].length).toBeLessThanOrEqual(4);
      for (const c of r.cards[s]) {
        expect(c.room).toBe(i); expect(c.owner).toBe(s); expect(c.revealed !== c.veiled).toBe(true);
        expect(Number.isFinite(g.power(c))).toBe(true);
        expect(seen.has(c.uid)).toBe(false); seen.add(c.uid);
      }
    }));
    for (const p of g.s.players) {
      expect(p.hand.length).toBeLessThanOrEqual(HAND_LIMIT + p.wide);
      for (const z of [p.hand, p.deck, p.discard, p.destroyed]) for (const c of z) {
        expect(c.room).toBe(-1); expect(seen.has(c.uid)).toBe(false); seen.add(c.uid);
      }
    }
  };
  it('every card and every room survives bot matches with a sound state', () => {
    let seed = 1;
    const ids = COLLECTION.map((c) => c.id);
    for (let k = 0; k < 90; k++) {
      const mix = Game.create({ seed: k, decks: [blank, blank] });
      const a = mix.shuffle(ids).slice(0, 12), b = mix.shuffle(ids).slice(0, 12);
      const rooms = [0, 1, 2].map((i) => ROOM_LIST[(k + i) % ROOM_LIST.length].id);
      const g = playOut(seed++, [a, b], 'visitor', { rooms, check });
      expect(g.s.result).not.toBeNull();
    }
  }, 120_000);
});
