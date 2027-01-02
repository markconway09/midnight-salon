import { describe, expect, it } from 'vitest';
import { CARDS, COLLECTION } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { ROOM_LIST } from '../src/engine/rooms';
import { board, explain, problems } from '../src/engine/trace';
import { type Card, type Side, DECK_SIZE, other } from '../src/engine/types';
import { playOut } from './play';

// What every On Display card does to another card, written out from the card text and kept apart from cards.ts on purpose.
type Rule = (s: Card, t: Card, g: Game) => number;
const mine: Rule = (s, t) => +(s.owner === t.owner), here: Rule = (s, t) => +(s.room === t.room), printed = (t: Card) => (t.distorts % 2 ? Math.max(0, t.cost + t.costMod) : t.cost);
/** The card whose abilities it has. A dreaming card borrows someone else's. */
const acts = (c: Card) => c.dream || c.def;
const isDisplay = (t: Card) => !t.stone && CARDS[acts(t)].text.includes('**On Display:**');
const NO_ABILITIES = ['wild-strawberries', 'old-shoes', 'lemons-and-rose', 'hanging-quince', 'sunflowers', 'drinking-horn', 'great-bouquet', 'sun-chariot',
  'goose', 'reveller', 'pig', 'skeleton', 'shade', 'cub', 'stroller', 'figs-and-bread', 'roc', 'rubble', 'unsold-canvas', 'lamp-demon', 'wawel-dragon', 'rose'];
const AURAS: Record<string, Rule> = {
  fifer: (s, t, g) => mine(s, t, g) * here(s, t, g) * +(printed(t) === 1),
  lacemaker: (s, t, g) => mine(s, t, g) * here(s, t, g),
  'the-librarian': (s, t, g) => mine(s, t, g) * +isDisplay(t),
  connoisseur: (s, t, g) => 2 * mine(s, t, g) * +(t.home !== t.owner),
  collector: (s, t, g) => 3 * mine(s, t, g) * +(printed(t) >= 5),
  'golden-helmet': (s, t, g) => mine(s, t, g) * (1 - here(s, t, g)),
  'sense-smell': (s, t, g) => -(1 - mine(s, t, g)) * here(s, t, g),
  'general-at-the-pass': (s, t, g) => 3 * mine(s, t, g) * +(t.moves > 0),
  second: (s, t, g) => mine(s, t, g) * t.fights,
  'the-infanta': (s, t, g) => 2 * mine(s, t, g) * +(printed(t) === 1),
  'the-colossus': (s, t, g) => -(1 - mine(s, t, g)) * (1 - here(s, t, g)),
  accolade: (s, t, g) => 3 * mine(s, t, g) * +t.touched,
  liberty: (s, t, g) => 2 * mine(s, t, g) * +(t.stone || NO_ABILITIES.includes(acts(t))),
  'echo-nymph': (s, t, g) => 2 * mine(s, t, g) * +(t.returns > 0),
  'king-of-kings': (s, t, g) => (mine(s, t, g) ? 3 : -1) * +(t.def === 'rubble'),
  ovid: (s, t, g) => 2 * mine(s, t, g) * +(t.repaints > 0),
  picasso: (s, t, g) => 2 * mine(s, t, g) * +(t.distorts > 0),
  'las-meninas': (s, t, g) => mine(s, t, g) * (t.distorts ? 2 : 1),
};
const working = (g: Game, s: Card) => s.revealed && !s.snuffed && !s.stone && !(g.s.rooms[s.room].open && g.s.rooms[s.room].def === 'ruined-gallery');
/** The abilities a card is using: its own, for the Monkey Painter those of every enemy card, and for the Nue those of its owner’s cheap cards beside it. Neither copies the other. */
const APES = ['monkey-painter', 'nue'];
const using = (g: Game, s: Card): string[] => (!working(g, s) ? [] : !APES.includes(acts(s)) ? [acts(s)]
  : (acts(s) === 'nue' ? g.at(s.room, s.owner).filter((x) => x.uid !== s.uid && printed(x) <= 3) : g.table(other(s.owner))).filter((e) => working(g, e) && !APES.includes(acts(e))).map(acts));
