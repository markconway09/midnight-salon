import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { type Bought, buyLook, CHOICES, isOpen, isPaid, keepWorn, LEVELS, levelOf, type Look, MOVING_COST, opens, practise, tidy, type Wins } from '../src/ui/looks';

const deck = STARTER_DECKS[0].cards, ui = (path: string) => existsSync(new URL(`../public/ui/${path}.webp`, import.meta.url));

describe('mastery', () => {
  it('counts a win for every card in the deck, once each', () => {
    const wins: Wins = { [deck[0]]: 2 };
    const up = practise(wins, true, [...deck, deck[0]]);
    expect(wins[deck[0]]).toBe(3); expect(wins[deck[1]]).toBe(1);
    expect(up).toContainEqual({ id: deck[0], level: 2 }); expect(up).toHaveLength(deck.length);
    expect(practise(wins, true, deck)).toEqual([]); // 4 and 2 points are between levels
  });
  it('never counts cards made during a match', () => { const wins: Wins = {}; expect(practise(wins, true, ['goose', 'nobody'], ['goose'], ['nobody'])).toEqual([]); expect(wins).toEqual({}); });
  it('reaches each level at its number of wins', () => {
    LEVELS.forEach((l, i) => { expect(levelOf(l.at)).toBe(i); if (i) expect(levelOf(l.at - 1)).toBe(i - 1); });
    expect(levelOf(undefined)).toBe(0);
  });
  it('opens black and white before the shining gold border, which comes last', () => {
    const bw = CHOICES.filter.find((c) => c.id === 'bw')!, gold = CHOICES.border.find((c) => c.id === 'shining')!;
    expect(isOpen(bw, 5)).toBe(false); expect(isOpen(bw, 6)).toBe(true);
    expect(isOpen(gold, 14)).toBe(false); expect(isOpen(gold, 15)).toBe(true);
    expect(gold.level).toBe(LEVELS.length - 1);
    LEVELS.slice(1).forEach((l, i) => expect(opens(i + 1).length, l.name).toBeGreaterThan(0));
  });
  it('keeps gold, the moving borders and varnish for 15 wins, and the old last rewards for 10', () => {
    const last = [...CHOICES.border, ...CHOICES.effect, ...CHOICES.filter, ...CHOICES.finish].filter((c) => c.level === 5).map((c) => c.id).sort();
    expect(last).toEqual(['cosmos', 'dragon', 'fire', 'ripple', 'serpent', 'shining', 'varnish']); expect(opens(5)).toHaveLength(last.length);
    for (const id of ['rocket', 'florins']) expect(CHOICES.effect.find((c) => c.id === id)!.level).toBe(4);
    expect(isOpen(CHOICES.finish[0], 14)).toBe(false); expect(isOpen(CHOICES.finish[0], 15)).toBe(true);
  });
  it('opens nothing before the first win, and the plain frames with it', () => {
    const all = [...CHOICES.border, ...CHOICES.effect, ...CHOICES.filter, ...CHOICES.finish];
    expect(all.some((c) => isOpen(c, 0))).toBe(false); expect(all.filter((c) => isOpen(c, 1)).map((c) => c.id)).toEqual(['silver', 'ebony', 'rose', 'verdigris', 'lapis', 'gilt']);
  });
  it('counts a win twice for a card that’s on show in your museum', () => {
    const wins: Wins = { [deck[0]]: 1 }, up = practise(wins, true, deck, [deck[0], deck[1], 'nobody']);
    expect(wins[deck[0]]).toBe(3); expect(wins[deck[1]]).toBe(2); expect(wins[deck[2]]).toBe(1); expect('nobody' in wins).toBe(false);
    expect(up).toContainEqual({ id: deck[0], level: 2 });
  });
  it('gives a card that’s on show a point without a win, and the rest of the deck nothing', () => {
    const wins: Wins = { [deck[1]]: 4 };
    expect(practise(wins, false, deck, [deck[0]])).toEqual([{ id: deck[0], level: 1 }]); expect(wins).toEqual({ [deck[0]]: 1, [deck[1]]: 4 });
    expect(practise(wins, false, deck)).toEqual([]); expect(wins).toEqual({ [deck[0]]: 1, [deck[1]]: 4 });
  });
  it('gives a painting that leaves your museum a point, won or not', () => {
    const other = Object.keys(CARDS).find((id) => !CARDS[id].token && !deck.includes(id))!;
    for (const won of [true, false]) { const wins: Wins = {}; practise(wins, won, deck, [], [other]); expect(wins[other]).toBe(1); }
  });
});

