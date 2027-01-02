import { tr, trn } from '../lang';
import { CARDS } from '../engine/cards';
import { ARCHETYPES, type DeckList, MAX_TAGS, SHELVES, STARTER_DECKS } from '../engine/decks';
import { leanings } from '../engine/draft';
import { type Archetype, DECK_SIZE } from '../engine/types';
import { describe, face, tipFor } from './card';
import { fill, h, modal, toast } from './dom';
import { filters } from './filters';
import { icon } from './icons';
import { signs } from './menu';
import { inLobby } from './online';
import { inOrder } from './order';
import { askDelete, copyCode, leaveOpen, plates } from './shelves';
import { sound } from './sound';
import { isMine, newDeckId, OWN, save, store } from './store';
import { tagName } from './tags';

/** Pick the one or two archetypes that say which shelf a deck stands on. */
function askTags(deck: DeckList, then: () => void): void {
  const n = new Map(leanings(deck.cards)), list = h('div.tag-list'), hint = h('p.hint');
  const draw = () => {
    const full = deck.tags.length >= MAX_TAGS;
    hint.textContent = full ? tr('That’s two, the most a deck can have. Take one off to change it.') : tr('One or two. They decide which shelves the deck stands on.');
    list.replaceChildren(...SHELVES.slice().sort((a, b) => tagName(a).localeCompare(tagName(b))).map((t: Archetype) => {
      const on = deck.tags.includes(t), k = n.get(t) ?? 0;
      return h('button.tag-pick', { 'aria-pressed': String(on), disabled: full && !on, title: ARCHETYPES[t], onclick: () => {
        deck.tags = on ? deck.tags.filter((x) => x !== t) : [...deck.tags, t];
        then(); draw();
      } }, h('span', null, tagName(t)), k ? h('small', null, trn(k, '{n} card', '{n} cards')) : null);
    }));
  };
  draw();
  const d = modal(h('div.placard.ask.tagging', null, h('h2', null, tr('What kind of deck is it?')), hint, list, h('div.row', null, h('button.primary', { onclick: () => d.close() }, tr('Done')))));
}

/** The deck editor, for a deck of yours, a copy of a ready-made one, or a new one. A copy or a new deck joins your shelf with its first change, so opening it and leaving puts nothing there. */
export function editScreen(id: string): HTMLElement {
  const from = STARTER_DECKS.find((d) => d.id === id);
  const deck: DeckList = store.decks.find((d) => d.id === id) ?? { id: newDeckId(), name: from?.name ?? tr('New deck'), note: OWN, cards: from?.cards.slice() ?? [], tags: from?.tags.slice() ?? [] };
  const title = isMine(deck) ? tr('Edit deck') : from ? tr('Edit a copy') : tr('New deck');
  const keep = () => {
    if (!isMine(deck)) { store.decks.unshift(deck); leaveOpen(deck.id); history.replaceState(null, '', `#edit=${deck.id}`); }
    save();
  };

  const panel = h('aside.deck-panel');
  const tiles = new Map<string, HTMLElement>();
  const grid = h('div.grid');

  const toggle = (id: string) => {
    const at = deck.cards.indexOf(id);
    if (at >= 0) { deck.cards.splice(at, 1); sound.removeCard(); }
    else if (deck.cards.length >= DECK_SIZE) { sound.blocked(); toast(tr('A deck holds {decksize} cards. Remove one first.', { decksize: DECK_SIZE })); return; }
    else { deck.cards.push(id); sound.addCard(); }
    keep(); draw();
  };

  const [bar, note] = filters((cards) => {
    fill(grid, cards, (def) => {
      let t = tiles.get(def.id);
      if (!t) {
        const b = h('button.card', { 'aria-label': describe(def), onclick: () => toggle(def.id) }, face(def, undefined, true, true, 'quiet'));
        tipFor(b, () => ({ def, quiet: true }));
        t = b; tiles.set(def.id, t); markOne(t, def.id);
      }
      return t;
    }, '.browse');
    // The list of the deck beside it is in the same order.
    draw();
  });
  const markOne = (t: HTMLElement, id: string) => { const on = deck.cards.includes(id); t.classList.toggle('picked', on); t.setAttribute('aria-pressed', String(on)); };
  const mark = () => tiles.forEach(markOne);

  function draw(): void {
    mark();
    const x = deck;
    const cards = inOrder(x.cards.map((id) => CARDS[id]), store.order);
    const curve = [1, 2, 3, 4, 5, 6, 7].map((n) => cards.filter((c) => (n === 7 ? c.cost >= 7 : c.cost === n)).length);
    const left = DECK_SIZE - cards.length;
    panel.replaceChildren(
      h('input.deck-name', { value: x.name, 'aria-label': tr('Deck name'), maxlength: '32', oninput: (e: Event) => { x.name = (e.target as HTMLInputElement).value || tr('Untitled deck'); keep(); } }),
      h('div.tagged', null, x.tags.length ? plates(x.tags) : h('p.hint', null, tr('No archetype yet.')), h('button.quiet', { onclick: () => askTags(x, () => { keep(); draw(); }) }, x.tags.length ? tr('Change') : tr('Choose archetypes'))),
      h('p.count', null, left ? tr('{cards} of {decksize}. Add {left} more.', { cards: cards.length, decksize: DECK_SIZE, left }) : tr('Ready to play.')),
      h('div.curve', { role: 'img', 'aria-label': `${tr('Cards by Cost')}: ${curve.map((n, i) => tr('{n} at {cost}', { n, cost: i + 1 })).join(', ')}` },
        ...curve.map((n, i) => h('div', null, h('i', { style: `height:${n * 4.2}px` }), h('span', null, i === 6 ? '7+' : String(i + 1))))),
      h('ol.deck-cards', null, ...cards.map((c) => {
        const b = h('button', { onclick: () => toggle(c.id), 'aria-label': tr('Remove {card}', { card: c.name }) }, h('i', null, String(c.cost)), h('span', null, c.name), h('b', null, c.sketch ? icon('sketch') : String(c.power)));
        b.style.backgroundImage = `linear-gradient(90deg, var(--ink) 34%, transparent), url("./art/${c.id}.webp")`;
        tipFor(b, () => ({ def: c, quiet: true }));
        return h('li', null, b);
      })),
      h('div.row', null,
        h('button.primary', { disabled: !!left, onclick: () => { keep(); store.deck = x.id; save(); location.hash = inLobby() ? '#online' : '#play'; } }, inLobby() ? tr('Take it to the lobby') : tr('Play this deck')),
        h('button.quiet', { disabled: !x.cards.length, onclick: () => void copyCode(x) }, tr('Copy code')),
        isMine(x) ? h('button.quiet', { onclick: () => askDelete(x, () => { location.hash = '#decks'; }) }, tr('Delete')) : null));
  }
  draw();
  return h('main.builder', null, signs(title, '#decks'), h('div.builder-body', null, h('section', null, bar, h('div.browse', null, note, grid)), panel));
}
