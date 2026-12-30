import { tr, trn } from '../lang';
import { CARDS } from '../engine/cards';
import { artUrl, describe, face, gloss, infoFor, redress } from './card';
import { deep, deepView, isDeep } from './deep';
import { fadeIn, fill, h, joined, modal, onArrival } from './dom';
import { filters } from './filters';
import { icon } from './icons';
import { CLOSE_UP, creature, isLive, sheen, type View } from './live';
import { buyLook, type Choice, CHOICES, isOpen, isPaid, isSlim, isUnique, kin, kinds, LEVELS, type Look, levelOf, MENDS, MOVING_COST, opens, STILL_COST, type Part, PARTS, type Promotion, TRIO, wardrobe } from './looks';
import { signs } from './menu';
import { florins } from './meta';
import { sound } from './sound';
import { save, store } from './store';
import { tagName } from './tags';

const points = (n: number) => trn(n, '{n} point', '{n} points');
const levelTitle = (level: number) => tr(LEVELS[level].name), opened = (level: number) => opens(level).map((x) => tr(x)).join(', ');
/** How far a card has got, and what's next. */
function standing(id: string): HTMLElement {
  const n = store.wins[id] ?? 0, level = levelOf(n), next = LEVELS[level + 1];
  return h('div.rank', null, h('p.stats', null, `${levelTitle(level)}, ${points(n)}`), next
    ? h('i.bar', { style: `--at:${Math.round((100 * (n - LEVELS[level].at)) / (next.at - LEVELS[level].at))}%` }) : null,
  h('small', null, next ? trn(next.at - n, 'Next level: {level}, after {n} more mastery point.', 'Next level: {level}, after {n} more mastery points.', { level: levelTitle(level + 1) }) : tr('Every border and effect is open for this card.')));
}