describe('looks', () => {
  it('have a picture for every border and effect', () => {
    const moving = ['cosmos', 'dragon', 'fire', 'ripple', 'serpent'];
    for (const c of CHOICES.border) if (!moving.includes(c.id)) expect(ui(`rim/${c.id}`) && ui(`swatches/${c.id}`), c.id).toBe(true);
    // The moving ones are drawn from pieces, and each needs all of its own.
    const drawn = readFileSync(new URL('../src/ui/live.ts', import.meta.url), 'utf8'), pieces = readdirSync(new URL('../public/ui/live/', import.meta.url)).map((f) => f.replace('.webp', ''));
    for (const id of moving) { expect(CHOICES.border.some((c) => c.id === id), id).toBe(true); expect(drawn.match(/LIVE = \[.*?\]/)![0], id).toContain(`'${id}'`); }
    for (const p of ['cosmos', 'cosmos-stars', 'dragon-body', 'dragon-claw', 'dragon-head', 'fire', 'fire-sparks', 'ripple', 'serpent-body', 'serpent-head']) { expect(pieces, p).toContain(p); expect(drawn, p).toContain(`'${p}'`); }
    for (const c of CHOICES.effect) expect(ui(`motes/${c.id}`) && ui(`swatches/${c.id}`), c.id).toBe(true);
  });
  it('cost florins when they move, card by card, once the card is good enough', () => {
    const of = (id: string) => CHOICES.border.find((c) => c.id === id)!, fire = of('fire'), wins: Wins = { milkmaid: 15, saturn: 14, magpie: 15 }, bought: Bought = {};
    const all = [...CHOICES.border, ...CHOICES.effect, ...CHOICES.filter, ...CHOICES.finish];
    expect(all.filter((c) => c.price).map((c) => [c.id, c.price]).sort()).toEqual(['cosmos', 'dragon', 'fire', 'ripple', 'serpent'].map((id) => [id, MOVING_COST])); expect(MOVING_COST).toBe(20);
    expect(isPaid(of('shining'), 'milkmaid', bought), 'gold is free').toBe(true); expect(buyLook(of('shining'), 'milkmaid', wins, bought, 99)).toBe(0);
    expect(buyLook(fire, 'saturn', wins, bought, 99), 'not open yet').toBe(0); expect(buyLook(fire, 'milkmaid', wins, bought, 19), 'too dear').toBe(0); expect(bought).toEqual({});
    expect(buyLook(fire, 'milkmaid', wins, bought, 20)).toBe(20); expect(buyLook(fire, 'milkmaid', wins, bought, 99), 'already yours').toBe(0); expect(bought).toEqual({ milkmaid: ['fire'] });
    expect(isPaid(fire, 'milkmaid', bought)).toBe(true); expect(isPaid(fire, 'magpie', bought), 'only for that card').toBe(false); expect(isPaid(of('dragon'), 'milkmaid', bought)).toBe(false);
  });
  it('keep a moving border from before they had a price, and drop one that nobody paid for', () => {
    const looks: Record<string, Look> = { milkmaid: { border: 'dragon', effect: 'snow' }, saturn: { border: 'silver' }, magpie: { border: 'cosmos' } }, wins: Wins = { milkmaid: 20, saturn: 3, magpie: 2 }, bought = keepWorn(looks, wins);
    expect(bought).toEqual({ milkmaid: ['dragon'] }); tidy(looks, wins, { ...bought, nobody: ['fire'] }); expect(looks).toEqual({ milkmaid: { border: 'dragon', effect: 'snow' }, saturn: { border: 'silver' } });
    const odd: Bought = { milkmaid: ['gone', 'dragon'], nobody: ['fire'], saturn: ['gone'] }; tidy(looks, wins, odd); expect(odd).toEqual({ milkmaid: ['dragon'] });
  });
  it('leave an effect its own colours under a filter', () => {
    const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8').replace(/\/\*.*?\*\//gs, '');
    for (const f of CHOICES.filter) expect(css.split('}').map((x) => x.split('{')[0].trim()).filter((x) => x.startsWith(`.t-${f.id} >`)), f.id).toEqual([`.t-${f.id} > img:first-child`]);
  });
  it('are never handed to the stylesheet by a path that stops working once the game is built', () => {
    const dir = new URL('../src/ui/', import.meta.url);
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts'))) expect(readFileSync(new URL(f, dir), 'utf8'), f).not.toMatch(/--[\w-]+:\s*url\(['"]?\./);
  });
  it('drop what no longer exists from a save', () => {
    const looks: Record<string, Look> = { [deck[0]]: { border: 'silver', filter: 'gone' }, [deck[1]]: { backdrop: 'rocket' } as Look, nobody: { border: 'silver' } }, wins: Wins = { [deck[0]]: 2, nobody: 5 };
    tidy(looks, wins);
    expect(looks).toEqual({ [deck[0]]: { border: 'silver' } }); expect(wins).toEqual({ [deck[0]]: 2 });
    expect(CARDS[deck[0]]).toBeTruthy();
  });
});