/** What one card on the table should be giving another. Every Grand Gallery beside it doubles that. */
function owed(g: Game, s: Card, t: Card): number {
  if (s.uid === t.uid) return 0;
  const twice = g.at(s.room, s.owner).filter((x) => x.uid !== s.uid && using(g, x).includes('grand-gallery')).length;
  return using(g, s).filter((id) => AURAS[id]).reduce((sum, id) => sum + once(g, s, t, id), 0) * 2 ** twice + 0;
}
function once(g: Game, s: Card, t: Card, id: string): number {
  const n = AURAS[id](s, t, g);
  if (n >= 0) return n + 0;
  if (g.s.rooms[t.room].open && g.s.rooms[t.room].def === 'white-church') return 0;
  return CARDS[acts(t)].defiant && !t.stone ? -n : n;
}
const given = (g: Game, s: Card, t: Card) => g.parts(t).filter((p) => typeof p.from !== 'string' && p.from.uid === s.uid).reduce((a, p) => a + p.n, 0);
/** A card Yuki-onna has frozen keeps the Power it had, whatever it’s given meanwhile. */
function checkAll(g: Game, where: string): void {
  const on = g.table();
  for (const s of on) if (AURAS[acts(s)] || APES.includes(acts(s))) for (const t of on) if (s.uid !== t.uid && t.ice === undefined && given(g, s, t) !== owed(g, s, t)) {
    throw new Error(`${where}: ${s.def} gives ${t.def} ${given(g, s, t)}, should be ${owed(g, s, t)}\n${board(g).join('\n')}`);
  }
}

const blank = STARTER_DECKS[3].cards;
function lab(rooms = ['field-of-crows', 'lily-pond', 'mirror-bar']): Game {
  const g = Game.create({ seed: 5, decks: [blank, blank], rooms });
  for (const r of g.s.rooms) r.open = false;
  for (const p of g.s.players) { p.hand = []; p.deck = []; }
  return g;
}
/** Play cards from hand in one hour, in this order. */
function hour(g: Game, ...plays: [Card, number][]): void {
  for (const p of g.s.players) p.candles = 40;
  const of = (side: Side) => plays.filter(([c]) => c.owner === side).map(([c, room]) => ({ type: 'play' as const, uid: c.uid, room }));
  g.resolve([of(0), of(1)]);
}

