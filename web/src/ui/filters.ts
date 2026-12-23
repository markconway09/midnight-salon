import { type CardDef, COLLECTION } from '../engine/cards';
import { ARCHETYPES } from '../engine/decks';
import { h } from './dom';
import { icon, type IconName } from './icons';

const KINDS: [IconName, string, (d: CardDef) => unknown][] = [
  ['unveil', 'Unveil', (d) => d.unveil], ['display', 'On Display', (d) => d.display], ['start', 'Hour’s start', (d) => d.start], ['hour', 'Hour’s end', (d) => d.hour],
  ['touch', 'Touch', (d) => d.touch], ['commission', 'Commission', (d) => d.commission], ['sketch', 'Sketches', (d) => d.sketch], ['plain', 'No abilities', (d) => d.plain],
];
/** The last token stands for everything that costs that much or more. */
const COSTS = [1, 2, 3, 4, 5, 6, 7];

/** Search, strategy, cost and ability filters shared by the deck builder and the compendium. */
export function filters(onchange: (cards: CardDef[]) => void): HTMLElement {
  let cost: number | null = null, kind = -1;
  const search = h('input', { type: 'search', placeholder: 'Search names and rules', 'aria-label': 'Search cards', oninput: () => apply() });
  const tag = h('select', { 'aria-label': 'Strategy', onchange: () => apply() }, h('option', { value: '' }, 'All strategies'),
    ...Object.keys(ARCHETYPES).map((t) => h('option', { value: t }, t)));
  const top = COSTS.at(-1)!;
  const costs = COSTS.map((n) => h('button.chip', { 'aria-pressed': 'false', 'aria-label': n === top ? `Cost ${n} or more` : `Cost ${n}`, onclick: () => { cost = cost === n ? null : n; apply(); } }, n === top ? `${n}+` : String(n)));
  const kinds = KINDS.map(([name, label], i) => h('button.chip', { 'aria-pressed': 'false', 'aria-label': label, title: label, onclick: () => { kind = kind === i ? -1 : i; apply(); } }, icon(name)));
  const note = h('p.filter-note');
  const apply = () => {
    costs.forEach((b, i) => b.setAttribute('aria-pressed', String(COSTS[i] === cost)));
    kinds.forEach((b, i) => b.setAttribute('aria-pressed', String(i === kind)));
    const q = search.value.trim().toLowerCase();
    const cards = COLLECTION.filter((c) => (!cost || (cost === top ? c.cost >= cost : c.cost === cost)) && (!tag.value || c.tags.includes(tag.value as never)) && (kind < 0 || KINDS[kind][2](c))
      && (!q || `${c.name} ${c.text.replaceAll('**', '')} ${c.tags.join(' ')}${c.sketch ? ' sketch' : ''}`.toLowerCase().includes(q)))
      .sort((a, b) => a.cost - b.cost || Number(!!a.sketch) - Number(!!b.sketch) || a.name.localeCompare(b.name));
    note.textContent = !cards.length ? 'No cards match. Clear a filter to see more.'
      : `${cards.length} ${cards.length === 1 ? 'card' : 'cards'}${kind >= 0 ? `: ${KINDS[kind][1]}` : ''}${tag.value ? `. ${ARCHETYPES[tag.value as keyof typeof ARCHETYPES]}` : ''}`;
    onchange(cards);
  };
  queueMicrotask(apply);
  return h('div.filters', null, search, tag, h('div.costs', { role: 'group', 'aria-label': 'Cost' }, ...costs), h('div.costs', { role: 'group', 'aria-label': 'Ability' }, ...kinds), note);
}