/** Choose how a card looks. Anything that isn't open yet, or isn't paid for, can still be tried on, but isn't kept. */
export function customise(id: string, onchange?: () => void): void {
  const def = CARDS[id], easel = h('div.card.big'), body = h('div.wardrobe'), note = h('p.state', { role: 'status' }), row = h('div.row');
  const worn = (): Look => store.looks[id] ?? {}, open = (c: Choice) => isOpen(c, store.wins[id], [...(store.opened[id] ?? []), ...(isUnique(id, store.museum.plates) ? ['unique'] : [])]);
  const paid = (c: Choice) => isPaid(c, id, store.bought);
  /** What's on the easel but not yours yet, and what you could buy of it. */
  let trying: Look | null = null, wanted: Choice | null = null;

  function wear(part: Part, c: Choice | null): void {
    trying = null;
    const look: Look = { ...worn() };
    if (c) look[part] = c.id; else delete look[part];
    if (Object.keys(look).length) store.looks[id] = look; else delete store.looks[id];
    note.replaceChildren();
    save(); redress(id); onchange?.();
  }
  function pick(part: Part, c: Choice | null): void {
    wanted = null;
    if (c && !open(c)) {
      trying = { ...worn(), [part]: c.id };
      const l = LEVELS[c.level], left = l.at - (store.wins[id] ?? 0);
      note.replaceChildren(icon('lock'), c.unique ? def.sketch ? tr('Trying on the unique look. It opens with {n} unique paintings from these archetypes, in any mix: {tags}. You have {have}.', { n: TRIO, tags: joined(kinds(id).map(tagName)), have: kin(id, store.museum.plates).length }) : tr('Trying on the unique name plate. It opens when you buy a unique {card} at the auction.', { card: def.name }) : c.mend ? tr('Trying on {name}. Restoration {n} of its painting in your museum opens it.', { name: tr(c.name), n: c.mend }) : trn(left, 'Trying on {name}. It opens at {level}, after {n} more mastery point.', 'Trying on {name}. It opens at {level}, after {n} more mastery points.', { name: tr(c.name), level: levelTitle(c.level) }));
      sound.blocked();
    } else if (c && !paid(c)) {
      trying = { ...worn(), [part]: c.id }; wanted = c;
      note.replaceChildren(icon('coin'), tr(c.price! > store.record.florins ? 'Trying on {name}. It costs {m} for this card, and you only have {florins}.' : 'Trying on {name}. It costs {m} for this card, and you have {florins}.', { name: tr(c.name), m: florins(c.price!), florins: store.record.florins }));
      sound.frame();
    } else {
      wear(part, c);
      (part === 'border' ? sound.frame : part === 'effect' ? sound.effect : sound.transform)();
    }
    draw();
  }
  function buy(c: Choice): void {
    const cost = buyLook(c, id, store.wins, store.bought, store.record.florins);
    if (!cost) return;
    store.record.florins -= cost; wanted = null;
    wear('border', c); sound.buy(); draw();
    body.querySelector<HTMLElement>('[aria-checked=true]')?.focus();
  }
  function swatch(part: Part, c: Choice | null, none: string): HTMLElement {
    const shut = !!c && !open(c), sale = !!c && !shut && !paid(c), cost = c?.price ? `, ${florins(c.price)}` : '', by = c?.mend ? tr('restoration {n}', { n: c.mend }) : c?.unique ? def.sketch ? tr('{n} unique paintings ({have} so far)', { n: TRIO, have: kin(id, store.museum.plates).length }) : tr('the auction') : '', on = ((trying ?? worn())[part] ?? null) === (c?.id ?? null), name = c ? tr(c.name) : none;
    const b = sample('button', part, c, id, {
      role: 'radio', 'aria-checked': String(on), title: shut ? `${name}: ${by || `${levelTitle(c.level)}, ${points(LEVELS[c.level].at)}${cost}`}` : sale ? name + cost : name, 'aria-label': shut ? tr('{name}, opens at {level}', { name, level: by || levelTitle(c.level) }) : sale ? name + cost : name, onclick: () => pick(part, c),
    });
    if (shut) b.append(icon('lock')); else if (sale) b.append(icon('coin'));
    b.classList.toggle('shut', shut);
    return b;
  }
  function draw(): void {
    const at = document.activeElement?.getAttribute('aria-label'), c = wanted;
    row.replaceChildren(h('button.primary', { onclick: () => d.close() }, tr('Done')), ...(c ? [h('button.primary.priced.buy-look', { disabled: c.price! > store.record.florins, 'aria-label': tr('Buy {name} for {m}', { name: tr(c.name), m: florins(c.price!) }), onclick: () => buy(c) }, tr('Buy'), h('b', null, icon('coin'), String(c.price)))] : []));
    easel.replaceChildren(face(def, undefined, false, true, trying ?? worn()));
    // A Sketch has no name plate. Its whole page changes instead.
    body.replaceChildren(...PARTS.map(([part, title, none]) => (part === 'plate' && def.sketch ? [part, 'Paper', 'Plain paper'] as const : [part, title, none] as const)).map(([part, title, none]) => h('section', null, h('h3', null, tr(title)),
      h('div.looks', { role: 'radiogroup', 'aria-label': tr(title) }, swatch(part, null, tr(none)), ...wardrobe(part, id).map((c) => swatch(part, c, tr(none)))))));
    // Keep the keyboard where it was.
    if (at) [...body.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === at)?.focus();
  }
  draw();
  const d = modal(h('article.detail.studio', null, easel, h('div.placard', null, h('h2', null, def.name), standing(id), body, note, row)));
}

/** The cards that reached a new level in the match that just ended. Select one to choose its look. */
export function promotions(list: Promotion[]): HTMLElement | null {
  if (!list.length) return null;
  return h('div.promoted', null, h('h3', null, tr('New looks')), h('div.fan', null, ...list.map(({ id, level }) => h('button.promo', {
    'aria-label': tr('{card} is now {level}. Customise it.', { card: CARDS[id].name, level: levelTitle(level) }), title: `${levelTitle(level)}: ${opened(level)}`, onclick: () => customise(id),
  }, h('span.card', null, face(CARDS[id])), h('small', null, levelTitle(level))))));
}

