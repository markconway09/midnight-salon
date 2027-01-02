import { tr, trn } from '../lang';
import { type CardDef, CARDS, saying } from '../engine/cards';
import type { Card, Side, State } from '../engine/types';
import { describe, face, showCard } from './card';
import { h, modal } from './dom';
import { reasons } from './why';

/** A stack of cards you can open: the deck, everything that's been lost, or the Sketches you've used up. */
export function pile(kind: 'deck' | 'lost' | 'banished', label: string, onclick: () => void): { el: HTMLButtonElement; set(n: number, top?: HTMLElement | null): void } {
  const stack = h('span.stack'), count = h('b');
  const el = h('button.pile', { onclick }, stack, count, h('small', null, label));
  el.classList.add(kind);
  let was = -1;
  return {
    el,
    set(n, top) {
      if (top !== undefined || was !== n) {
        const depth = Math.min(4, Math.ceil(n / 3));
        stack.replaceChildren(...Array.from({ length: Math.max(0, depth - 1) }, (_, i) => h('i', { style: `--k:${depth - 1 - i}` })), ...(top && n ? [top] : []));
      }
      stack.classList.toggle('empty', !n);
      count.textContent = String(n);
      was = n;
    },
  };
}

export type Fate = 'deck' | 'discard' | 'destroyed' | 'banished';
function shelf(fate: Fate, cards: { id: string; def?: CardDef; note?: string; faded?: boolean; power?: number; made?: Card }[], mine: boolean, empty: string): HTMLElement {
  if (!cards.length) return h('p.nothing', null, empty);
  const box = h('div.shelf', null, ...cards.map((c) => {
    const d = c.def ?? CARDS[c.id], n = { power: c.power ?? d.power, printed: d.power, cost: d.cost, printedCost: d.cost, made: c.made, ...(c.made && { why: () => reasons(c.made!) }) };
    const b = h('button.card', { 'aria-label': `${describe(d, n)}${c.note ? ` ${c.note}.` : ''}`, onclick: () => showCard(d, n) }, face(d, n, false, mine));
    const cell = h('div.shelved', null, b, c.note ? h('small', null, c.note) : null);
    if (fate === 'deck') cell.classList.add(c.faded ? 'gone' : 'lit');
    return cell;
  }));
  box.classList.add(fate);
  return box;
}

const byCost = (a: { id: string }, b: { id: string }) => CARDS[a.id].cost - CARDS[b.id].cost || CARDS[a.id].name.localeCompare(CARDS[b.id].name);

/** Your whole deck, with what you can still draw lit up. The other side only shows what's been lost. */
export function openPiles(s: State, side: Side, me: Side, deck: { name: string; cards: string[] }, start: Fate): void {
  const p = s.players[side], mine = side === me, body = h('div.pile-body');

  const deckTab = () => {
    const left = p.deck.map((c) => ({ id: c.def, def: saying(c), power: c.base + c.mod, made: c }));
    const table = (who: Side) => s.rooms.flatMap((r) => [...r.cards[who], ...r.sketches[who]]);
    // Their side comes last: a card there is only yours if it was stolen, and they may own the same one.
    const places: [string, Card[]][] = [[tr('In your hand'), p.hand], [tr('On the table'), table(side)], [tr('Discarded#one'), p.discard], [tr('Destroyed#one'), p.destroyed], [tr('Banished#one'), p.banished], [tr('On their side'), table(side === 0 ? 1 : 0)]];
    const taken = new Set<number>();
    const rows = deck.cards.map((id) => {
      const at = left.findIndex((c) => c.id === id);
      if (at >= 0) return { ...left.splice(at, 1)[0], note: tr('In deck') };
      for (const [note, cards] of places) {
        const c = cards.find((x) => x.def === id && !x.created && !taken.has(x.uid));
        if (c) { taken.add(c.uid); return { id, def: saying(c), note, faded: true }; }
      }
      return { id, note: tr('Gone'), faded: true };
    }).sort(byCost);
    return [
      h('h3', null, deck.name),
      h('p', null, p.deck.length ? trn(p.deck.length, '{n} card left to draw, under the lights. The rest have already left the deck.', '{n} cards left to draw, under the lights. The rest have already left the deck.') : tr('Your deck is empty. Every card has left it.')),
      shelf('deck', rows, mine, ''),
      left.length ? h('h3', null, tr('Shuffled in')) : null,
      left.length ? shelf('deck', left.sort(byCost).map((c) => ({ ...c, note: tr('In deck') })), mine, '') : null,
    ];
  };
  const lostTab = (fate: Fate, cards: Card[], none: string) => () => [shelf(fate, cards.slice().reverse().map((c) => ({ id: c.def, def: c.dream || c.extra ? saying(c) : undefined, power: c.base + c.mod, made: c })), mine, none)];

  type Tab = [string, string, number, () => (HTMLElement | null)[]];
  const tabs: Tab[] = [
    ...(mine ? [['deck', tr('Deck'), p.deck.length, deckTab] as Tab] : []),
    ['discard', tr('Discarded'), p.discard.length, lostTab('discard', p.discard, mine ? tr('You haven’t discarded any cards.') : tr('They haven’t discarded any cards.'))],
    ['destroyed', tr('Destroyed'), p.destroyed.length, lostTab('destroyed', p.destroyed, mine ? tr('You haven’t had any cards destroyed.') : tr('They haven’t had any cards destroyed.'))],
    ['banished', tr('Banished'), p.banished.length, lostTab('banished', p.banished, mine ? tr('You haven’t used any Sketches.') : tr('They haven’t used any Sketches.'))],
  ];
  const buttons = tabs.map(([id, name, n]) => h('button.brass', { role: 'tab', autofocus: id === start, onclick: () => open(id) }, name, h('b', null, String(n))));
  const open = (id: string) => {
    const i = Math.max(0, tabs.findIndex((t) => t[0] === id));
    buttons.forEach((b, k) => b.setAttribute('aria-selected', String(k === i)));
    body.replaceChildren(...tabs[i][3]().filter((x): x is HTMLElement => !!x));
  };
  open(start);
  const d = modal(h('div.showcase', null,
    h('header', null, h('h2', null, mine ? tr('Your cards') : tr('Their lost cards')), h('div.plates', { role: 'tablist' }, ...buttons), h('button.quiet', { onclick: () => d.close() }, tr('Close'))),
    body));
}
