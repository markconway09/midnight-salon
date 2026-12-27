import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decide } from '../src/engine/bot';
import { CARDS, COLLECTION, STRAYS } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { ROOM_LIST, ROOMS } from '../src/engine/rooms';
import { problems } from '../src/engine/trace';
import { type Card, HOURS, type Intent, type Side } from '../src/engine/types';
import { playOut } from './play';

// The Animal tag, and the four rooms that came with it: the First Garden, two that copy, and the one that ends the match early.
const blank = STARTER_DECKS.find((d) => d.id === 'still-lifes')!.cards, QUIET = ['quiet-town', 'field-of-crows', 'lily-pond'];
function lab(room = 'quiet-town', hour = 3): Game {
  const g = Game.create({ seed: 11, decks: [blank, blank], rooms: [room, ...QUIET.filter((r) => r !== room)].slice(0, 3) });
  g.s.rooms.forEach((r) => { r.open = true; }); g.s.hour = hour;
  for (const p of g.s.players) { p.hand = []; p.deck = []; p.candles = 40; p.purse = 3; }
  return g;
}
const put = (g: Game, side: Side, id: string, room = 0): Card => g.summon(side, id, room)!;
function play(g: Game, side: Side, id: string, room = 0): Card {
  const c = g.give(side, id)!, plan: Intent[] = [{ type: 'play', uid: c.uid, room }]; g.player(side).candles = 40;
  g.resolve([side ? [] : plan, side ? plan : []]); expect(problems(g.s)).toEqual([]); return c;
}

describe('the Animal tag', () => {
  it('is on paintings with an animal, and on the ones that other cards bring', () => {
    const all = Object.values(CARDS).filter((c) => c.animal);
    for (const id of ['black-cat', 'rhinoceros', 'threatened-swan', 'goose', 'pig', 'wild-hunt', 'phoenix']) expect(CARDS[id].animal, id).toBe(true);
    for (const id of ['milkmaid', 'minotaur', 'sphinx', 'centaur-forge']) expect(CARDS[id].animal, id).toBeFalsy();
    expect(all.some((c) => c.token)).toBe(true); for (const c of all) expect(existsSync(`public/art/${c.id}.webp`), c.id).toBe(true);
    expect(STRAYS.filter((c) => c.animal).length).toBeGreaterThan(40);
  });
});

describe('the First Garden', () => {
  it('has a random animal for each side when it opens', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed < 60; seed++) {
      const g = lab(), came: [Side, string][] = [], own = g.arrive.bind(g); let inside = false; g.s.rng = seed * 7919;
      // What an animal's own Unveil brings along doesn't count.
      g.arrive = (side, what, room, as) => { if (inside) return own(side, what, room, as); expect(room).toBe(0); came.push([side, what as string]); inside = true; const c = own(side, what, room, as); inside = false; return c; };
      ROOMS['first-garden'].onOpen!(g, 0);
      expect(came.map(([side]) => side)).toEqual([0, 1]); for (const [, id] of came) { expect(CARDS[id].animal, id).toBe(true); seen.add(id); }
      expect(problems(g.s)).toEqual([]);
    }
    expect(seen.size).toBeGreaterThan(25);
  });
});