describe('ongoing effects', () => {
  it('covers every card whose ongoing effect reaches other cards', () => {
    // Put each On Display card among varied neighbours and see which ones reach beyond themselves.
    const reach = Object.values(CARDS).filter((d) => d.display?.power).filter((d) => {
      const g = lab(), s = g.summon(0, d.id, 0)!;
      const others = [g.summon(0, 'milkmaid', 0)!, g.summon(0, 'the-librarian', 1)!, g.summon(0, 'harvest-king', 1)!, g.summon(1, 'milkmaid', 0)!, g.summon(1, 'milkmaid', 1)!, g.summon(0, 'goose', 2)!, g.summon(0, 'rubble', 2)!];
      others[0].moves = 1; others[0].fights = 1; others[0].touched = true; others[0].returns = 1; others[0].distorts = 1; others[0].repaints = 1;
      return others.some((t) => given(g, s, t));
    });
    expect(reach.map((d) => d.id).sort()).toEqual(Object.keys(AURAS).sort());
  });

  it('rebuilds the reported board: Ballet Master 9, Lacemaker 2, Street Urchin 5', () => {
    const g = lab(['unfinished-tower', 'lily-pond', 'mirror-bar']);
    const [boy, urchin, ballet, lace] = ['young-listener', 'street-urchin', 'ballet-master', 'lacemaker'].map((id) => g.give(0, id)!);
    g.buff(ballet, 2);
    hour(g, [boy, 0], [urchin, 0]);
    hour(g, [ballet, 0]);
    hour(g, [lace, 0], [urchin, 0]);
    expect([ballet, lace, urchin].map((c) => g.power(c))).toEqual([9, 2, 5]);
    expect(explain(g, urchin)).toBe(`5 = printed 1, changes +3, lacemaker#${lace.uid} +1`);
  });

  // Each source against each kind of target, arriving in every way a card can arrive.
  const targets = ['milkmaid', 'rubble', 'bookworm', 'saint-florian', 'the-colossus', 'young-hare', 'wounded-angel', 'sunflowers'];
  for (const id of Object.keys(AURAS)) {
    it(`${id} reaches cards however and whenever they arrive`, () => {
      for (const t of targets) for (const side of [0, 1] as Side[]) for (const room of [0, 1]) {
        const start = (src: 'first' | 'later'): [Game, Card, Card] => {
          const g = lab(), a = g.give(0, id)!, b = g.give(side, t)!;
          g.s.first = src === 'first' ? 0 : 1;
          return [g, a, b];
        };
        const ways: Record<string, () => [Game, Card, Card]> = {
          'an hour later': () => { const [g, a, b] = start('first'); hour(g, [a, 0]); hour(g, [b, room]); return [g, a, b]; },
          'an hour earlier': () => { const [g, a, b] = start('first'); hour(g, [b, room]); hour(g, [a, 0]); return [g, a, b]; },
          'same hour, after': () => { const [g, a, b] = start('first'); hour(g, [a, 0], [b, room]); return [g, a, b]; },
          'same hour, before': () => { const [g, a, b] = start('later'); hour(g, [b, room], [a, 0]); return [g, a, b]; },
          'made there': () => { const [g, a] = start('first'); hour(g, [a, 0]); return [g, a, g.summon(side, t, room)!]; },
          'moved there': () => { const [g, a, b] = start('first'); hour(g, [a, 0]); hour(g, [b, 2]); g.move(b, room); return [g, a, b]; },
          'returned and played again': () => { const [g, a, b] = start('first'); hour(g, [a, 0]); hour(g, [b, room]); g.returnToHand(b, -1); hour(g, [b, room]); return [g, a, b]; },
          'source returned and played again': () => { const [g, a, b] = start('first'); hour(g, [a, 0]); hour(g, [b, room]); g.returnToHand(a, -1); hour(g, [a, 0]); return [g, a, b]; },
          'source moved in': () => { const [g, a, b] = start('first'); hour(g, [b, room]); hour(g, [a, 2]); g.move(a, 0); return [g, a, b]; },
          'turned into it': () => { const [g, a] = start('first'); hour(g, [a, 0]); const b = g.summon(side, 'goose', room)!; g.transform(b, t); return [g, a, b]; },
          'stolen': () => { const [g, a, b] = start('first'); hour(g, [a, 0]); hour(g, [b, room]); const thief = g.summon(other(side), 'milkmaid', 2)!; g.steal(b, thief); return [g, a, b]; },
        };
        for (const [how, make] of Object.entries(ways)) {
          const [g, a, b] = make(), where = `${id} and ${t} (side ${side}, room ${room}, ${how})`;
          checkAll(g, where);
          if (a.room < 0 || b.room < 0) continue;
          // Taking the source away removes exactly what it gave.
          const with_ = g.power(b), gave = given(g, a, b);
          a.snuffed = true;
          if (b.def !== 'the-librarian') expect(with_ - g.power(b), where).toBe(gave);
        }
      }
    });
  }

  it('counts the printed Cost, whatever a card was discounted to', () => {
    const g = lab(), infanta = g.summon(0, 'the-infanta', 1)!, collector = g.summon(0, 'collector', 2)!;
    const cheap = g.give(0, 'milkmaid')!, dear = g.give(0, 'harvest-king')!;
    cheap.costMod = -1; dear.costMod = -3;
    hour(g, [cheap, 0], [dear, 0]);
    expect(given(g, infanta, cheap)).toBe(2);
    expect(given(g, collector, dear)).toBe(3);
  });

  it('knows whose deck a card started in after it changes sides', () => {
    const g = lab(['river-bend', 'lily-pond', 'mirror-bar']);
    g.s.rooms[0].open = true;
    const mineOnce = g.summon(0, 'milkmaid', 0)!, con = g.summon(1, 'connoisseur', 1)!;
    mineOnce.home = 0; mineOnce.created = false;
    expect(g.cross(mineOnce)).toBe(true);
    expect(mineOnce.owner).toBe(1);
    expect(given(g, con, mineOnce)).toBe(2);
    g.steal(mineOnce, g.summon(0, 'goose', 0)!);
    const con0 = g.summon(0, 'connoisseur', 1)!;
    expect(given(g, con0, mineOnce)).toBe(0); // back with the player it started with
  });

  // A quarter of the matches each, so every part stays under the limit on a busy computer.
  it.each([0, 1, 2, 3])('holds at every step of matches between random decks, part %i', (part) => {
    const pool = COLLECTION.map((d) => d.id), auras = [...Object.keys(AURAS), ...APES, 'grand-gallery', 'yuki-onna'], views: string[] = [];
    let events = 0, seen = 0;
    for (let seed = 1 + part; seed <= 140; seed += 4) {
      const g0 = Game.create({ seed, decks: [blank, blank] });
      const deck = () => { const some = g0.shuffle(auras).slice(0, 5); return [...some, ...g0.shuffle(pool.filter((x) => !some.includes(x)))].slice(0, DECK_SIZE); };
      const g = Game.create({ seed, decks: [deck(), deck()], rooms: g0.shuffle(ROOM_LIST.map((r) => r.id)).slice(0, 3) }, true);
      playOut(seed, [[], []], 'visitor', { game: g, check: () => {
        for (const e of g.takeEvents()) {
          const x = new Game(e.snap);
          events++;
          checkAll(x, `seed ${seed}, ${e.t}`);
          expect(problems(e.snap, e.t), `seed ${seed}`).toEqual([]);
          for (const side of [0, 1] as Side[]) {
            const v = new Game(x.viewFor(side));
            for (const c of x.table()) { seen++; if (v.power(v.find(c.uid)!) !== x.power(c)) views.push(`seed ${seed} ${e.t} ${c.def}: ${explain(x, c)}, seat ${side} sees ${explain(v, v.find(c.uid)!)}`); }
          }
        }
      } });
    }
    expect(views.slice(0, 5)).toEqual([]);
    expect(events).toBeGreaterThan(750); expect(seen).toBeGreaterThan(5000);
  }, 60_000);
});
