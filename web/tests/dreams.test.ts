import { describe, expect, it } from 'vitest';
import { ARCANA, CARDS, COLLECTION, PAINTINGS, saying } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { Game } from '../src/engine/game';
import { problems } from '../src/engine/trace';
import type { Card, Intent, Side } from '../src/engine/types';
import { playOut } from './play';

const blank = STARTER_DECKS[3].cards, QUIET = ['quiet-town', 'field-of-crows', 'lily-pond'];
/** Only the rooms named are open, so each test controls exactly what is on the table. */
function lab(...open: string[]): Game {
  const g = Game.create({ seed: 7, decks: [blank, blank], rooms: [...open, ...QUIET].slice(0, 3) });
  g.s.rooms.forEach((r, i) => { r.open = i < open.length; });
  g.s.hour = 3;
  for (const p of g.s.players) { p.hand = []; p.deck = []; p.candles = 20; p.purse = 3; }
  return g;
}
const put = (g: Game, side: Side, id: string, room = 0): Card => g.summon(side, id, room)!;
/** Play cards in this order, in one hour. */
function play(g: Game, side: Side, ...cards: [string | Card, number?][]): Card[] {
  const cs = cards.map(([x]) => (typeof x === 'string' ? g.give(side, x)! : x));
  const plan: Intent[] = cs.map((c, i) => ({ type: 'play', uid: c.uid, room: cards[i][1] ?? 0 }));
  g.player(side).candles = 40;
  g.resolve(side === 0 ? [plan, []] : [[], plan]);
  expect(problems(g.s)).toEqual([]);
  return cs;
}

describe('A card that becomes another one', () => {
  it('keeps the Power it gained or lost', () => {
    for (const n of [5, -2]) {
      const g = lab(), egg = put(g, 0, 'rocs-egg'); g.buff(egg, n);
      play(g, 0, ['drinking-horn', 1]);
      expect([egg.def, egg.base, g.raw(egg)]).toEqual(['roc', 10, 10 + n]);
    }
  });
  it('keeps Power it was set to, when it’s repainted too', () => {
    const g = lab(), a = put(g, 0, 'goose-girl'), up = 6 - g.raw(a); g.setPower(a, 6);
    expect(g.raw(a)).toBe(6);
    g.repaint(a); expect(g.raw(a)).toBe(CARDS[a.def].power + up);
    g.transform(a, 'roc'); expect(g.raw(a)).toBe(10 + up);
  });
  it('keeps it in the Masked Ball', () => {
    const g = lab('masked-ball'), c = g.give(0, 'lemons-and-rose')!; g.buff(c, 4);
    play(g, 0, [c]);
    expect(c.def).not.toBe('lemons-and-rose');
    expect(g.raw(c)).toBeGreaterThanOrEqual(CARDS[c.def].power + 4 - 1);
    expect(c.mod).toBeGreaterThanOrEqual(3);
  });
  it('starts afresh as a Pig', () => {
    const g = lab(), e = put(g, 1, 'hanging-quince'); g.buff(e, 6);
    play(g, 0, ['sorceress']);
    expect([e.def, g.raw(e)]).toEqual(['pig', 3]);
  });
  it('the Masked Lady keeps all her own Power', () => {
    const g = lab(), m = g.give(0, 'masked-lady')!; g.buff(m, 3); const own = g.raw(m);
    play(g, 0, ['night-watch', 1]); play(g, 0, [m]);
    expect([m.def, g.raw(m)]).toEqual(['night-watch', own]);
  });
});

