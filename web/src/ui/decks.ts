import { CARDS } from '../engine/cards';
import { ARCHETYPES, type DeckList, MAX_TAGS, SHELVES, STARTER_DECKS } from '../engine/decks';
import { leanings } from '../engine/draft';
import { type Archetype, DECK_SIZE } from '../engine/types';
import { describe, face, tipFor } from './card';
import { h, modal, toast } from './dom';
import { filters } from './filters';
import { icon } from './icons';
import { rail } from './menu';
import { askDelete, copyCode, leaveOpen, plates } from './shelves';
import { sound } from './sound';
import { isMine, newDeckId, save, store } from './store';

/** Pick the one or two archetypes that say which shelf a deck stands on. */
function askTags(deck: DeckList, then: () => void): void {
  const n = new Map(leanings(deck.cards)), list = h('div.tag-list'), hint = h('p.hint');
  const draw = () => {
    const full = deck.tags.length >= MAX_TAGS;
    hint.textContent = full ? 'That’s two, the most a deck can have. Take one off to change it.' : 'One or two. They decide which shelves the deck stands on.';
    list.replaceChildren(...SHELVES.flat().sort().map((t: Archetype) => {
      const on = deck.tags.includes(t), k = n.get(t) ?? 0;
      return h('button.tag-pick', { 'aria-pressed': String(on), disabled: full && !on, title: ARCHETYPES[t], onclick: () => {
        deck.tags = on ? deck.tags.filter((x) => x !== t) : [...deck.tags, t];
        then(); draw();
      } }, h('span', null, t), k ? h('small', null, k === 1 ? '1 card' : `${k} cards`) : null);
    }));
  };
  draw();
  const d = modal(h('div.placard.ask.tagging', null, h('h2', null, 'What kind of deck is it?'), hint, list, h('div.row', null, h('button.primary', { onclick: () => d.close() }, 'Done'))));
}

/** The deck editor, for a deck of yours, a copy of a ready-made one, or a new one. A copy or a new deck joins your shelf with its first change, so opening it and leaving puts nothing there. */
export function editScreen(id: string): HTMLElement {
  const from = STARTER_DECKS.find((d) => d.id === id);
  const deck: DeckList = store.decks.find((d) => d.id === id) ?? { id: newDeckId(), name: from?.name ?? 'New deck', note: 'Your own deck.', cards: from?.cards.slice() ?? [], tags: from?.tags.slice() ?? [] };
  const title = isMine(deck) ? 'Edit deck' : from ? 'Edit a copy' : 'New deck';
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
    else if (deck.cards.length >= DECK_SIZE) { sound.blocked(); toast(`A deck holds ${DECK_SIZE} cards. Remove one first.`); return; }
    else { deck.cards.push(id); sound.addCard(); }
    keep(); draw();
  };

  const bar = filters((cards) => {
    grid.replaceChildren(...cards.map((def) => {
      let t = tiles.get(def.id);
      if (!t) {
        const b = h('button.card', { 'aria-label': describe(def), onclick: () => toggle(def.id) }, face(def, undefined, true));
        tipFor(b, () => ({ def }));
        t = b; tiles.set(def.id, t);
      }
      return t;
    }));
    mark();
  });
  const mark = () => tiles.forEach((t, id) => {
    const on = deck.cards.includes(id);
    t.classList.toggle('picked', on); t.setAttribute('aria-pressed', String(on));
  });

  function draw(): void {
    mark();
    const x = deck;
    const cards = x.cards.map((id) => CARDS[id]).sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name));
    const curve = [1, 2, 3, 4, 5, 6, 7].map((n) => cards.filter((c) => (n === 7 ? c.cost >= 7 : c.cost === n)).length);
    const left = DECK_SIZE - cards.length;
    panel.replaceChildren(
      h('input.deck-name', { value: x.name, 'aria-label': 'Deck name', maxlength: '32', oninput: (e: Event) => { x.name = (e.target as HTMLInputElement).value || 'Untitled deck'; keep(); } }),
      h('div.tagged', null, x.tags.length ? plates(x.tags) : h('p.hint', null, 'No archetype yet.'), h('button.quiet', { onclick: () => askTags(x, () => { keep(); draw(); }) }, x.tags.length ? 'Change' : 'Choose archetypes')),
      h('p.count', null, left ? `${cards.length} of ${DECK_SIZE}. Add ${left} more.` : 'Ready to play.'),
      h('div.curve', { role: 'img', 'aria-label': 'Cards by Cost: ' + curve.map((n, i) => `${n} at ${i + 1}`).join(', ') },
        ...curve.map((n, i) => h('div', null, h('i', { style: `height:${n * 4.2}px` }), h('span', null, i === 6 ? '7+' : String(i + 1))))),
      h('ol.deck-cards', null, ...cards.map((c) => {
        const b = h('button', { onclick: () => toggle(c.id), 'aria-label': `Remove ${c.name}` }, h('i', null, String(c.cost)), h('span', null, c.name), h('b', null, c.sketch ? icon('sketch') : String(c.power)));
        b.style.backgroundImage = `linear-gradient(90deg, var(--ink) 34%, transparent), url("./art/${c.id}.webp")`;
        tipFor(b, () => ({ def: c }));
        return h('li', null, b);
      })),
      h('div.row', null,
        h('button.primary', { disabled: !!left, onclick: () => { keep(); store.deck = x.id; save(); location.hash = '#regular'; } }, 'Play this deck'),
        h('button.quiet', { disabled: !x.cards.length, onclick: () => void copyCode(x) }, 'Copy code'),
        isMine(x) ? h('button.quiet', { onclick: () => askDelete(x, () => { if (store.deck === x.id) { store.deck = STARTER_DECKS[0].id; save(); } location.hash = '#decks'; }) }, 'Delete') : null));
  }
  draw();
  return h('main.builder', null, rail('#decks', 'Back to the shelves', title), h('div.builder-body', null, h('section', null, bar, grid), panel));
}
