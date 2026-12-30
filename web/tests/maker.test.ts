import { afterEach, describe, expect, it } from 'vitest';
import { CARDS } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { ROOMS } from '../src/engine/rooms';
import type { Card, Intent, Side } from '../src/engine/types';
import { type Look, worn } from '../src/ui/looks';
import { playOut } from './play';

let looks: Record<string, Look> = {};
const lookOf = (id: string, c: Card) => worn(looks, id, c);
afterEach(() => { looks = {}; });

const blank = STARTER_DECKS[3].cards;
function lab(...open: string[]): Game {
  const g = Game.create({ seed: 7, decks: [blank, blank], rooms: [...open, 'quiet-town', 'quiet-town', 'quiet-town'].slice(0, 3) });
  g.s.rooms.forEach((r, i) => { r.open = i < Math.max(1, open.length); });
  g.s.hour = 3;
  for (const p of g.s.players) { p.hand = []; p.deck = []; }
  return g;
}
const put = (g: Game, side: Side, id: string, room = 0): Card => g.summon(side, id, room)!;
function play(g: Game, side: Side, id: string | Card, room = 0): Card {
  const c = typeof id === 'string' ? g.give(side, id)! : id, plan: Intent[] = [{ type: 'play', uid: c.uid, room }];
  g.player(side).candles = 20; g.resolve(side ? [[], plan] : [plan, []]);
  return c;
}
const all = (g: Game, id: string) => [...g.table(), ...g.s.players.flatMap((p) => [...p.hand, ...p.deck])].filter((c) => c.def === id);

describe('what made a card', () => {
  it('is empty for the cards in your deck, and for one that only changed hands', () => {
    const g = Game.create({ seed: 3, decks: [blank, blank] });
    for (const p of g.s.players) for (const c of [...p.hand, ...p.deck]) expect(c.maker).toBe('');
    const mine = g.s.players[0].hand[0]; g.own(mine, 1); expect(mine.created).toBe(true); expect(mine.maker).toBe('');
  });
  it('names the card, on the table, in the hand and in a deck', () => {
    const g = lab(); g.s.hour = 1;
    play(g, 0, 'goose-girl'); expect(all(g, 'goose').map((c) => c.maker)).toEqual(['goose-girl']);
    play(g, 0, 'hunt-hounds'); expect(all(g, 'wild-hunt').map((c) => c.maker)).toEqual(['hunt-hounds']);
    play(g, 0, 'erlking', 1); expect(all(g, 'wild-hunt').map((c) => c.maker).sort()).toEqual(['erlking', 'hunt-hounds']);
    play(g, 1, 'stonebreaker'); expect(all(g, 'rubble').every((c) => c.maker === 'stonebreaker')).toBe(true);
    play(g, 1, 'owl-crone'); expect(all(g, 'hex')).toMatchObject([{ owner: 0, maker: 'owl-crone', wears: '' }]);
  });
  it('names the room, and the card that brings others along', () => {
    const g = lab('copyists-room'), c = play(g, 0, 'milkmaid');
    expect(g.player(0).hand.find((x) => x.def === 'milkmaid')!.maker).toBe('room.copyists-room'); expect(c.maker).toBe('');
    const bringer = Object.values(CARDS).find((d) => d.brings)!, deck = [bringer.id, ...blank.filter((id) => id !== bringer.id)].slice(0, 12);
    const m = Game.create({ seed: 3, decks: [deck, blank] }), made = [...m.player(0).hand, ...m.player(0).deck].filter((x) => x.created);
    expect(made).toHaveLength(bringer.brings!.length); for (const x of made) expect(x.maker).toBe(bringer.id);
  });
  it('names what painted a card over or turned it into another', () => {
    const g = lab(), a = put(g, 0, 'milkmaid'); put(g, 0, 'puck');
    g.resolve([[], []]); expect(a.def).not.toBe('milkmaid'); expect(a.maker).toBe('puck');
    const e = lab(), egg = put(e, 0, 'rocs-egg'); play(e, 0, 'olympian', 1);
    expect(egg.def).toBe('roc'); expect(egg.maker).toBe('rocs-egg');
  });
  it('is always known, and always a card or a room, in whole matches', () => {
    let made = 0;
    for (const [i, id] of ['forgers', 'pentimento', 'wild-hunt', 'sketchbook', 'rubble', 'nest', 'workshop', 'caprichos'].entries()) {
      playOut(70 + i, [STARTER_DECKS.find((d) => d.id === id)!.cards, STARTER_DECKS[(i * 7) % STARTER_DECKS.length].cards], 'visitor', { check: (g) => {
        for (const c of [...g.table(), ...g.s.players.flatMap((p) => [...p.hand, ...p.deck, ...p.discard, ...p.destroyed, ...p.banished])]) {
          if (c.home !== null) continue;
          made++; expect(c.maker, c.def).not.toBe(''); expect(!!(c.maker.startsWith('room.') ? ROOMS[c.maker.slice(5)] : CARDS[c.maker]), c.maker).toBe(true);
        }
      } });
    }
    expect(made).toBeGreaterThan(50);
  }, 20_000);
  it('isn’t told about a card you can’t see', () => {
    const g = lab(); play(g, 0, 'hunt-hounds');
    expect(g.player(0).hand[0].maker).toBe('hunt-hounds'); expect(g.viewFor(1).players[0].hand[0]).toMatchObject({ def: 'hidden', maker: '', wears: '' });
  });
});

describe('the look of a card you made', () => {
  it('is its maker’s, down the whole line', () => {
    const g = lab();
    play(g, 0, 'goose-girl'); const [goose] = all(g, 'goose');
    expect(lookOf('goose', goose)).toEqual({});
    looks = { 'goose-girl': { border: 'serpent', effect: 'petals' } };
    expect(lookOf('goose', goose)).toEqual({ border: 'serpent', effect: 'petals' });
    // A copy by the Copyist looks like the Copyist, and so does what the copy makes. Until the Copyist has a look, it looks like the original.
    const copy = lab(); play(copy, 0, 'goose-girl'); copy.destroy(all(copy, 'goose')[0]); play(copy, 0, 'copyist');
    const [again] = copy.player(0).hand; expect(again).toMatchObject({ def: 'goose-girl', maker: 'copyist' });
    expect(lookOf('goose-girl', again).border).toBe('serpent');
    play(copy, 0, again, 1); const [second] = all(copy, 'goose');
    expect(second.maker).toBe('goose-girl'); expect(lookOf('goose', second).border).toBe('serpent');
    looks.copyist = { border: 'dragon' };
    expect(lookOf('goose-girl', again)).toEqual({ border: 'dragon' }); expect(lookOf('goose', second)).toEqual({ border: 'dragon' });
  });
  it('is its own when a room, or the other player’s card, made it', () => {
    looks = { milkmaid: { border: 'gilt' }, 'owl-crone': { border: 'dragon' } };
    const g = lab('copyists-room'); play(g, 0, 'milkmaid');
    const copy = g.player(0).hand.find((x) => x.def === 'milkmaid')!; expect(lookOf('milkmaid', copy)).toEqual({ border: 'gilt' });
    play(g, 1, 'owl-crone'); const [hex] = all(g, 'hex'); expect(lookOf('hex', hex)).toEqual({});
  });
  it('doesn’t go along to the other side', () => {
    const g = lab(); play(g, 0, 'goose-girl'); const [goose] = all(g, 'goose');
    expect(goose.wears).toBe('goose-girl'); g.cross(goose); expect(goose.owner).toBe(1); expect(goose.wears).toBe(''); expect(goose.maker).toBe('goose-girl');
  });
});