describe('rooms that copy', () => {
  it('The Copyists’ Room copies every card you play there into your hand', () => {
    const g = lab('copyists-room'), a = put(g, 0, 'milkmaid'); expect(g.player(0).hand).toEqual([]);
    const c = play(g, 0, 'rhinoceros'); play(g, 0, 'piece-of-turf'); play(g, 1, 'fifer'); play(g, 0, 'lacemaker', 1);
    expect(g.player(0).hand.map((x) => x.def)).toEqual(['rhinoceros', 'piece-of-turf']); expect(g.player(1).hand.map((x) => x.def)).toEqual(['fifer']); expect([a.room, c.room]).toEqual([0, 0]);
  });
  it('The Plaster Casts sends a copy to another room, where its Unveil happens', () => {
    const g = lab('plaster-casts'), c = play(g, 0, 'lamp-keeper'), [copy] = g.table(0).filter((x) => x !== c);
    expect([c.room, copy.def, copy.maker, copy.created]).toEqual([0, 'lamp-keeper', 'room.plaster-casts', true]); expect(copy.room).toBeGreaterThan(0); expect(g.player(0).stats.unveils).toBe(2); expect(g.player(0).purse).toBe(g.s.hour + 2);
    play(g, 0, 'piece-of-turf'); play(g, 0, 'milkmaid', 1); expect(g.table(0).filter((x) => x.def === 'milkmaid')).toHaveLength(1);
    // The copy keeps what the card had gained, and stays away if there's no space.
    const d = g.give(1, 'rhinoceros')!; g.buff(d, 3); g.player(1).candles = 40; g.resolve([[], [{ type: 'play', uid: d.uid, room: 0 }]]); expect(g.table(1).map((x) => g.raw(x))).toEqual([CARDS.rhinoceros.power + 3, CARDS.rhinoceros.power + 3]);
    const f = lab('plaster-casts'); for (const r of [1, 2]) while (f.hasSpace(r, 0)) put(f, 0, 'stroller', r); play(f, 0, 'milkmaid'); expect(f.table(0).filter((x) => x.def === 'milkmaid')).toHaveLength(1);
  });
});

describe('The Last Supper', () => {
  it('ends the match after hour 5, and everything that waits for the last hour happens then', () => {
    expect(ROOMS['last-supper'].ends).toBe(5);
    const g = lab('last-supper', 3); expect(g.dawn).toBe(5); play(g, 0, 'sower', 1); play(g, 1, 'velata', 1); expect(g.s.hour).toBe(5);
    expect(g.player(0).candles).toBe(5 + CARDS.sower.power); expect(g.player(0).finale).toBe(2);
    const c = play(g, 1, 'milkmaid', 1); expect(c.revealed, 'the veil lifts at the end').toBe(true); expect(g.s.result).not.toBeNull(); expect(g.s.hour).toBe(5);
  });
  it('is a normal match again if the room makes way for another one, without a second helping of candles', () => {
    const g = lab('last-supper', 4); play(g, 0, 'sower', 1); expect(g.player(0).candles).toBe(7); g.s.rooms[0].def = 'quiet-town'; expect(g.dawn).toBe(HOURS);
    g.resolve([[], []]); expect(g.s.result).toBeNull(); expect([g.s.hour, g.player(0).candles]).toEqual([6, 6]); g.resolve([[], []]); expect(g.s.result).not.toBeNull();
  });
  it('doesn’t count before it opens, and never turns up when it’s too late', () => {
    const g = lab('last-supper'); g.s.rooms[0].open = false; expect(g.dawn).toBe(HOURS);
    for (const hour of [5, 6]) for (let seed = 1; seed < 150; seed++) { const h = lab('quiet-town', hour); h.s.rng = seed * 7919; h.redecorate(0); expect(h.s.rooms[0].def).not.toBe('last-supper'); }
  });
  it('is something bots know about', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const g = playOut(seed, [STARTER_DECKS[seed].cards, STARTER_DECKS[seed + 9].cards], 'critic', { rooms: ['quiet-town', 'last-supper', 'field-of-crows'], check: (x) => expect(problems(x.s)).toEqual([]) }); expect(g.s.hour).toBe(5);
    }
    // In the last hour they play for the rooms, whatever its number is.
    const g = lab('last-supper', 5); for (const id of ['red-dragon', 'milkmaid']) g.give(0, id); expect(decide(g.viewFor(0), 0, 'critic', 3).intents.length).toBeGreaterThan(0);
  });
});

it('whole matches in the new rooms stay sound', () => {
  const rooms = ['first-garden', 'copyists-room', 'plaster-casts', 'last-supper']; expect(ROOM_LIST.filter((r) => rooms.includes(r.id))).toHaveLength(4); expect(COLLECTION.length).toBeGreaterThan(300);
  for (let i = 0; i < 36; i++) playOut(900 + i, [STARTER_DECKS[(i * 7) % STARTER_DECKS.length].cards, STARTER_DECKS[(i * 11 + 3) % STARTER_DECKS.length].cards], 'visitor', { rooms: [0, 1, 2].map((k) => rooms[(i + k) % 4]), check: (g) => expect(problems(g.s)).toEqual([]) });
}, 20_000);
