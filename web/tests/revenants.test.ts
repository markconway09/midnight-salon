import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { problems } from '../src/engine/trace';
import { HAND_LIMIT, lastLost, type Card, type Intent, type Side } from '../src/engine/types';

// Burying, exhuming and drinking, the cards that do it, their two rooms, and the four cards that came with them.
const blank = STARTER_DECKS.find((d) => d.id === 'still-lifes')!.cards, QUIET = ['quiet-town', 'field-of-crows', 'lily-pond'];
/** An empty table in hour 3 with every room open, unless you say otherwise. */
function lab(room = 'quiet-town', hour = 3): Game {
  const g = Game.create({ seed: 11, decks: [blank, blank], rooms: [room, ...QUIET.filter((r) => r !== room)].slice(0, 3) });
  g.s.rooms.forEach((r) => { r.open = true; }); g.s.hour = hour;
  for (const p of g.s.players) { p.hand = []; p.deck = []; p.candles = 40; p.purse = 3; }
  return g;
}
const put = (g: Game, side: Side, id: string, room = 0): Card => { const c = g.summon(side, id, room)!; return c; };
/** Cards for a deck, the first one on top. */
const stack = (g: Game, side: Side, ...ids: string[]): Card[] => { const cs = ids.map((id) => g.make(side, id, false)); g.player(side).deck.push(...cs); return cs; };
const bury = (g: Game, side: Side, id: string): Card => { const [c] = stack(g, side, id); g.bury(side, c); return c; };
function hour(g: Game, mine: Intent[] = [], theirs: Intent[] = []): void {
  g.player(0).candles = g.player(1).candles = 40;
  g.resolve([mine, theirs]);
  expect(problems(g.s)).toEqual([]);
}
function play(g: Game, side: Side, id: string, room = 0): Card {
  const c = g.give(side, id)!, plan: Intent[] = [{ type: 'play', uid: c.uid, room }];
  hour(g, side ? [] : plan, side ? plan : []);
  return c;
}
const power = (id: string) => CARDS[id].power, seen = (g: Game) => g.takeEvents().map((e) => e.t);

describe('Bury', () => {
  it('puts the top card of the deck on the lost pile, and counts as a discard', () => {
    const g = lab(); g.recording = true;
    const [a, b, c] = stack(g, 0, 'old-shoes', 'winter-crow', 'lemons-and-rose'), crow = put(g, 0, 'winter-crow'); g.takeEvents();
    play(g, 0, 'nada', 1);
    expect(g.player(0).discard).toEqual([a, b]); expect(g.player(0).hand).toContain(c);
    expect(g.player(0).stats.discarded).toBe(2); expect(g.raw(crow)).toBe(power('winter-crow') + 2);
    const all = seen(g); expect(all.filter((t) => t === 'bury')).toHaveLength(2); expect(all).not.toContain('discard');
  });
  it('sets off whatever happens to a discarded card', () => {
    const g = lab(), [moth] = stack(g, 0, 'emperor-moth'); play(g, 0, 'nada');
    expect(moth.room).toBeGreaterThanOrEqual(0); expect(g.raw(moth)).toBe(power('emperor-moth') + 3);
  });
  it('does nothing with an empty deck', () => { const g = lab(); play(g, 0, 'nada'); play(g, 0, 'ictu-oculi'); expect(g.player(0).discard).toEqual([]); });
  it('In Ictu Oculi takes the highest Cost', () => {
    const g = lab(), cs = stack(g, 0, 'old-shoes', 'great-bouquet', 'drinking-horn', 'lemons-and-rose'); play(g, 0, 'ictu-oculi');
    expect(g.player(0).discard).toEqual([cs[1]]);
  });
});