describe('Silence', () => {
  it('takes the abilities of the next card only, before any of them happen', () => {
    const g = lab();
    const [, foul, next] = play(g, 0, ['silence'], ['falling-icarus'], ['bubble-blower', 1]);
    expect([foul.stone, next.stone]).toEqual([true, false]);
    expect(g.player(0).stats.discarded).toBe(0);
    expect(g.raw(next)).toBe(CARDS['bubble-blower'].power - 1);
  });
  it('waits for a later hour, and isn’t spent on a Sketch', () => {
    const g = lab(), [s] = play(g, 0, ['silence']);
    expect(s.mark).toBe(1);
    play(g, 0, ['piece-of-turf', 1]); expect(s.mark).toBe(1);
    const [m] = play(g, 0, ['minotaur']);
    expect([m.stone, s.mark, s.room]).toEqual([true, 0, 0]);
  });
  it('says so before you play the card, whether it’s waiting or planned first', () => {
    const g = lab(), s = g.give(0, 'silence')!, a = g.give(0, 'minotaur')!, b = g.give(0, 'milkmaid')!;
    const warned = (c: Card) => g.clashes(c, 1).some((x) => x.what === 'stone' && x.by === s.uid);
    expect(warned(a)).toBe(false);
    g.stage(0, { type: 'play', uid: s.uid, room: 0 }); expect([warned(a), warned(b)]).toEqual([true, true]);
    g.stage(0, { type: 'play', uid: a.uid, room: 1 }); expect([warned(a), warned(b)]).toEqual([true, false]);
    const h = lab(), t = put(h, 0, 'silence'); h.trigger(t);
    expect(h.clashes(h.give(0, 'fifer')!, 0).map((x) => x.what)).toEqual(['stone']);
    expect(h.clashes(h.give(0, 'wild-strawberries')!, 0)).toEqual([]);
  });
  it('does nothing where Unveils don’t work', () => {
    const g = lab(), pump = put(g, 1, 'vacuum-philosopher');
    const [, m] = play(g, 0, ['silence'], ['minotaur', 1]);
    expect([pump.room, m.stone]).toEqual([0, false]);
  });
});

describe('Night and Sleep', () => {
  it('gives each card in hand the abilities of another that costs the same', () => {
    const g = lab(), hand = ['milkmaid', 'cardsharp', 'hydra', 'piece-of-turf'].map((id) => g.give(0, id)!);
    play(g, 0, ['night-and-sleep']);
    for (const c of hand.slice(0, 3)) {
      const d = g.def(c), from = CARDS[c.dream];
      expect(from.cost).toBe(CARDS[c.def].cost);
      expect([d.id, d.name, d.power, d.text]).toEqual([c.def, CARDS[c.def].name, CARDS[c.def].power, from.text]);
      expect([d.unveil, d.display, d.hour]).toEqual([from.unveil, from.display, from.hour]);
    }
    expect(hand[3].dream).toBe('');
  });
  it('makes borrowed abilities really work, also the ones other rules look for by name', () => {
    const g = lab(), c = g.give(0, 'drinking-horn')!; c.dream = 'gate-angel';
    play(g, 0, [c]);
    expect(g.whyNotPlay(1, g.give(1, 'milkmaid')!, 0)).toContain('Gate Angel');
    const h = lab(), n = h.give(0, 'drinking-horn')!; n.dream = 'night-watch';
    play(h, 0, [n]); expect(h.guarded(0)).toBe(true);
    // Two that repeat Touch abilities don’t set each other off for ever.
    const t = lab(), a = put(t, 0, 'galatea'), b = put(t, 0, 'castaway'); b.dream = 'galatea';
    t.resolve([[{ type: 'touch', uid: a.uid }], []]); expect(a.touched).toBe(true);
    const u = lab(), x = put(u, 0, 'castaway'), y = put(u, 0, 'street-urchin'); x.dream = 'anatomist';
    play(u, 0, ['anatomist']); expect([x.room, y.room]).toEqual([0, -1]);
  });
  it('a card wakes up when it becomes another one, but copies dream on', () => {
    const g = lab(), c = g.give(0, 'milkmaid')!; c.dream = 'fifer';
    expect(g.copyOf(c, 0).dream).toBe('fifer');
    g.repaint(c); expect(c.dream).toBe('');
  });
  it('never picks a card with no abilities', () => {
    for (let k = 0; k < 40; k++) { const g = lab(); g.s.rng = k * 991; const c = g.give(0, 'milkmaid')!; expect(g.dream(c)).toBe(true); expect(CARDS[c.dream].plain).toBe(false); }
  });
});

