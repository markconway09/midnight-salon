import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CARDS, PAINTINGS } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';
import { type Bought, buyLook, CHOICES, isOpen, isPaid, isUnique, keepOpened, kinds, keepWorn, LEVELS, levelOf, type Look, MENDS, MOVING_COST, type Opened, openLooks, opens, practise, SKETCHES, STILL_COST, tidy, TRIO, wardrobe, type Wins } from '../src/ui/looks';

/** The borders that reach behind the card. Two of them don't move. */
const STILL = ['bones', 'fuji'], REACHING = ['aurora', 'foxfires', 'garland', 'great-wave', 'rain-cloud', 'starry', 'wings'], MOVING = ['dragon', 'fire', 'ripple', 'serpent'];
const deck = STARTER_DECKS[0].cards, ui = (path: string) => existsSync(new URL(`../public/ui/${path}.webp`, import.meta.url));

describe('mastery', () => {
  it('counts a win for every card in the deck, once each', () => {
    const wins: Wins = { [deck[0]]: 2 };
    const up = practise(wins, true, [...deck, deck[0]]);
    expect(wins[deck[0]]).toBe(3); expect(wins[deck[1]]).toBe(1);
    expect(up).toContainEqual({ id: deck[0], level: 2 }); expect(up).toHaveLength(deck.length);
    expect(practise(wins, true, deck)).toEqual([]); // 4 and 2 points are between levels
  });
  it('never counts cards made during a match', () => { const wins: Wins = {}; expect(practise(wins, true, ['goose', 'nobody'])).toEqual([]); expect(wins).toEqual({}); });
  it('reaches each level at its number of wins', () => {
    LEVELS.forEach((l, i) => { expect(levelOf(l.at)).toBe(i); if (i) expect(levelOf(l.at - 1)).toBe(i - 1); });
    expect(levelOf(undefined)).toBe(0);
  });
  it('opens the shining gold border last', () => {
    const gold = CHOICES.border.find((c) => c.id === 'shining')!; expect(isOpen(gold, 14)).toBe(false); expect(isOpen(gold, 15)).toBe(true); expect(gold.level).toBe(LEVELS.length - 1);
    LEVELS.slice(1).forEach((l, i) => expect(opens(i + 1).length, l.name).toBeGreaterThan(0));
    const last = [...CHOICES.border, ...CHOICES.effect].filter((c) => c.level === 5).map((c) => c.id).sort(); expect(last).toEqual(['shining', 'feathers', ...STILL, ...REACHING, ...MOVING].sort()); expect(opens(5)).toHaveLength(last.length);
    for (const id of ['rocket', 'florins']) expect(CHOICES.effect.find((c) => c.id === id)!.level).toBe(4);
    for (const id of ['slim-gilt', 'slim-silver', 'slim-ebony']) { const slim = CHOICES.border.find((c) => c.id === id)!; expect(slim.level, id).toBe(2); expect(slim.price, id).toBeUndefined(); }
  });
  it('opens filters and finishes with restorations only, one each, in one order', () => {
    expect(MENDS.map((x) => x.choice.id)).toEqual(['sepia', 'bw', 'cracks', 'moonlit', 'ultraviolet', 'xray', 'varnish', 'gold']); expect(MENDS.map((x) => x.choice.mend)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    const opened: Opened = {}; openLooks(opened, 'milkmaid', 2); openLooks(opened, 'milkmaid', 3); expect(opened).toEqual({ milkmaid: ['sepia', 'bw', 'cracks'] });
    const bw = CHOICES.filter.find((c) => c.id === 'bw')!; expect(isOpen(bw, 99)).toBe(false); expect(isOpen(bw, 0, opened.milkmaid)).toBe(true);
  });
  it('opens the ones of a Sketch with mastery, because nobody sells it', () => {
    const sketch = Object.values(CARDS).find((c) => c.sketch && !c.token)!.id, all = [...wardrobe('filter', sketch), ...wardrobe('finish', sketch)];
    expect([0, 1, 3, 6, 10, 15].map((n) => all.filter((c) => isOpen(c, n)).length)).toEqual([0, 0, 2, 4, 6, 8]); expect(wardrobe('filter', 'milkmaid')).toBe(CHOICES.filter);
  });
  it('opens the unique look with a unique painting, or for a Sketch with three that share its archetypes', () => {
    const [plate] = CHOICES.plate; expect(isOpen(plate, 99)).toBe(false); expect(isOpen(plate, 0, ['unique'])).toBe(true); expect(isUnique('milkmaid', ['milkmaid'])).toBe(true); expect(isUnique('milkmaid', ['magpie'])).toBe(false);
    for (const id of SKETCHES) {
      const [mine, others] = [true, false].map((yes) => PAINTINGS.filter((p) => p.tags.some((x) => kinds(id).includes(x)) === yes).map((p) => p.id)); expect(mine.length, id).toBeGreaterThanOrEqual(TRIO);
      expect(isUnique(id, mine.slice(0, TRIO)), id).toBe(true); expect(isUnique(id, [...mine.slice(0, TRIO - 1), ...others]), id).toBe(false);
    }
    const looks: Record<string, Look> = { milkmaid: { plate: 'unique' }, magpie: { plate: 'unique' } }; tidy(looks, {}, {}, {}, ['magpie']); expect(looks).toEqual({ magpie: { plate: 'unique' } });
  });
  it('keeps the filters and the varnish mastery had opened before', () => { expect(keepOpened({ milkmaid: 15, saturn: 6, magpie: 1 })).toEqual({ milkmaid: ['sepia', 'bw', 'moonlit', 'varnish'], saturn: ['sepia', 'bw'] }); });
  it('opens nothing before the first win, and the plain frames with it', () => {
    const all = [...CHOICES.border, ...CHOICES.effect, ...CHOICES.filter, ...CHOICES.finish];
    expect(all.some((c) => isOpen(c, 0))).toBe(false); expect(all.filter((c) => isOpen(c, 1)).map((c) => c.id)).toEqual(['silver', 'ebony', 'rose', 'verdigris', 'lapis', 'gilt']);
  });
  it('counts double in the Carpet Bazaar, and nothing without a win', () => { const wins: Wins = {}; practise(wins, true, deck, 2); expect(wins[deck[0]]).toBe(2); expect(practise(wins, false, deck)).toEqual([]); expect(wins[deck[0]]).toBe(2); });
});

describe('looks', () => {
  it('have a picture for every border and effect', () => {
    const moving = MOVING;
    for (const c of CHOICES.border) if (![...moving, ...STILL, ...REACHING].includes(c.id)) expect(ui(`rim/${c.id}`) && ui(`swatches/${c.id}`), c.id).toBe(true);
    // The moving ones are drawn from pieces, and each needs all of its own.
    const drawn = readFileSync(new URL('../src/ui/live.ts', import.meta.url), 'utf8'), pieces = readdirSync(new URL('../public/ui/live/', import.meta.url)).map((f) => f.replace('.webp', ''));
    for (const id of moving) { expect(CHOICES.border.some((c) => c.id === id), id).toBe(true); expect(drawn.match(/LIVE = \[.*?\]/)![0], id).toContain(`'${id}'`); }
    for (const p of ['cosmos', 'cosmos-stars', 'dragon-body', 'dragon-claw', 'dragon-head', 'fire', 'fire-sparks', 'ripple', 'serpent-body', 'serpent-head']) { expect(pieces, p).toContain(p); expect(drawn, p).toContain(`'${p}'`); }
    // The ones that reach behind the card have a folder of their own.
    const deep = readFileSync(new URL('../src/ui/deep.ts', import.meta.url), 'utf8');
    for (const id of [...STILL, ...REACHING]) expect(deep.match(/DEEP = \[.*?\]/)![0], id).toContain(`'${id}'`);
    for (const f of readdirSync(new URL('../public/ui/deep/', import.meta.url)).map((x) => x.replace('.webp', ''))) expect(deep.includes(`'${f}'`) || /^(flame|fox)-/.test(f), f).toBe(true);
    expect(ui('finish/cracks')).toBe(true);
    for (const c of CHOICES.effect) expect(ui(`motes/${c.id}`) && ui(`swatches/${c.id}`), c.id).toBe(true);
  });
  it('cost florins at the last level, more when they move, card by card, once the card is good enough', () => {
    const of = (id: string) => CHOICES.border.find((c) => c.id === id)!, fire = of('fire'), wins: Wins = { milkmaid: 15, saturn: 14, magpie: 15 }, bought: Bought = {};
    const all = [...CHOICES.border, ...CHOICES.effect, ...CHOICES.filter, ...CHOICES.finish];
    expect(all.filter((c) => c.price).map((c) => [c.id, c.price]).sort()).toEqual([...STILL.map((id) => [id, STILL_COST]), ...[...MOVING, ...REACHING].map((id) => [id, MOVING_COST])].sort()); expect([MOVING_COST, STILL_COST]).toEqual([20, 10]);
    expect(isPaid(of('shining'), 'milkmaid', bought), 'gold is free').toBe(true); expect(buyLook(of('shining'), 'milkmaid', wins, bought, 99)).toBe(0);
    expect(buyLook(fire, 'saturn', wins, bought, 99), 'not open yet').toBe(0); expect(buyLook(fire, 'milkmaid', wins, bought, 19), 'too dear').toBe(0); expect(bought).toEqual({});
    expect(buyLook(fire, 'milkmaid', wins, bought, 20)).toBe(20); expect(buyLook(fire, 'milkmaid', wins, bought, 99), 'already yours').toBe(0); expect(bought).toEqual({ milkmaid: ['fire'] });
    const feathers = CHOICES.effect.find((c) => c.id === 'feathers')!; expect(buyLook(of('bones'), 'milkmaid', wins, bought, 10)).toBe(10); expect(CHOICES.effect.some((c) => c.price), 'effects are free').toBe(false); expect(buyLook(feathers, 'milkmaid', wins, bought, 99)).toBe(0); expect(isPaid(feathers, 'magpie', bought)).toBe(true);
    const kept: Record<string, Look> = { milkmaid: { border: 'bones', effect: 'feathers' }, magpie: { effect: 'feathers' } }; tidy(kept, { ...wins }, { milkmaid: [...bought.milkmaid] }); expect(kept).toEqual({ milkmaid: { border: 'bones', effect: 'feathers' }, magpie: { effect: 'feathers' } });
    expect(isPaid(fire, 'milkmaid', bought)).toBe(true); expect(isPaid(fire, 'magpie', bought), 'only for that card').toBe(false); expect(isPaid(of('dragon'), 'milkmaid', bought)).toBe(false);
  });
  it('keep a moving border from before they had a price, and drop one that nobody paid for', () => {
    const looks: Record<string, Look> = { milkmaid: { border: 'dragon', effect: 'petals' }, saturn: { border: 'silver' }, magpie: { border: 'fire' } }, wins: Wins = { milkmaid: 20, saturn: 3, magpie: 2 }, bought = keepWorn(looks, wins);
    expect(bought).toEqual({ milkmaid: ['dragon'] }); tidy(looks, wins, { ...bought, nobody: ['fire'] }); expect(looks).toEqual({ milkmaid: { border: 'dragon', effect: 'petals' }, saturn: { border: 'silver' } });
    // Snow has turned into rain.
    const old: Record<string, Look> = { milkmaid: { effect: 'snow' } }; tidy(old, wins); expect(old).toEqual({ milkmaid: { effect: 'rain' } });
    const odd: Bought = { milkmaid: ['gone', 'dragon'], nobody: ['fire'], saturn: ['gone'] }; tidy(looks, wins, odd); expect(odd).toEqual({ milkmaid: ['dragon'] });
  });
  it('leave an effect its own colours under a filter', () => {
    const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8').replace(/\/\*.*?\*\//gs, '');
    const rules = css.split('}').map((x) => x.split('{').map((y) => y.trim())), uses = rules.filter(([, x]) => x?.includes('var(--tint')).map(([x]) => x);
    expect(uses).toHaveLength(2); for (const x of uses) expect(x).toMatch(/ > img:first-child$/);
    for (const f of CHOICES.filter) { expect(rules.filter(([x]) => x === `.t-${f.id}`).map(([, x]) => x.startsWith('--tint:')), f.id).toEqual([true]); expect(uses[0], f.id).toContain(`.t-${f.id}`); }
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
