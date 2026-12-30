import { tr, trn } from '../lang';
import { CARDS, type CardDef, COLLECTION, TOKENS } from '../engine/cards';
import { ARCHETYPES, STARTER_DECKS } from '../engine/decks';
import type { Archetype } from '../engine/types';
import { h } from './dom';
import { icon, type IconName } from './icons';
import { onShow } from './idle';
import { inOrder, type Order, ORDERS } from './order';
import { save, store } from './store';
import { tagName, tagNames, TAGS } from './tags';

const KINDS: [IconName, string, (d: CardDef) => unknown][] = [
  ['unveil', 'Unveil', (d) => d.unveil], ['display', 'On Display', (d) => d.display], ['start', 'Hour’s start', (d) => d.start], ['hour', 'Hour’s end', (d) => d.hour],
  ['touch', 'Touch', (d) => d.touch], ['commission', 'Commission', (d) => d.commission], ['sketch', 'Sketches', (d) => d.sketch], ['plain', 'No abilities', (d) => d.plain],
];
/** The last token stands for everything that costs that much or more. */
const COSTS = [1, 2, 3, 4, 5, 6, 7];

/** Text to compare with what somebody types: capitals and accents don't matter. */
export const bare = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('’', "'").toLowerCase();
const words = (c: CardDef) => bare(`${c.name} ${c.text.replaceAll('**', '')} ${tagNames(c.tags)}${c.animal ? ` ${tr('Animal')}` : ''}${c.dragon ? ` ${tr('Dragon')}` : ''}${c.sketch ? ` ${tr('Sketch#one')}` : ''}`);

/** Search, strategy, cost and ability filters shared by the deck builder, the compendium and the Studio, which has an order of its own. The other two let you choose one. The bar stays in view, and the line under it says what you're looking at.
 * With `fits` it's the testing room's: all the cards that do, even those that only turn up during a match, or just the ones in a deck you choose. */
export function filters(onchange: (cards: CardDef[]) => void, orderly = true, fits?: (c: CardDef) => boolean): HTMLElement[] {
  let cost: number | null = null, kind = -1, mine = false;
  const search = h('input', { type: 'search', placeholder: tr('Search names and rules'), 'aria-label': tr('Search cards'), oninput: () => apply() });
  const tag = h('select', { 'aria-label': tr('Strategy'), onchange: () => apply() }, h('option', { value: '' }, tr('All strategies')),
    ...TAGS.map((x) => h('option', { value: x }, tagName(x))), h('option', { value: 'Animal' }, tr('Animal')), h('option', { value: 'Dragon' }, tr('Dragon')));
  const order = orderly ? h('select', { 'aria-label': tr('Order'), onchange: () => { store.order = order!.value as Order; save(); apply(); } }, ...ORDERS.map(([o, label]) => h('option', { value: o, selected: o === store.order }, tr(label)))) : null;
  const shelf = (label: string, decks: typeof STARTER_DECKS) => (decks.length ? h('optgroup', { label }, ...decks.map((d) => h('option', { value: d.id }, d.name))) : null);
  const deck = fits && h('select', { 'aria-label': tr('Deck'), onchange: () => apply() }, h('option', { value: '' }, tr('Every deck')), shelf(tr('Your decks'), store.decks), shelf(tr('Ready-made decks'), STARTER_DECKS));
  const pool = fits ? [...COLLECTION, ...TOKENS.filter((c) => c.id !== 'hidden')].filter(fits) : COLLECTION;
  const top = COSTS.at(-1)!;
  const costs = COSTS.map((n) => h('button.chip', { 'aria-pressed': 'false', 'aria-label': n === top ? tr('Cost {n} or more', { n }) : tr('Cost {cost}', { cost: n }), onclick: () => { cost = cost === n ? null : n; apply(); } }, n === top ? `${n}+` : String(n)));
  const kinds = KINDS.map(([name, key], i) => h('button.chip', { 'aria-pressed': 'false', 'aria-label': tr(key), 'data-key': key, onclick: () => { kind = kind === i ? -1 : i; apply(); } }, icon(name)));
  const shown = museumButton(() => { mine = !mine; apply(); });
  const note = h('p.filter-note');
  const apply = () => {
    costs.forEach((b, i) => b.setAttribute('aria-pressed', String(COSTS[i] === cost)));
    kinds.forEach((b, i) => b.setAttribute('aria-pressed', String(i === kind)));
    shown.setAttribute('aria-pressed', String(mine));
    const q = bare(search.value.trim()), only = deck?.value ? new Set([...store.decks, ...STARTER_DECKS].find((d) => d.id === deck.value)?.cards.map((id) => CARDS[id])) : undefined;
    const cards = inOrder(pool.filter((c) => (!only || only.has(c)) && (!cost || (cost === top ? c.cost >= cost : c.cost === cost)) && (!tag.value || (tag.value === 'Animal' ? c.animal : tag.value === 'Dragon' ? c.dragon : c.tags.includes(tag.value as never))) && (kind < 0 || KINDS[kind][2](c))
      && (!mine || onShow(store.museum, c.id)) && (!q || words(c).includes(q))), orderly ? store.order : undefined);
    note.textContent = !cards.length ? (mine && !store.museum.up.some(Boolean) ? tr('No paintings hang in your museum right now.') : tr('No cards match. Clear a filter to see more.'))
      : `${trn(cards.length, '{n} card', '{n} cards')}${kind >= 0 ? `: ${tr(KINDS[kind][1])}` : ''}${tag.value ? `. ${tag.value === 'Animal' ? tr('Animals from the museum’s paintings.') : tag.value === 'Dragon' ? tr('Dragons from the museum’s paintings.') : ARCHETYPES[tag.value as Archetype]}` : ''}`;
    onchange(cards);
  };
  queueMicrotask(apply);
  return [h('div.filters', null, search, deck, tag, order, h('div.costs', { role: 'group', 'aria-label': tr('Cost#noun') }, ...costs), h('div.costs', { role: 'group', 'aria-label': tr('Ability') }, ...kinds), fits ? null : shown), note];
}
/** Only what has to do with the paintings on your walls. */
export const museumButton = (onclick: () => void) => h('button.quiet.of-museum', { 'aria-pressed': 'false', title: tr('Only cards on show in your museum'), onclick }, tr('In your museum'));