describe('The Card Reader', () => {
  /** A reader on the table whose Unveil has just read this card. */
  const reader = (g: Game, omen: string, room = 2) => { const r = put(g, 0, 'card-reader', room); r.omens = omen; g.trigger(r); return r; };
  it('shows a new tarot card every hour in hand, never the same twice in a match', () => {
    const g = lab(), c = g.give(0, 'card-reader')!, seen = [c.omens.split(' ')[0]];
    for (let k = 0; k < 3; k++) { g.resolve([[], []]); seen.push(c.omens.split(' ')[0]); }
    expect(new Set(seen).size).toBe(seen.length);
    expect(saying(c).text).toContain(ARCANA[c.omens.split(' ')[0]].name);
    expect(g.viewFor(1).players[0].hand[0].omens).toBe('');
  });
  it('comes true once, for the next card that isn’t a Sketch', () => {
    const g = lab(), r = reader(g, 'strength');
    play(g, 0, ['piece-of-turf']); expect(r.mark).toBe(1);
    const [a, b] = play(g, 0, ['lemons-and-rose'], ['old-shoes']);
    expect([g.raw(a) - CARDS[a.def].power, g.raw(b) - CARDS[b.def].power, r.mark]).toEqual([4, 0, 2]);
  });
  it('keeps the card it showed when it was played', () => {
    const g = lab(), r = g.give(0, 'card-reader')!; const omen = r.omens;
    play(g, 0, [r]); g.resolve([[], []]); expect(r.omens).toBe(omen);
  });
  const after = (omen: string, id: string, prepare?: (g: Game) => void) => { const g = lab(); prepare?.(g); reader(g, omen); return { g, c: play(g, 0, [id])[0] }; };
  it('The Magician', () => { const { g, c } = after('magician', 'laughing-cavalier'); expect(g.player(0).stats.unveils).toBe(3); expect(c.room).toBe(0); });
  it('gives Power before the Unveil, and does everything else after it', () => {
    // The Cavalier only gains Power if you're winning his room when he's turned over, and here that takes the promise.
    const won = (omen: string) => { const { g, c } = after(omen, 'laughing-cavalier', (x) => { const e = put(x, 1, 'old-shoes'); e.base = CARDS['laughing-cavalier'].power + 1; }); return g.raw(c) - CARDS['laughing-cavalier'].power; };
    expect(won('strength')).toBe(8); expect(won('chariot')).toBe(7); expect(won('moon')).toBe(0);
    const g = lab(), boy = put(g, 0, 'young-listener', 1); const e = put(g, 1, 'old-shoes'); e.base = CARDS['laughing-cavalier'].power + 1; g.resolve([[{ type: 'touch', uid: boy.uid }], []]);
    const [c] = play(g, 0, ['laughing-cavalier']); expect(g.raw(c)).toBe(CARDS['laughing-cavalier'].power + 3 + 4);
  });
  it('The Chariot', () => { const { g, c } = after('chariot', 'old-shoes'); expect(c.room).not.toBe(0); expect(g.raw(c)).toBe(CARDS['old-shoes'].power + 3); });
  it('Justice', () => { let e!: Card; const { g } = after('justice', 'old-shoes', (x) => { e = put(x, 1, 'hanging-quince'); }); expect(g.raw(e)).toBe(CARDS['hanging-quince'].power - 4); });
  it('The Wheel of Fortune', () => { const { g, c } = after('wheel', 'old-shoes'); expect([c.cost, c.repaints, g.player(0).stats.repaints]).toEqual([2, 1, 1]); });
  it('The Hanged Man', () => { const { g, c } = after('hanged', 'drinking-horn'); expect(g.player(0).hand).toContain(c); expect(g.costOf(c)).toBe(3); });
  it('Death', () => { const { g, c } = after('death', 'old-shoes'); expect(g.player(0).destroyed).toContain(c); expect(g.player(0).purse).toBe(g.s.hour + 3); });
  it('The Moon', () => { const { g, c } = after('moon', 'old-shoes'); expect(g.player(0).hand.map((x) => x.def)).toContain(c.def); });
  it('reads as an Unveil: it can be stopped, doubled and repeated, and it counts as one', () => {
    const stopped = lab('abbey-in-the-oaks', 'quiet-town'); const [r, a] = play(stopped, 0, ['card-reader'], ['old-shoes', 1]);
    expect([r.mark, stopped.player(0).vows, stopped.raw(a)]).toEqual([0, [], CARDS['old-shoes'].power]);
    const g = lab('quiet-town', 'field-of-crows'); put(g, 0, 'priestess-of-fumes'); const c = g.give(0, 'card-reader')!; c.omens = 'strength';
    const [, b] = play(g, 0, [c], ['old-shoes', 1]); expect(g.raw(b)).toBe(CARDS['old-shoes'].power + 8); expect(g.player(0).stats.unveils).toBe(2);
    const h = lab(); reader(h, 'strength'); play(h, 0, ['old-shoes']);
    const [gazer, d] = play(h, 0, ['crystal-gazer'], ['lemons-and-rose']); expect(h.raw(gazer)).toBe(CARDS['crystal-gazer'].power); expect(h.raw(d)).toBe(CARDS['lemons-and-rose'].power + 4);
    expect(CARDS['card-reader'].text).toContain('**Unveil:**'); expect(saying(reader(h, 'moon')).text).toMatch(/^\*\*Unveil:\*\* The Moon\./);
  });
  it('comes true from the lost pile when the next card destroys her', () => {
    const g = lab(), r = reader(g, 'strength', 0), [lion] = play(g, 0, ['hungry-lion']);
    expect(g.player(0).destroyed).toContain(r); expect(g.raw(lion)).toBe(CARDS['hungry-lion'].power + CARDS['card-reader'].power + 4);
    expect(g.player(0).vows).toEqual([]);
  });
  it('and when she was destroyed, taken back or painted over long before', () => {
    for (const lose of [(g: Game, r: Card) => g.destroy(r), (g: Game, r: Card) => g.returnToHand(r), (g: Game, r: Card) => g.repaint(r)]) {
      const g = lab(), r = reader(g, 'strength', 0); expect(lose(g, r)).toBe(true); g.resolve([[], []]);
      const [c] = play(g, 0, ['old-shoes']); expect(g.raw(c)).toBe(CARDS['old-shoes'].power + 4);
    }
  });
  it('The Magician still works on a card that is gone by the time its Unveil has finished', () => {
    const g = lab(), c = g.give(0, 'mad-meg')!; reader(g, 'magician'); g.player(1).stats.destroyed = 1;
    const seen = g.trigger.bind(g); let first = true;
    g.trigger = (x, late) => { seen(x, late); if (x === c && first) { first = false; g.destroy(c); } };
    play(g, 0, [c]); expect(g.player(0).destroyed).toContain(c); expect(g.raw(c)).toBe(CARDS['mad-meg'].power + 2 + 4);
  });
  it('and so do the other promises to your next card', () => {
    const g = lab(), boy = put(g, 0, 'young-listener'); g.resolve([[{ type: 'touch', uid: boy.uid }], []]);
    const [lion] = play(g, 0, ['hungry-lion']); expect(boy.room).toBe(-1); expect(g.raw(lion)).toBe(CARDS['hungry-lion'].power + CARDS['young-listener'].power + 3);
    const h = lab(), [s] = play(h, 0, ['silence']); h.destroy(s); const [m] = play(h, 0, ['medusa']); expect(m.stone).toBe(true);
  });
  it('every tarot card has been tried', () => { expect(Object.keys(ARCANA).sort()).toEqual(['chariot', 'death', 'hanged', 'justice', 'magician', 'moon', 'strength', 'wheel']); });
});