/** Where to look at the card to see each part up close: at its corner for a border, and at the picture itself for the rest. */
const NEAR: Record<Part, View> = { border: [0, 0, 48, 48], effect: [110, 80, 140, 140], filter: [50, 40, 260, 260], finish: [50, 40, 260, 260], plate: [50, 40, 260, 260] };
/** A close look at one choice, the way a framer would show it: the corner of a border, one flake of an effect, or a piece of the picture under a filter. A name plate is all brass or all colours, and the page of a Sketch is paper. */
export function sample(tag: 'button' | 'span', part: Part, c: Choice | null, art: string, props: Record<string, unknown>): HTMLElement {
  const live = part === 'border' && isLive(c?.id) ? c!.id as keyof typeof CLOSE_UP : null, own = part === 'border' && isDeep(c?.id) ? deepView(c!.id as Parameters<typeof deepView>[0]) : null, [x, y, w, tall] = own ? own.view : live ? CLOSE_UP[live] : NEAR[part];
  // The painting hangs inside a border that reaches behind it, so there it's shown at that size.
  const band = own?.band ?? 0, halves = own ? deep(c!.id as Parameters<typeof deep>[0], '', true) : null;
  const el = h(`${tag}.look.p-${part}` as 'button', props, h('img', { src: artUrl(art), alt: '', style: `left:${(100 * (band - x)) / w}%;top:${(100 * (band - y)) / tall}%;width:${(100 * (360 - 2 * band)) / w}%${band ? `;aspect-ratio:${360 - 2 * band}/${480 - 2 * band};object-fit:fill` : ''}` }),
    halves?.under ?? null, halves ? halves.over : live ? creature(live, '', true) : c && (part === 'border' || part === 'effect') ? h('img.cut', { src: `/ui/swatches/${c.id}.webp`, alt: '', decoding: 'async' }) : c && part === 'finish' ? gloss(c.id) : c && part === 'plate' ? sheen() : null);
  if (!c) el.classList.add('none');
  if (part === 'plate' && CARDS[art]?.sketch) el.classList.add('sheet');
  if (live || own || isSlim(c?.id)) el.classList.add('beyond');
  if (c && (part === 'filter' || c.id === 'gold')) el.classList.add(`t-${c.id}`);
  return el;
}

/** What a level opens. */
function samples(level: number, art: string): HTMLElement {
  return h('span.samples', { role: 'img', 'aria-label': tr('Opens {things}', { things: opened(level) }) }, ...PARTS.flatMap(([part]) => CHOICES[part].filter((c) => !c.mend && c.level === level).map((c) => sample('span', part, c, art, { title: c.price ? `${tr(c.name)}, ${florins(c.price)}` : tr(c.name) }))));
}

/** Every card and how far it has got, the most practised first. */
export function studioScreen(): HTMLElement {
  const grid = h('div.grid.masters'), best = Object.keys(store.wins).filter((id) => CARDS[id]).sort((a, b) => store.wins[b] - store.wins[a])[0] ?? 'milkmaid';
  const portrait = (def: (typeof CARDS)[string]) => {
    const n = store.wins[def.id] ?? 0, b = h('button.card', { 'aria-label': `${describe(def)} ${levelTitle(levelOf(n))}, ${points(n)}.`, onclick: () => customise(def.id) }, face(def, undefined, true));
    infoFor(b, () => ({ def, open: () => customise(def.id) }));
    return h('div.mastered', null, b, h('b', null, levelTitle(levelOf(n))), h('small', null, n ? points(n) : tr('No points yet')));
  };
  const key = h('ol.levels-key', null, ...LEVELS.slice(1).map((l, i) => h('li', null, h('b', null, tr(l.name)), h('small', null, points(l.at)), samples(i + 1, best))),
    h('li', null, h('b', null, tr('Restorations')), h('small', null, tr('In your museum, in this order')), h('span.samples', { role: 'img', 'aria-label': tr('Opens {things}', { things: MENDS.map((x) => tr(x.choice.name)).join(', ') }) }, ...MENDS.map((x) => sample('span', x.part, x.choice, best, { title: tr(x.choice.name) })))),
    h('li', null, h('b', null, tr('Unique')), h('small', null, tr('From the auction. A Sketch needs {n} from its archetypes.', { n: TRIO })), h('span.samples', { role: 'img', 'aria-label': tr('Opens {things}', { things: tr('Name plate') }) }, sample('span', 'plate', CHOICES.plate[0], best, { title: tr('Unique') })))), shown = key.querySelectorAll<HTMLElement>('.samples');
  for (const x of shown) x.style.visibility = 'hidden';
  onArrival(() => { for (const x of shown) { x.style.visibility = ''; fadeIn(x); } });
  return h('main.studio-room', null, signs(tr('Studio'), '#menu'), h('div.tab-body', null,
    h('p.lead', null, tr('Every match you win gives each card in your deck 1 mastery point, which opens borders and effects. Filters and finishes open when you restore the card’s painting in your museum, and the unique name plate when you buy a unique painting. It only changes how the card looks. Some of the borders an Old Master opens also cost florins for each card you want them on: {n} if they move, and {m} if they don’t.', { n: MOVING_COST, m: STILL_COST })),
    key,
    ...filters((list) => fill(grid, list.slice().sort((a, b) => (store.wins[b.id] ?? 0) - (store.wins[a.id] ?? 0)), portrait, Math.ceil(innerWidth / 140) * Math.max(2, Math.ceil((innerHeight - 480) / 250))), false), grid));
}