describe('Exhume', () => {
  it('brings a lost card back to the table with its Power changes, and its Unveil happens again', () => {
    const g = lab(), c = put(g, 0, 'milkmaid'), h = g.give(0, 'old-shoes')!; g.buff(c, 4); g.destroy(c);
    expect(c.room).toBe(-1); expect(g.graves(0)).toEqual([c]);
    expect(g.exhume(c, 1)).toBe(true);
    expect([c.room, c.revealed, g.raw(c)]).toEqual([1, true, power('milkmaid') + 4]); expect(g.raw(h)).toBe(power('old-shoes') + 3); expect(g.graves(0)).toEqual([]);
  });
  it('happens as often as the card is lost, and never to a Sketch', () => {
    const g = lab(), c = bury(g, 0, 'emperor-returns');
    for (let i = 1; i <= 3; i++) { expect(g.exhume(c, 0)).toBe(true); expect(g.raw(c)).toBe(power('emperor-returns') + 6 * i); g.destroy(c); expect(g.graves(0)).toEqual([c]); }
    for (let i = 0; i < 2; i++) { g.exhume(c, 0); play(g, 0, 'premature-burial'); expect(c.room).toBe(0); g.destroy(c); }
    const s = bury(g, 0, 'piece-of-turf'); expect(g.exhume(s, 0)).toBe(false);
  });
  it('is what the Phoenix does, so everything that waits for one hears of it', () => {
    const g = lab(), p = put(g, 0, 'phoenix'), pesta = put(g, 0, 'pesta', 1), foes = [0, 1, 2].map((r) => put(g, 1, 'old-shoes', r)); g.recording = true; g.takeEvents();
    g.destroy(p); expect(p.risen).toBe(true); expect(seen(g)).toContain('exhume'); expect(g.raw(foes[p.room])).toBe(power('old-shoes') - 2); expect(pesta.room).toBe(1);
    const at = g.raw(p); g.destroy(p); expect([p.room >= 0, g.raw(p)]).toEqual([true, at + 3]);
    expect(CARDS.phoenix.text).toContain('**Exhume**');
  });
  it('needs a free space', () => {
    const g = lab(), c = bury(g, 0, 'old-shoes'); for (let i = 0; i < 4; i++) put(g, 0, 'stroller');
    expect(g.exhume(c, 0)).toBe(false); expect(c.risen).toBe(false); expect(g.exhume(c, 1)).toBe(true);
  });
  it('gives a card back the abilities it lost on the table', () => {
    const g = lab(), c = put(g, 0, 'lacemaker'); c.stone = true; c.snuffed = true; g.destroy(c); g.exhume(c, 0);
    expect([c.stone, c.snuffed]).toEqual([false, false]);
  });
  it('isn’t playing the card, so nothing that counts played cards hears of it', () => {
    const g = lab('whitby'), foe = put(g, 1, 'sunflowers'), c = bury(g, 0, 'old-shoes'); g.exhume(c, 0); expect(g.raw(foe)).toBe(power('sunflowers'));
  });
  it('shows on the lost pile which card went last, whichever way it went', () => {
    const g = lab(), a = put(g, 0, 'stroller'), b = bury(g, 0, 'old-shoes'); expect(lastLost(g.s, 0)).toBe(b);
    g.destroy(a); expect(lastLost(g.s, 0)).toBe(a); const c = bury(g, 0, 'lemons-and-rose'); expect(lastLost(g.s, 0)).toBe(c); expect(lastLost(g.s, 1)).toBeUndefined();
    expect(g.graves(0)).toEqual([c, a, b]);
  });
});

describe('Drink', () => {
  it('moves Power from the strongest enemy card in the room to the one that drinks', () => {
    const g = lab(), weak = put(g, 1, 'old-shoes'), strong = put(g, 1, 'sunflowers'), away = put(g, 1, 'great-bouquet', 1), c = play(g, 0, 'love-and-pain');
    expect([g.raw(c), g.raw(strong), g.raw(weak), g.raw(away)]).toEqual([power('love-and-pain') + 3, power('sunflowers') - 3, power('old-shoes'), power('great-bouquet')]);
  });
  it('does nothing without an enemy card, or when that card can’t lose Power', () => {
    const g = lab(); expect(g.raw(play(g, 0, 'love-and-pain'))).toBe(power('love-and-pain'));
    const w = lab('white-church'), foe = put(w, 1, 'sunflowers'), c = play(w, 0, 'love-and-pain'); expect([w.raw(c), w.raw(foe)]).toEqual([power('love-and-pain'), power('sunflowers')]);
  });
  it('can take a card below zero', () => {
    const g = lab(), foe = put(g, 1, 'stroller'), c = put(g, 0, 'stroller'), was = g.raw(foe); g.drink(c, 5); expect([g.raw(foe), g.raw(c)]).toEqual([was - 5, was + 5]);
  });
  it('Lady Lilith makes it 1 more for your other cards, for each of her', () => {
    const g = lab(), foe = put(g, 1, 'great-bouquet'); put(g, 0, 'lady-lilith', 1);
    expect(g.raw(play(g, 0, 'consequences'))).toBe(power('consequences') + 2); expect(g.raw(foe)).toBe(power('great-bouquet') - 2);
    put(g, 0, 'lady-lilith', 1); const b = play(g, 0, 'consequences'); expect(g.raw(b)).toBe(power('consequences') + 3);
    const theirs = put(g, 1, 'stroller', 2); put(g, 0, 'sunflowers', 2); g.drink(theirs, 1); expect(g.raw(theirs)).toBe(power('stroller') + 1);
  });
});