it('whole matches full of dreams, tarot and silence stay sound', () => {
  const costs = [1, 1, 2, 2, 3, 3, 4, 5, 6];
  for (let k = 0; k < 40; k++) {
    const pool = (n: number) => PAINTINGS.filter((c) => c.cost === n && !['card-reader', 'silence', 'night-and-sleep'].includes(c.id));
    const deck = (salt: number) => [...new Set(['card-reader', 'silence', 'night-and-sleep', ...costs.map((n, i) => pool(n)[(k * 7 + i * 13 + salt) % pool(n).length].id), ...COLLECTION.slice(k, k + 20).map((c) => c.id)])].slice(0, 12);
    const g = playOut(500 + k, [deck(0), deck(5)]);
    expect(problems(g.s)).toEqual([]);
    expect(g.s.result).not.toBeNull();
  }
}, 60_000);

describe('a card brought by another card', () => {
  /** The Urchin comes back in room 1, beside the Old Shoes. */
  const dig = (...rooms: string[]) => { const g = lab(...rooms), c = g.make(0, 'street-urchin', false); put(g, 0, 'old-shoes', 1); g.player(0).destroyed.push(c); g.exhume(c, 1); return c; };
  it('uses its Unveil, unless the room stops it', () => {
    expect(dig('quiet-town', 'field-of-crows').mod).toBe(1);
    expect(dig('quiet-town', 'abbey-in-the-oaks').mod).toBe(0);
  });
  it('doesn’t set off the ability that brought it again', () => {
    const g = lab('quiet-town', 'field-of-crows', 'lily-pond'); play(g, 0, ['twin-ladies']);
    expect(g.table(0).filter((c) => c.def === 'twin-ladies').length).toBe(2);
  });
  it('also when a room brings it', () => {
    const g = lab('mirror-bar'); g.s.hour = 5; put(g, 0, 'hunt-hounds'); g.resolve([[], []]);
    expect(g.table(0).filter((c) => c.def === 'hunt-hounds').length).toBe(2);
    expect(g.player(0).hand.map((c) => [c.def, g.raw(c)])).toEqual([['wild-hunt', 2]]);
  });
});

