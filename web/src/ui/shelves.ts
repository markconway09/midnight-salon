import { tr, trn } from '../lang';
import { CARDS } from '../engine/cards';
import { ARCHETYPES, type DeckList, SHELVES, standing, STARTER_DECKS } from '../engine/decks';
import { suits } from '../engine/draft';
import { type Archetype, DECK_SIZE } from '../engine/types';
import { artUrl, infoFor } from './card';
import { askFirst, h, modal, toast } from './dom';
import { icon } from './icons';
import { bare, museumButton } from './filters';
import { spineFit } from './fit';
import { difficulty, signs, tray } from './menu';
import { onShow } from './meta';
import { goal, progress } from './onboard';
import { bring, meeting } from './online';
import { keyTo, leadOf } from './path';
import { rivalOf } from './rivals';
import { sound } from './sound';
import { allDecks, canPlay, findDeck, isMine, isReady, newDeckId, openDecks, OWN, RANDOM, save, store } from './store';
import { tagName, tagNames } from './tags';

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
  sound.copy();
  try { await navigator.clipboard.writeText(code); toast(tr('Deck code copied.')); } catch { toast(code); }
}
export function askDelete(d: DeckList, then: () => void): void {
  askFirst(tr('Delete “{deck}”?', { deck: d.name }), tr('This can’t be undone.'), tr('Delete deck'), tr('Keep it'), () => { store.decks = store.decks.filter((x) => x !== d); save(); sound.discard(); then(); });
}
function pasteCode(): void {
  const box = h('textarea', { rows: '4', 'aria-label': tr('Deck code'), placeholder: tr('Paste a deck code') });
  const ask = modal(h('div.placard.ask', null, h('h2', null, tr('Paste a deck')), box, h('div.row', null,
    h('button.primary', { onclick: () => {
      const ids = [...new Set(box.value.trim().split(/[\s,]+/))].filter((id) => CARDS[id] && !CARDS[id].token).slice(0, DECK_SIZE);
      if (!ids.length) { toast(tr('That isn’t a deck code. Copy one with “Copy code”.')); return; }
      const d: DeckList = { id: newDeckId(), name: tr('Pasted deck'), note: OWN, cards: ids, tags: suits(ids) };
      store.decks.unshift(d); save(); ask.close(); editDeck(d.id);
    } }, tr('Add deck')), h('button.quiet', { onclick: () => ask.close() }, tr('Cancel')))));
}

export const plates = (tags: Archetype[]) => h('div.nameplates', null, ...tags.map((t) => h('span.nameplate', { title: ARCHETYPES[t] }, tagName(t))));