describe('the Revenants', () => {
  it('Koheiji works from the lost pile, and not from the table', () => {
    const g = lab(), foe = put(g, 1, 'great-bouquet'); put(g, 0, 'koheiji'); hour(g); expect(g.raw(foe)).toBe(power('great-bouquet'));
    const b = lab(), them = put(b, 1, 'great-bouquet'), k = bury(b, 0, 'koheiji'); hour(b); expect(b.raw(them)).toBe(power('great-bouquet') - 1); hour(b); expect(b.raw(them)).toBe(power('great-bouquet') - 2);
    b.exhume(k, 1); hour(b); expect(b.raw(them)).toBe(power('great-bouquet') - 2);
  });
  it('the Premature Burial destroys your last card here and brings it straight back', () => {
    const g = lab(), a = play(g, 0, 'emperor-returns'), other = play(g, 0, 'great-bouquet', 1); play(g, 0, 'premature-burial');
    expect([a.room, a.risen, g.raw(a)]).toEqual([0, true, power('emperor-returns') + 6]); expect(other.risen).toBe(false); expect(g.player(0).stats.destroyed).toBe(1);
  });
  it('Pesta weakens the enemy cards where a card comes back', () => {
    const g = lab(), here = put(g, 1, 'sunflowers', 1), there = put(g, 1, 'sunflowers', 2); put(g, 0, 'pesta'); g.exhume(bury(g, 0, 'old-shoes'), 1);
    expect([g.raw(here), g.raw(there)]).toEqual([power('sunflowers') - 2, power('sunflowers')]);
  });
  it('the Dead Man brings back the last card you lost, to his room, when he’s touched', () => {
    const g = lab(), a = bury(g, 0, 'sunflowers'), b = bury(g, 0, 'old-shoes'), m = play(g, 0, 'dead-man', 1);
    expect(CARDS['dead-man'].outlook!(g, m, 1)).toMatchObject({ text: 'Would exhume Old Shoes', good: true });
    hour(g, [{ type: 'touch', uid: m.uid }]); expect([b.room, a.room]).toEqual([1, -1]);
  });
  it('the Emperor is worth more when he returns, once', () => { const g = lab(), c = bury(g, 0, 'emperor-returns'); g.exhume(c, 0); expect(g.raw(c)).toBe(power('emperor-returns') + 6); });
  it('the Pickled Herring only digs if he wins his duel', () => {
    const g = lab(); put(g, 1, 'stroller'); const a = bury(g, 0, 'sunflowers'); bury(g, 0, 'old-shoes'); play(g, 0, 'pickled-herring'); expect(a.room).toBe(0);
    const b = lab(); put(b, 1, 'great-bouquet'); const c = bury(b, 0, 'sunflowers'); play(b, 0, 'pickled-herring'); expect(c.room).toBe(-1);
    const n = lab(), d = bury(n, 0, 'sunflowers'); play(n, 0, 'pickled-herring'); expect(d.room).toBe(-1);
  });
  it('the Skeleton Painter brings a Skeleton and paints it over', () => {
    const g = lab(), p = play(g, 0, 'skeleton-painter'), [c] = g.table(0).filter((x) => x.uid !== p.uid && x.maker === 'skeleton-painter');
    expect(c.repaints).toBeGreaterThanOrEqual(1); expect(CARDS[c.def].cost).toBeGreaterThanOrEqual(CARDS.skeleton.cost + 1); expect(CARDS[c.def].token).toBeFalsy();
    const full = lab(); for (let i = 0; i < 3; i++) put(full, 0, 'old-shoes'); play(full, 0, 'skeleton-painter'); expect(full.table(0)).toHaveLength(4);
  });
  it('Pope Formosus lifts every exhumed card of yours, wherever it is, and no others', () => {
    const g = lab(), c = bury(g, 0, 'old-shoes'), d = put(g, 0, 'stroller', 1), e = bury(g, 1, 'old-shoes'); g.exhume(c, 1); g.exhume(e, 2); put(g, 0, 'pope-formosus');
    expect([g.power(c) - g.raw(c), g.power(d) - g.raw(d), g.power(e) - g.raw(e)]).toEqual([3, 0, 0]);
  });
  it('the Last Judgment brings back everything there’s space for, the newest first', () => {
    const g = lab(), lost = Array.from({ length: 12 }, () => bury(g, 0, 'old-shoes')), j = play(g, 0, 'last-judgment');
    const back = lost.filter((c) => c.room >= 0); expect(back).toHaveLength(11); expect(lost[0].room).toBe(-1); expect(g.table(0)).toContain(j); expect(g.table(0)).toHaveLength(12);
  });
  it('the Gravedigger exhumes any lost card, in his own room, and Alcestis her 3-Cost ones', () => {
    const dug = new Set<string>();
    for (let seed = 1; seed < 30; seed++) { const g = lab(); g.s.rng = seed * 7919; const lost = ['great-bouquet', 'falling-icarus', 'old-shoes'].map((id) => bury(g, 0, id)); play(g, 0, 'gravedigger', 1); const back = lost.filter((c) => c.room >= 0); expect(back.map((c) => [c.room, c.risen])).toEqual([[1, true]]); dug.add(back[0].def); }
    expect(dug.size).toBe(3);
    const g = lab(); bury(g, 0, 'great-bouquet');
    const three = bury(g, 0, 'emperor-returns'); play(g, 0, 'alcestis', 0); expect([three.room, g.raw(three)]).toEqual([0, power('emperor-returns') + 6]);
  });
});

