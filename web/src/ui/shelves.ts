import { CARDS } from '../engine/cards';
import { ARCHETYPES, type DeckList, SHELVES, standing, STARTER_DECKS } from '../engine/decks';
import { suits } from '../engine/draft';
import { type Archetype, DECK_SIZE } from '../engine/types';
import { artUrl, infoFor } from './card';
import { h, modal, toast } from './dom';
import { backbar, rivals, topbar, tray } from './menu';
import { sound } from './sound';
import { allDecks, findDeck, isMine, isReady, newDeckId, RANDOM, save, store } from './store';

/** Real bindings from the British Library, cut out by tools/spines.mjs. */
const BINDINGS = 14;
/** A steady number for a deck, so its book always looks the same. Ready-made decks go round the bindings in turn, so neighbours differ. */
const hash = (s: string) => [...s].reduce((n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
const binding = (d: DeckList) => { const i = STARTER_DECKS.indexOf(d); return (i < 0 ? hash(d.id) : i * 5 + 3) % BINDINGS; };
const LEATHERS = ['#4a0f1c', '#10352a', '#13294b', '#1c1410'];

/** The book lying open in Build decks, kept while you're away editing it. */
let onDesk = '';
export const leaveOpen = (id: string) => { onDesk = id; };
/** Opens the editor on one of your decks, on a copy of a ready-made one, or on a blank one with 'new'. */
export const editDeck = (id: string) => { leaveOpen(id); location.hash = `#edit=${id}`; };
export async function copyCode(d: DeckList): Promise<void> {
  const code = d.cards.join(' ');
  try { await navigator.clipboard.writeText(code); toast('Deck code copied.'); } catch { toast(code); }
}
export function askDelete(d: DeckList, then: () => void): void {
  const ask = modal(h('div.placard.ask', null, h('h2', null, `Delete “${d.name}”?`), h('p', null, 'This can’t be undone.'), h('div.row', null,
    h('button.primary', { onclick: () => { store.decks = store.decks.filter((x) => x !== d); save(); ask.close(); then(); } }, 'Delete deck'),
    h('button.quiet', { onclick: () => ask.close() }, 'Keep it'))));
}
function pasteCode(): void {
  const box = h('textarea', { rows: '4', 'aria-label': 'Deck code', placeholder: 'Paste a deck code' });
  const ask = modal(h('div.placard.ask', null, h('h2', null, 'Paste a deck'), box, h('div.row', null,
    h('button.primary', { onclick: () => {
      const ids = [...new Set(box.value.trim().split(/[\s,]+/))].filter((id) => CARDS[id] && !CARDS[id].token).slice(0, DECK_SIZE);
      if (!ids.length) { toast('That isn’t a deck code. Copy one with “Copy code”.'); return; }
      const d: DeckList = { id: newDeckId(), name: 'Pasted deck', note: 'Your own deck.', cards: ids, tags: suits(ids) };
      store.decks.unshift(d); save(); ask.close(); editDeck(d.id);
    } }, 'Add deck'), h('button.quiet', { onclick: () => ask.close() }, 'Cancel'))));
}

export const plates = (tags: Archetype[]) => h('div.nameplates', null, ...tags.map((t) => h('span.nameplate', { title: ARCHETYPES[t] }, t)));

/** The bookcase. Regular takes a book off it to play with; Build decks takes one to change it, or starts a new one. */
export function shelvesScreen(build: boolean): HTMLElement {
  const root = h(`main.library${build ? '.building' : ''}` as 'main');
  const desk = h('aside.desk', { 'aria-label': 'The deck you took' });
  const books = new Map<HTMLElement, string>();
  const fallback = () => (store.decks[0] ?? STARTER_DECKS[0]).id;
  let taken = !build ? (store.deck === RANDOM ? RANDOM : findDeck(store.deck).id)
    : allDecks().find((d) => d.id === onDesk)?.id ?? (onDesk === 'new' || store.deck === RANDOM ? fallback() : findDeck(store.deck).id);

  const take = (id: string) => {
    if (id !== taken) sound.pick();
    taken = id;
    if (build) onDesk = id;
    const d = id === RANDOM ? null : findDeck(id);
    // A deck that isn't finished can be looked at here, but not played.
    if (!build && (!d || isReady(d))) { store.deck = id; save(); }
    desk.classList.add('open');
    mark(); lay();
  };
  const mark = () => books.forEach((id, el) => { el.classList.toggle('taken', id === taken); el.setAttribute('aria-pressed', String(id === taken)); });

  function book(d: DeckList): HTMLElement {
    const n = hash(d.id), mine = isMine(d), left = DECK_SIZE - d.cards.length;
    const b = h(`button.book${mine ? '.mine' : ''}${left ? '.part' : ''}` as 'button', {
      'aria-label': `${d.name}. ${mine ? 'Your own deck. ' : ''}${d.tags.join(' and ')}${left ? `. Needs ${left} more cards` : ''}`, onclick: () => take(d.id),
      style: `--spine:url('/ui/books/${binding(d)}.webp');--tall:${(86 + (n >>> 5) % 15) / 100};--thick:${44 + (n >>> 9) % 12}px;--leather:${LEATHERS[(n >>> 13) % LEATHERS.length]}`,
    }, h('span.title', { class: d.name.length > 15 ? 'title long' : 'title' }, d.name));
    books.set(b, d.id);
    return b;
  }
  const group = (plate: string, title: string, items: HTMLElement[]) => h('section.group', { 'aria-label': plate }, h('div.books', null, ...items), h('span.nameplate', { title }, plate));

  function shelves(): HTMLElement {
    books.clear();
    const first = build
      ? h('button.book.blank', { onclick: () => editDeck('new') }, h('span.title', null, 'Create new deck'))
      : h('button.lucky', { onclick: () => take(RANDOM) }, h('img', { src: '/ui/florin.webp', alt: '' }), h('span', null, 'Random deck'));
    if (!build) books.set(first, RANDOM);
    const all = allDecks();
    const portrait = h('span.portrait', { 'aria-hidden': 'true' }, h('span.frame', null, h('img', { src: artUrl('the-librarian'), alt: '' })));
    infoFor(portrait, () => ({ def: CARDS['the-librarian'] }));
    return h('div.case', null,
      h('div.ledge.own', null, group('Your decks', 'Decks you’ve built, copied, pasted or drafted', [first, ...store.decks.map(book)]),
        store.decks.length ? null : h('p.hint', null, build ? 'The decks you build will stand here.' : 'Decks you make in Build decks will stand here.')),
      ...SHELVES.map((pair) => h('div.ledge', null, ...pair.map((tag) => group(tag, ARCHETYPES[tag], standing(all, tag).map(book))))),
      h('div.ledge.spare', null, portrait));
  }

  /** The book you took, open on the desk beside the case. */
  function lay(): void {
    const d = taken === RANDOM ? null : findDeck(taken), mine = !!d && isMine(d), left = d ? DECK_SIZE - d.cards.length : 0;
    // On a phone the desk is a drawer along the bottom: closed it shows the title, open it shows everything.
    const shut = h('button.quiet.shut-desk', { onclick: () => desk.classList.remove('open') }, 'Back to the shelves');
    const look = h('button.quiet.open-desk', { onclick: () => desk.classList.add('open') }, 'Look inside');
    const about: (HTMLElement | null)[] = [
      h('h2', null, d ? d.name : 'Random deck'), d?.tags.length ? plates(d.tags) : null,
      h('p.about', null, !d ? 'Take a book with your eyes shut. A different deck each match.' : left ? `${d.cards.length} of ${DECK_SIZE} cards. It needs ${left} more before you can play it.` : d.note),
      tray(d && d.cards),
    ];
    const open = () => { if (d) editDeck(d.id); };
    const against = build ? null : h('div.against', null, h('h2', null, 'Your opponent'), rivals(lay));
    const act = build
      ? h('div.row.act', null, look,
        h('button.primary.large', { onclick: open }, mine ? 'Edit this deck' : 'Edit a copy'),
        h('button.quiet', { disabled: !!left, onclick: () => { store.deck = taken; save(); location.hash = '#regular'; } }, 'Play this deck'),
        h('button.quiet', { onclick: () => { if (d) void copyCode(d); } }, 'Copy code'),
        mine ? h('button.quiet', { onclick: () => askDelete(d, () => { if (store.deck === d.id) { store.deck = STARTER_DECKS[0].id; save(); } taken = fallback(); draw(); }) }, 'Delete') : null)
      : h('div.row.act', null, look, left ? h('button.primary.large', { onclick: open }, 'Finish this deck') : h('button.primary.large', { onclick: () => { location.hash = '#match'; } }, 'Start match'));
    desk.replaceChildren(...[shut, h('div.desk-body', null, ...about, against), act].filter((x) => x !== null));
  }

  function draw(): void {
    const wall = h('div.shelves', null, shelves()), y = root.querySelector('.shelves')?.scrollTop;
    root.replaceChildren(build ? topbar('Build decks', h('button.quiet', { onclick: pasteCode }, 'Paste a deck code')) : backbar('Regular match'), h('div.library-body', null, wall, desk));
    mark(); lay();
    if (y !== undefined) wall.scrollTop = y;
    // Walk to the shelf your deck stands on. A first visit to Build decks starts at the top, where the blank book is.
    else if (!build || onDesk) requestAnimationFrame(() => { const el = [...books].find(([, id]) => id === taken)?.[0].closest<HTMLElement>('.ledge'); if (el) el.scrollIntoView({ block: 'nearest' }); });
  }
  draw();
  return root;
}