/** The bookcase. Regular and Online take a book off it to play with; Build decks takes one to change it, or starts a new one. */
export function shelvesScreen(place: 'regular' | 'online' | 'decks'): HTMLElement {
  const build = place === 'decks', online = place === 'online';
  const root = h(`main.library${build ? '.building' : ''}` as 'main');
  const desk = h('aside.desk', { 'aria-label': tr('The deck you took') });
  const books = new Map<HTMLElement, string>();
  // A new player only has the decks that have been won so far.
  const path = store.onboarding;
  if (store.deck !== RANDOM && !canPlay(findDeck(store.deck))) store.deck = leadOf(path!).id;
  const fallback = () => (store.decks[0] ?? STARTER_DECKS[0]).id;
  let taken = !build ? (store.deck === RANDOM ? RANDOM : findDeck(store.deck).id)
    : allDecks().find((d) => d.id === onDesk)?.id ?? (onDesk === 'new' || store.deck === RANDOM ? fallback() : findDeck(store.deck).id);

  /** What the bookcase is searched for: decks with a card of that name, and decks with paintings from your museum. */
  let wanted = '', shown = false;
  const searching = () => shown || !!wanted;
  const has = (id: string) => (!wanted || bare(CARDS[id].name).includes(wanted)) && (!shown || onShow(store.museum, id));
  const fits = (d: DeckList) => (!wanted || d.cards.some((id) => bare(CARDS[id].name).includes(wanted))) && (!shown || d.cards.some((id) => onShow(store.museum, id)));
  const visiting = (d: DeckList) => d.cards.filter((id) => onShow(store.museum, id)).length;

  const take = (id: string) => {
    taken = id;
    if (build) onDesk = id;
    const d = id === RANDOM ? null : findDeck(id);
    // A deck that isn't finished can be looked at here, but not played.
    if (!build && (!d || (isReady(d) && canPlay(d)))) { store.deck = id; save(); if (online) bring(); }
    desk.classList.add('open');
    mark(); lay();
  };
  const mark = () => books.forEach((id, el) => { el.classList.toggle('taken', id === taken); el.setAttribute('aria-pressed', String(id === taken)); });

  function book(d: DeckList): HTMLElement {
    const n = hash(d.id), mine = isMine(d), shut = !canPlay(d), left = DECK_SIZE - d.cards.length, tall = (86 + (n >>> 5) % 15) / 100, thick = 44 + (n >>> 9) % 12;
    // The label is glued on inside the edges of the spine, on a shelf 214 pixels high.
    const size = spineFit(d.name, 214 * tall * 0.89 - 28 - (shown || shut ? 30 : 0), thick * 0.7, 18);
    const b = h(`button.book${mine ? '.mine' : ''}${left ? '.part' : ''}${shut ? '.shut' : ''}` as 'button', {
      'aria-label': [d.name, mine && tr('Your own deck'), shut && tr('Not open yet'), tagNames(d.tags), left && trn(left, 'Needs {n} more card', 'Needs {n} more cards'), shown && trn(visiting(d), '{n} card from your museum', '{n} cards from your museum')].filter(Boolean).join('. '), onclick: () => take(d.id),
      style: `--spine:url('/ui/books/${binding(d)}.webp');--tall:${tall};--thick:${thick}px;--leather:${LEATHERS[(n >>> 13) % LEATHERS.length]}`,
    }, h('span.title', { style: `font-size:${size.toFixed(1)}px` }, d.name), shown ? h('span.held', { 'aria-hidden': 'true' }, String(visiting(d))) : shut ? h('span.padlock', { 'aria-hidden': 'true' }, icon('lock')) : null);
    books.set(b, d.id);
    return b;
  }
  const group = (plate: string, title: string, items: HTMLElement[]) => h('section.group', { 'aria-label': plate }, h('div.books', null, ...items), h('span.nameplate', { title }, plate));

  function shelves(): HTMLElement {
    books.clear();
    const first = build
      ? h('button.book.blank', { onclick: () => editDeck('new') }, h('span.title', null, tr('Create new deck')))
      : h('button.lucky', { onclick: () => take(RANDOM) }, h('img', { src: '/ui/florin.webp', alt: '' }), h('span', null, tr('Random deck')));
    if (!build) books.set(first, RANDOM);
    // While there's a deck to win with, it stands at the front.
    const front = path ? [book(leadOf(path))] : [first, ...store.decks.map(book)];
    const all = allDecks();
    if (searching()) {
      books.clear();
      const found = all.filter(fits);
      if (shown) found.sort((a, b) => visiting(b) - visiting(a));
      const none = shown && !store.museum.show.length ? tr('No paintings hang in your museum right now.') : wanted && !Object.values(CARDS).some((c) => !c.token && bare(c.name).includes(wanted)) ? tr('There’s no card with that name.') : tr('No deck has that.');
      return h('div.case.found', null, h('div.ledge.own', null, found.length ? group(trn(found.length, '{n} deck', '{n} decks'), shown ? tr('Most paintings from your museum first') : tr('Decks with that card'), found.map(book)) : h('p.hint', null, none)));
    }
    const portrait = h('span.portrait', { 'aria-hidden': 'true' }, h('span.frame', null, h('img', { src: artUrl('the-librarian'), alt: '' })));
    infoFor(portrait, () => ({ def: CARDS['the-librarian'] }));
    return h('div.case', null,
      h('div.ledge.own', null, path ? group(tr('Next to win with'), goal(), front) : group(tr('Your decks'), tr('Decks you’ve built, copied, pasted or drafted'), front),
        path ? h('div.road', null, h('p', null, goal()), h('p.hint', null, progress())) : store.decks.length ? null : h('p.hint', null, build ? tr('The decks you build will stand here.') : tr('Decks you make in Build decks will stand here.')),
        path && openDecks().length > 1 ? first : null),
      ...SHELVES.map((pair) => h('div.ledge', null, ...pair.map((tag) => group(tagName(tag), ARCHETYPES[tag], standing(all, tag).map(book))))),
      h('div.ledge.spare', null, portrait));
  }

  /** The book you took, open on the desk beside the case. */
  function lay(): void {
    const d = taken === RANDOM ? null : findDeck(taken), key = d && !canPlay(d) ? keyTo(d) : null, mine = !!d && isMine(d), who = d && rivalOf(d), left = d ? DECK_SIZE - d.cards.length : 0;
    // On a phone the desk is a drawer along the bottom: closed it shows the title, open it shows everything.
    const shut = h('button.quiet.shut-desk', { onclick: () => desk.classList.remove('open') }, tr('Back to the shelves'));
    const look = h('button.quiet.open-desk', { onclick: () => desk.classList.add('open') }, tr('Look inside'));
    const about: (HTMLElement | null)[] = [
      h('h2', null, d ? d.name : tr('Random deck')), d?.tags.length ? plates(d.tags) : null, who && h('p.played-by', null, tr('{painter} plays this deck.', { painter: who.name })),
      h('p.about', null, key ? tr('This one is still locked. Win a match with {deck} to open it.', { deck: key.deck.name }) : !d ? tr('Take a book with your eyes shut. A different deck each match.') : left ? tr('{cards} of {decksize} cards. It needs {left} more before you can play it.', { cards: d.cards.length, decksize: DECK_SIZE, left }) : tr(d.note)),
      tray(key ? null : d && d.cards, searching() ? has : undefined),
    ];
    const open = () => { if (d) editDeck(d.id); };
    const against = build || key ? null : online ? meeting(d, root, lay) : h('div.against', null, h('h2', null, tr('Your opponent')), h('p.hint', null, tr('One of the painters, with a deck of their own.')), h('div.row', null, difficulty(lay)));
    const act = build
      ? h('div.row.act', null, look,
        h('button.primary.large', { onclick: open }, mine ? tr('Edit this deck') : tr('Edit a copy')),
        h('button.quiet', { disabled: !!left, onclick: () => { store.deck = taken; save(); location.hash = '#regular'; } }, tr('Play this deck')),
        h('button.quiet', { onclick: () => { if (d) void copyCode(d); } }, tr('Copy code')),
        mine ? h('button.quiet', { onclick: () => askDelete(d, () => { if (store.deck === d.id) { store.deck = STARTER_DECKS[0].id; save(); } taken = fallback(); draw(); }) }, tr('Delete')) : null)
      : key ? h('div.row.act', null, look, h('button.primary.large', { onclick: () => take(canPlay(key.deck) ? key.deck.id : leadOf(path!).id) }, tr('Take {deck}', { deck: (canPlay(key.deck) ? key.deck : leadOf(path!)).name })))
      : h('div.row.act', null, look, left ? h('button.primary.large', { onclick: open }, tr('Finish this deck')) : online ? null : h('button.primary.large', { onclick: () => { location.hash = '#match'; } }, tr('Start match')));
    desk.replaceChildren(...[shut, h('div.desk-body', null, ...about, against), act].filter((x) => x !== null));
  }

  const wall = h('div.shelves');
  const search = () => { wanted = bare(box.value.trim()); wall.replaceChildren(shelves()); wall.scrollTop = 0; mark(); lay(); };
  const box = h('input', { type: 'search', placeholder: tr('Find decks with a card'), 'aria-label': tr('Find decks with a card'), oninput: search });
  const hung: HTMLElement = museumButton(() => { shown = !shown; hung.setAttribute('aria-pressed', String(shown)); search(); });
  hung.title = tr('Only decks with paintings from your museum, most of them first');
  const finder = h('div.finder', null, box, hung);

  function draw(): void {
    const y = wall.isConnected ? wall.scrollTop : undefined;
    wall.replaceChildren(shelves());
    root.replaceChildren(build ? signs(tr('Build decks'), '#menu', finder, h('button.quiet', { onclick: pasteCode }, tr('Paste a deck code'))) : signs(online ? tr('Online match') : tr('Regular match'), '#play', finder), h('div.library-body', null, wall, desk));
    mark(); lay();
    if (y !== undefined) wall.scrollTop = y;
    // Walk to the shelf your deck stands on. A first visit to Build decks starts at the top, where the blank book is.
    else if (!build || onDesk) requestAnimationFrame(() => { const el = [...books].find(([, id]) => id === taken)?.[0].closest<HTMLElement>('.ledge'); if (el) el.scrollIntoView({ block: 'nearest' }); });
  }
  draw();
  return root;
}