describe('the Sanguine', () => {
  it('Lamia grows whenever a card of yours weakens an enemy one, once for each', () => {
    const g = lab(), l = put(g, 0, 'lamia', 1); put(g, 1, 'sunflowers'); put(g, 1, 'old-shoes'); play(g, 0, 'consequences'); expect(g.raw(l)).toBe(power('lamia') + 1);
    play(g, 0, 'sebastian'); expect(g.raw(l)).toBe(power('lamia') + 3);
    const mine = put(g, 0, 'stroller', 2); g.buff(mine, -1, l); expect(g.raw(l)).toBe(power('lamia') + 3);
  });
  it('the Vampire drinks every hour, and doesn’t survive one without anybody there', () => {
    const g = lab(), foe = put(g, 1, 'great-bouquet'), v = put(g, 0, 'vampire'); hour(g); hour(g); expect([g.raw(v), g.raw(foe)]).toEqual([power('vampire') + 2, power('great-bouquet') - 2]);
    g.destroy(foe); hour(g); expect(g.player(0).destroyed).toContain(v);
  });
  it('Carmilla only drinks when she’s exhumed', () => {
    const g = lab(), foe = put(g, 1, 'great-bouquet'), c = play(g, 0, 'carmilla'); expect(g.raw(c)).toBe(power('carmilla')); g.destroy(c); g.exhume(c, 0);
    expect([g.raw(c), g.raw(foe)]).toEqual([power('carmilla') + 4, power('great-bouquet') - 4]);
  });
  it('Dante and Virgil drink, and make the others drink when they’re exhumed', () => {
    const g = lab(), foe = put(g, 1, 'great-bouquet'), far = put(g, 1, 'great-bouquet', 1), a = put(g, 0, 'stroller', 1), b = put(g, 0, 'stroller', 2), d = bury(g, 0, 'dante-and-virgil'); g.exhume(d, 0);
    expect([g.raw(d), g.raw(a), g.raw(b)]).toEqual([power('dante-and-virgil') + 2, power('stroller') + 1, power('stroller')]); expect([g.raw(foe), g.raw(far)]).toEqual([power('great-bouquet') - 2, power('great-bouquet') - 1]);
  });
  it('the Drowned Man’s Ghost climbs out when the match ends, before the rooms are counted', () => {
    const g = lab('quiet-town', 6); g.recording = true; for (const r of [0, 1, 2]) put(g, 1, 'sunflowers', r);
    const c = bury(g, 0, 'drowned-ghost'); g.takeEvents(); hour(g);
    expect(c.room).toBeGreaterThanOrEqual(0); expect(g.raw(c)).toBe(power('drowned-ghost') + 5); expect(g.s.result).toBeTruthy();
    const all = seen(g); expect(all.indexOf('exhume')).toBeGreaterThan(0); expect(all.indexOf('exhume')).toBeLessThan(all.indexOf('end'));
    const early = lab('quiet-town', 4), e = bury(early, 0, 'drowned-ghost'); hour(early); expect(e.room).toBe(-1);
  });
  it('the Voivode counts all the Power your cards have taken, however they did it', () => {
    const g = lab(); put(g, 1, 'great-bouquet'); play(g, 0, 'consequences'); play(g, 0, 'philtre-maker'); expect(g.player(0).stats.drained).toBe(4);
    expect(g.raw(play(g, 0, 'voivode', 1))).toBe(power('voivode') + 4); expect(g.player(1).stats.drained).toBe(0);
  });
});

