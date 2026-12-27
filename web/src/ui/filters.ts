import { tr, trn } from '../lang';
import { type CardDef, COLLECTION } from '../engine/cards';
import { ARCHETYPES } from '../engine/decks';
import type { Archetype } from '../engine/types';
import { h } from './dom';
import { icon, type IconName } from './icons';
import { onShow } from './meta';
import { inOrder, type Order, ORDERS } from './order';
import { save, store } from './store';
import { tagName, TAGS, tagWords } from './tags';

const KINDS: [IconName, string, (d: CardDef) => unknown][] = [
  ['unveil', 'Unveil', (d) => d.unveil], ['display', 'On Display', (d) => d.display], ['start', 'Hour’s start', (d) => d.start], ['hour', 'Hour’s end', (d) => d.hour],
  ['touch', 'Touch', (d) => d.touch], ['commission', 'Commission', (d) => d.commission], ['sketch', 'Sketches', (d) => d.sketch], ['plain', 'No abilities', (d) => d.plain],
];
/** The last token stands for everything that costs that much or more. */
const COSTS = [1, 2, 3, 4, 5, 6, 7];

/** Text to compare with what somebody types: capitals and accents don't matter. */
export const bare = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('’', "'").toLowerCase();
const words = (c: CardDef) => bare(`${c.name} ${c.text.replaceAll('**', '')} ${tagWords(c.tags)}${c.animal ? ` ${tr('Animal')}` : ''}${c.sketch ? ` ${tr('Sketch#one')}` : ''}`);

/** Search, strategy, cost and ability filters shared by the deck builder, the compendium and the Studio, which has an order of its own. The other two let you choose one. The bar stays in view, and the line under it says what you're looking at. */
export function filters(onchange: (cards: CardDef[]) => void, orderly = true): HTMLElement[] {
  let cost: number | null = null, kind = -1, mine = false;
  const search = h('input', { type: 'search', placeholder: tr('Search names and rules'), 'aria-label': tr('Search cards'), oninput: () => apply() });
  const tag = h('select', { 'aria-label': tr('Strategy'), onchange: () => apply() }, h('option', { value: '' }, tr('All strategies')),
    ...TAGS.map((x) => h('option', { value: x }, tagName(x))), h('option', { value: 'Animal' }, tr('Animal')));
  const order = orderly ? h('select', { 'aria-label': tr('Order'), onchange: () => { store.order = order!.value as Order; save(); apply(); } }, ...ORDERS.map(([o, label]) => h('option', { value: o, selected: o === store.order }, tr(label)))) : null;
  const top = COSTS.at(-1)!;
  const costs = COSTS.map((n) => h('button.chip', { 'aria-pressed': 'false', 'aria-label': n === top ? tr('Cost {n} or more', { n }) : tr('Cost {cost}', { cost: n }), onclick: () => { cost = cost === n ? null : n; apply(); } }, n === top ? `${n}+` : String(n)));
  const kinds = KINDS.map(([name, key], i) => h('button.chip', { 'aria-pressed': 'false', 'aria-label': tr(key), 'data-key': key, onclick: () => { kind = kind === i ? -1 : i; apply(); } }, icon(name)));
  const shown = museumButton(() => { mine = !mine; apply(); });
  const note = h('p.filter-note');
  const apply = () => {
    costs.forEach((b, i) => b.setAttribute('aria-pressed', String(COSTS[i] === cost)));
    kinds.forEach((b, i) => b.setAttribute('aria-pressed', String(i === kind)));
    shown.setAttribute('aria-pressed', String(mine));
    const q = bare(search.value.trim());
    const cards = inOrder(COLLECTION.filter((c) => (!cost || (cost === top ? c.cost >= cost : c.cost === cost)) && (!tag.value || (tag.value === 'Animal' ? c.animal : c.tags.includes(tag.value as never))) && (kind < 0 || KINDS[kind][2](c))
      && (!mine || onShow(store.museum, c.id)) && (!q || words(c).includes(q))), orderly ? store.order : undefined);
    note.textContent = !cards.length ? (mine && !store.museum.show.length ? tr('No paintings hang in your museum right now.') : tr('No cards match. Clear a filter to see more.'))
      : `${trn(cards.length, '{n} card', '{n} cards')}${kind >= 0 ? `: ${tr(KINDS[kind][1])}` : ''}${tag.value ? `. ${tag.value === 'Animal' ? tr('There’s an animal in the painting, a real one or one from a story.') : ARCHETYPES[tag.value as Archetype]}` : ''}`;
    onchange(cards);
  };
  queueMicrotask(apply);
  return [h('div.filters', null, search, tag, order, h('div.costs', { role: 'group', 'aria-label': tr('Cost#noun') }, ...costs), h('div.costs', { role: 'group', 'aria-label': tr('Ability') }, ...kinds), shown), note];
}
/** Only what has to do with the paintings on your walls. */
export const museumButton = (onclick: () => void) => h('button.quiet.of-museum', { 'aria-pressed': 'false', title: tr('Only cards on show in your museum'), onclick }, tr('In your museum'));