describe('cards that discard and destroy on purpose', () => {
  it('discard', () => {
    const g = lab('quiet-town'), p = g.player(0);
    g.give(0, 'milkmaid'); play(g, 0, ['broken-pitcher']);
    expect(p.discard.map((c) => c.def)).toEqual(['milkmaid']);
    g.give(0, 'old-shoes'); g.give(0, 'red-dragon'); play(g, 0, ['ragpicker']);
    expect(p.discard.at(-1)!.def).toBe('old-shoes');
    expect(p.hand.map((c) => c.cost).sort()).toEqual([CARDS['old-shoes'].cost + 1, CARDS['red-dragon'].cost]);
    const m = put(g, 0, 'miser'), n = p.hand.length; g.resolve([[{ type: 'touch', uid: m.uid }], []]);
    expect(p.hand.length).toBe(n - 1);
  });
  it('destroy', () => {
    const g = lab('quiet-town', 'field-of-crows'), p = g.player(0), held = g.give(0, 'red-dragon')!;
    put(g, 0, 'old-shoes'); play(g, 0, ['vulcan']); expect([p.destroyed.length, held.mod]).toEqual([1, 1]);
    const [lion] = play(g, 0, ['hungry-lion']); expect(g.raw(lion)).toBe(CARDS['hungry-lion'].power + CARDS.vulcan.power);
    put(g, 0, 'old-shoes', 1); const was = g.table(0).length; play(g, 0, ['reaper']); expect([p.stats.destroyed, g.table(0).length, p.candles]).toEqual([2, was, g.s.hour + 2]);
    g.destroy(g.table(0)[0]); g.destroy(g.table(0)[0]); g.s.hour = 3; play(g, 0, ['reaper']); expect([p.stats.destroyed, p.candles]).toEqual([4, g.s.hour + 3]);
  });
});