describe('the two rooms', () => {
  it('the Old Cemetery gives each player their first lost card back, and no more', () => {
    const g = lab('old-cemetery'), a = bury(g, 0, 'old-shoes'), b = bury(g, 0, 'old-shoes'), c = bury(g, 1, 'old-shoes'), d = put(g, 1, 'stroller', 1); g.destroy(d);
    expect([a.room, b.room, c.room, d.room]).toEqual([0, -1, 0, -1]);
  });
  it('the Old Cemetery doesn’t also bring back what the first card destroys on its way in', () => {
    const g = lab('old-cemetery'), shoes = put(g, 0, 'old-shoes', 0), first = bury(g, 0, 'polyphemus');
    expect([first.room, shoes.room]).toEqual([0, -1]); expect(g.player(0).destroyed).toContain(shoes);
  });
  it('the Old Cemetery and the Premature Burial don’t bring back the same card twice', () => {
    const g = lab('old-cemetery'), a = play(g, 0, 'emperor-returns'); play(g, 0, 'premature-burial'); expect([a.room, g.raw(a)]).toEqual([0, power('emperor-returns') + 6]); expect(g.table(0)).toHaveLength(1);
  });
  it('a card drinks when you play it in Whitby, and a Sketch doesn’t', () => {
    const g = lab('whitby'), foe = put(g, 1, 'great-bouquet'), c = play(g, 0, 'old-shoes'); expect([g.raw(c), g.raw(foe)]).toEqual([power('old-shoes') + 1, power('great-bouquet') - 1]);
    const was = g.raw(foe); play(g, 0, 'premature-burial'); expect(g.raw(foe)).toBe(was);
  });
});

describe('four more', () => {
  it('Man with a Medal gets +2 for each time either of you has raised', () => {
    const g = lab(), c = put(g, 0, 'medal-man'); expect(g.power(c)).toBe(power('medal-man')); g.raise(1); expect(g.power(c)).toBe(power('medal-man') + 2); g.raise(0); expect(g.power(c)).toBe(power('medal-man') + 4);
  });
  it('Saraswati makes space for three more cards, for as long as she’s there', () => {
    const g = lab(); expect(g.holds(0)).toBe(HAND_LIMIT); const s = put(g, 0, 'saraswati'); expect(g.holds(0)).toBe(HAND_LIMIT + 3); expect(g.holds(1)).toBe(HAND_LIMIT);
    for (let i = 0; i < 12; i++) g.give(0, 'old-shoes'); expect(g.player(0).hand).toHaveLength(HAND_LIMIT + 3);
    // Nothing is thrown away when she goes. There's just no space for more.
    g.destroy(s); expect(g.player(0).hand).toHaveLength(HAND_LIMIT + 3); expect(g.give(0, 'old-shoes')).toBeUndefined();
  });
  it('the Sleeping Giant loses 5 for each enemy card beside him', () => {
    const g = lab(), c = put(g, 0, 'sleeping-giant'); expect(g.power(c)).toBe(30); put(g, 1, 'stroller'); expect(g.power(c)).toBe(25); put(g, 1, 'stroller', 1); put(g, 0, 'stroller'); expect(g.power(c)).toBe(25);
  });
  it('the Queen of the Night destroys herself at 10, and only the first time', () => {
    const g = lab('quiet-town', 1), c = put(g, 0, 'queen-of-the-night'); g.buff(c, 8); hour(g); expect(g.player(0).destroyed).toContain(c); expect(g.raw(c)).toBe(10);
    expect(g.exhume(c, 1)).toBe(true); hour(g); expect([c.room, g.raw(c)]).toEqual([1, 12]); hour(g); expect([c.room, g.raw(c)]).toEqual([1, 14]);
  });
});

describe('what the other side may know', () => {
  it('sees a buried card, but not what’s left in the deck', () => {
    const g = lab(); stack(g, 0, 'old-shoes', 'sunflowers', 'great-bouquet'); play(g, 0, 'nada');
    const v = g.viewFor(1).players[0]; expect(v.discard.map((c) => c.def)).toEqual(['old-shoes', 'sunflowers']); expect(v.hand.concat(v.deck).every((c) => c.def === 'hidden')).toBe(true);
  });
});
