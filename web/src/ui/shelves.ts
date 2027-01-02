import { tr, trn } from '../lang';
import { CARDS } from '../engine/cards';
import { ARCHETYPES, type DeckList, SHELVES, standing, STARTER_DECKS } from '../engine/decks';
import { suits } from '../engine/draft';
import { type Archetype, DECK_SIZE } from '../engine/types';
import { artUrl } from './card';
import { askFirst, h, toast } from './dom';
import { icon } from './icons';
import { bare } from './filters';
import { spineFit } from './fit';
import { tray } from './menu';
import { goal, progress } from './onboard';
import { awaited, bring, inLobby } from './online';
import { keyTo, leadOf, PATH } from './path';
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
/** The painting on the cover: whoever plays a ready-made deck, or the dearest card of its kind in one of yours. An empty deck has none yet. */
function coverOf(d: DeckList): string | undefined {
  const kin = (id: string) => (CARDS[id].tags.some((t) => d.tags.includes(t)) ? 10 : 0) + CARDS[id].cost;
  return rivalOf(d)?.face ?? d.cards.slice().sort((a, b) => kin(b) - kin(a))[0];
}
const style = (d: DeckList | null) => (d ? `--spine:url('/ui/books/${binding(d)}.webp');--leather:${LEATHERS[(hash(d.id) >>> 13) % LEATHERS.length]}` : '--spine:url(\'/ui/books/7.webp\')');
/** The front of a book: a painting bound in leather. The small picture made by tools/covers.mjs is there at once, and the painting itself comes over it as soon as it's ready. */
function cover(d: DeckList | null, title: string, ...on: (HTMLElement | null)[]): HTMLElement {
  const art = d && coverOf(d);
  return h('span.cover', null, d && rivalOf(d) ? h('img.art', { src: `./ui/covers/${art}.webp`, alt: '', draggable: 'false', decoding: 'sync' }) : null, art ? h('img.art', { src: artUrl(art), alt: '', draggable: 'false', decoding: 'async' }) : null,
    d ? null : h('img.brush', { src: './ui/pointer-moran.webp', alt: '' }),
    // The label's size is part of the cover's width, so it grows with the book.
    h('span.title', { style: `font-size:${spineFit(title, 70, 32, 12.5).toFixed(2)}cqw` }, title), ...on);
}

/** A deck as a book, turned to show its cover. Without a deck it's one with nothing in it yet. */
export function book(d: DeckList | null, onclick: () => void, { title = d?.name ?? '' } = {}): HTMLElement {
  const mine = !!d && isMine(d), shut = !!d && !canPlay(d), left = d ? DECK_SIZE - d.cards.length : 0;
  return h(`button.book${mine ? '.mine' : ''}${left ? '.part' : ''}${shut ? '.shut' : ''}${d ? '' : '.blank'}` as 'button', {
    'aria-label': [title, mine && tr('Your own deck'), shut && tr('Not open yet'), d && tagNames(d.tags), left && trn(left, 'Needs {n} more card', 'Needs {n} more cards')].filter(Boolean).join('. '),
    onclick, style: style(d),
  }, h('span.turn', null, h('i.side'), cover(d, title, shut ? h('span.padlock', { 'aria-hidden': 'true' }, icon('lock')) : null)));
}
/** The deck you play with, as a book. A random one is up to the coin. */
export const bookInHand = (onclick: () => void): HTMLElement => (store.deck === RANDOM
  ? h('button.book.tossed', { 'aria-label': tr('Random deck'), onclick }, h('img', { src: './ui/florin.webp', alt: '' })) : book(findDeck(store.deck), onclick));

/** The deck you've just been working on. It's the one you've taken when you come back to the shelves. */
let edited = '';
export const leaveOpen = (id: string) => { edited = id; };
/** Opens the editor on one of your decks, on a copy of a ready-made one, or on a blank one with 'new'. */
export const editDeck = (id: string) => { leaveOpen(id); location.hash = `#edit=${id}`; };
export async function copyCode(d: DeckList): Promise<void> {
  const code = d.cards.join(' ');
  sound.copy();
  try { await navigator.clipboard.writeText(code); toast(tr('Deck code copied.')); } catch { toast(code); }
}
export function askDelete(d: DeckList, then: () => void): void {
  askFirst(tr('Delete “{deck}”?', { deck: d.name }), tr('This can’t be undone.'), tr('Delete deck'), tr('Keep it'), () => {
    store.decks = store.decks.filter((x) => x !== d);
    if (store.deck === d.id) store.deck = STARTER_DECKS[0].id;
    save(); sound.discard(); then();
  });
}

export const plates = (tags: Archetype[]) => h('div.nameplates', null, ...tags.map((t) => h('span.nameplate', { title: ARCHETYPES[t] }, tagName(t))));

/** What the shelf under the archetypes can hold: the decks of one of them, or your own. */
type Bay = Archetype | 'yours';
/** The one you looked at last, kept while you're somewhere else. */
let bay: Bay | null = null;
export const lookAt = (tag: Archetype): void => { bay = tag; };
const decksOf = (b: Bay) => (b === 'yours' ? store.decks : standing(allDecks(), b));
/** The deck that explains an archetype best. */
const leadIn = (tag: Archetype) => STARTER_DECKS.find((d) => d.id === PATH.find(([t]) => t === tag)![1])!;

const BIGGEST = 220;
/** The biggest books that fit on shelves this wide and tall, and how many go in a row. When there are too many to see at once, the shelves scroll. */
function shelve(n: number, wide: number, tall: number): { cols: number; w: number } {
  const across = (cols: number) => wide / cols - 26;
  let best = { cols: 1, w: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const w = Math.floor(Math.min(BIGGEST, across(cols), (tall / Math.ceil(n / cols) - 64) * 0.75));
    if (w >= best.w) best = { cols, w };
  }
  if (best.w >= 96) return best;
  const cols = Math.max(2, Math.round(wide / 132));
  return { cols, w: Math.floor(Math.min(BIGGEST, across(cols))) };
}
/** A row of books on a board. If there are more than fit, the mouse wheel moves it sideways. */
function ledge(books: HTMLElement[]): HTMLElement {
  const el = h('div.ledge', null, ...books);
  el.addEventListener('wheel', (e) => { if (el.scrollWidth <= el.clientWidth || e.deltaX) return; e.preventDefault(); el.scrollLeft += e.deltaY; }, { passive: false });
  return el;
}

/** Choose a deck. Every archetype has its picture, all of them in view, and the decks of the one you press stand on the shelf below. The one you take is laid out under that, with how to play it beside it, and it's the one you play. */
export function decksPanel(tell: () => void): HTMLElement {
  const path = store.onboarding, books = new Map<HTMLElement, string>();
  let taken = store.deck === RANDOM ? RANDOM : findDeck(store.deck).id;
  const back = allDecks().find((d) => d.id === edited);
  edited = '';

  /** What the shelves are searched for: decks with a card of that name. */
  let wanted = '';
  const has = (id: string) => bare(CARDS[id].name).includes(wanted);

  /** A deck that isn't finished or isn't open can be looked at here, but not played. */
  function hold(id: string): void {
    taken = id;
    const d = id === RANDOM ? null : findDeck(id);
    if (!d || (isReady(d) && canPlay(d))) { store.deck = id; save(); bring(); }
  }
  const take = (id: string) => { hold(id); mark(); lay(); tell(); };
  if (back) hold(back.id);
  const home = (): Bay => { const d = taken === RANDOM ? STARTER_DECKS[0] : findDeck(taken); return isMine(d) && !path ? 'yours' : d.tags[0] ?? 'yours'; };
  if (!bay || back || (bay === 'yours' && path)) bay = home();
  const mark = () => {
    books.forEach((id, el) => { el.classList.toggle('taken', id === taken); el.setAttribute('aria-pressed', String(id === taken)); });
    kinds.querySelector('.lucky')?.setAttribute('aria-pressed', String(taken === RANDOM));
  };
  const stand = (d: DeckList) => { const b = book(d, () => take(d.id)); books.set(b, d.id); return b; };

  // ---- the archetypes
  function tile(name: string, about: string, art: HTMLElement, onclick: () => void, kind = ''): HTMLElement {
    return h(`button${kind}` as 'button', { title: about, 'aria-label': `${name}. ${about}`, onclick }, h('span.pic', null, art), h('span.nameplate', { style: `--n:${name.length}` }, name));
  }
  const cut = (face: string) => h('img', { src: `./ui/covers/${face}.webp`, alt: '', draggable: 'false' });
  const kinds = h('div.kinds');
  function hangKinds(): void {
    const lead = path && leadOf(path), few = !!path && openDecks().length < 2;
    const open = (b: Bay) => { bay = b; sound.stepUp(); hangKinds(); shelf(); mark(); };
    const random = tile(tr('Random deck'), tr('Take a book with your eyes shut. A different deck each match.'), h('img', { src: './ui/florin.webp', alt: '' }), () => take(RANDOM), `.lucky${few ? '.shut' : ''}`);
    (random as HTMLButtonElement).disabled = few;
    kinds.replaceChildren(
      lead ? tile(tr('Next to win with'), lead.name, cut(rivalOf(lead)!.face), () => { bay = lead.tags[0]; take(lead.id); hangKinds(); shelf(); mark(); }, '.next') : tile(tr('Your decks'), tr('Decks you’ve built, copied, pasted or drafted'), h('img', { src: artUrl('the-librarian'), alt: '', draggable: 'false' }), () => open('yours'), `.own${bay === 'yours' ? '.lit' : ''}`),
      random,
      ...SHELVES.map((tag) => {
        const shut = !decksOf(tag).some(canPlay), el = tile(tagName(tag), [ARCHETYPES[tag], trn(decksOf(tag).length, '{n} deck', '{n} decks'), shut && tr('Not open yet')].filter(Boolean).join(' '), cut(rivalOf(leadIn(tag))!.face), () => open(tag), `${shut ? '.shut' : ''}${bay === tag ? '.lit' : ''}`);
        if (shut) el.append(h('span.padlock', { 'aria-hidden': 'true' }, icon('lock')));
        return el;
      }));
  }

  // ---- the books
  const row = h('div.shelf-of'), found = h('div.turned-up');
  let fitting = () => {};
  new ResizeObserver(() => fitting()).observe(found);
  function shelf(): void {
    books.clear(); fitting = () => {};
    const looking = !!wanted;
    root.classList.toggle('looking', looking);
    kinds.hidden = row.hidden = looking; found.hidden = !looking;
    if (looking) { turnUp(); return; }
    const mine = bay === 'yours', decks = decksOf(bay!), items = [...(mine ? [book(null, () => editDeck('new'), { title: tr('Create new deck') })] : []), ...decks.map(stand)];
    row.replaceChildren(ledge(items)); row.style.setProperty('--n', String(items.length)); row.classList.toggle('many', items.length > 5);
    said.textContent = !mine ? `${ARCHETYPES[bay as Archetype]} ${trn(decks.length, '{n} deck', '{n} decks')}.` : decks.length ? tr('Decks you’ve built, copied, pasted or drafted') : tr('Decks you make in Build a deck will stand here.');
    queueMicrotask(() => [...books].find(([, id]) => id === taken)?.[0].scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  }
  /** Every deck that has what you're looking for, on shelves of its own. */
  function turnUp(): void {
    const list = allDecks().filter((d) => d.cards.some(has));
    const none = !Object.values(CARDS).some((c) => !c.token && bare(c.name).includes(wanted)) ? tr('There’s no card with that name.') : tr('No deck has that.');
    said.textContent = !list.length ? none : trn(list.length, '{n} deck has that card', '{n} decks have that card');
    const items = list.map(stand), racks = h('div.racks');
    found.replaceChildren(racks);
    if (!list.length) return;
    let had = '';
    fitting = () => {
      const { cols, w } = shelve(items.length, racks.clientWidth, found.clientHeight - racks.offsetTop);
      if (!racks.clientWidth || had === `${cols} ${w}`) return;
      had = `${cols} ${w}`;
      racks.style.setProperty('--w', `${w}px`);
      racks.replaceChildren(...Array.from({ length: Math.ceil(items.length / cols) }, (_, i) => h('div.rack', null, ...items.slice(i * cols, (i + 1) * cols))));
    };
    fitting();
  }

  // ---- the one you've taken
  const desk = h('div.in-hand'), cards = h('div.its-cards');
  function lay(): void {
    const d = taken === RANDOM ? null : findDeck(taken), key = d && !canPlay(d) ? keyTo(d) : null, mine = !!d && isMine(d), who = d && rivalOf(d), left = d ? DECK_SIZE - d.cards.length : 0;
    const instead = key && (canPlay(key.deck) ? key.deck : leadOf(path!));
    const about = key ? tr('This one is still locked. Win a match with {deck} to open it.', { deck: key.deck.name }) : !d ? tr('Take a book with your eyes shut. A different deck each match.') : left ? tr('{cards} of {decksize} cards. It needs {left} more before you can play it.', { cards: d.cards.length, decksize: DECK_SIZE, left }) : tr(d.note);
    cards.replaceChildren(tray(key ? null : d && d.cards, wanted ? has : undefined));
    desk.replaceChildren(
      h('header', null, h('h2', null, d ? d.name : tr('Random deck')), d?.tags.length ? plates(d.tags) : null, who ? h('p.played-by', null, tr('{painter} plays this deck.', { painter: who.name })) : null),
      h('p.about', null, about), h('div.row', null,
        instead ? h('button.primary.large', { onclick: () => { bay = instead.tags[0]; take(instead.id); hangKinds(); shelf(); mark(); } }, tr('Take {deck}', { deck: instead.name }))
          : left ? h('button.primary.large', { onclick: () => editDeck(d!.id) }, tr('Finish this deck'))
            : inLobby() || awaited() ? h('button.primary.large', { onclick: () => { location.hash = '#online'; } }, inLobby() ? tr('Take it to the lobby') : tr('Back to your code'))
              : h('button.primary.large', { onclick: () => { location.hash = '#match'; } }, tr('Start match')),
        d && !path && !left ? h('button.quiet', { onclick: () => editDeck(d.id) }, mine ? tr('Edit this deck') : tr('Edit a copy')) : null,
        d && !key && d.cards.length ? h('button.quiet', { onclick: () => void copyCode(d) }, tr('Copy code')) : null,
        mine ? h('button.quiet', { onclick: () => askDelete(d, () => { take(store.deck); shelf(); mark(); }) }, tr('Delete')) : null));
  }

  const search = () => { wanted = bare(box.value.trim()); shelf(); mark(); lay(); };
  /** What the shelf holds, in a line. */
  const said = h('p.hint');
  const box = h('input', { type: 'search', placeholder: tr('Find decks with a card'), 'aria-label': tr('Find decks with a card'), oninput: search });
  const root = h('div.hold.decking', null, h('div.finder', null, box, said), path ? h('p.hint', { title: progress() }, goal()) : null, kinds, h('div.two-sides', null, h('div', null, row, found, cards), desk));
  hangKinds(); shelf(); lay(); mark();
  return root;
}

/** Build a deck: from nothing, from the one you play, from a code, or go on with one of yours. */
export function buildPanel(): HTMLElement {
  const now = store.deck === RANDOM ? STARTER_DECKS[0] : findDeck(store.deck), others = store.decks.filter((d) => d !== now);
  const start = (b: HTMLElement, text: string) => h('div.start', null, b, h('p', null, text));
  const box = h('input', { 'aria-label': tr('Deck code'), placeholder: tr('Paste a deck code'), onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') paste(); } });
  function paste(): void {
    const ids = [...new Set(box.value.trim().split(/[\s,]+/))].filter((id) => CARDS[id] && !CARDS[id].token).slice(0, DECK_SIZE);
    if (!ids.length) { sound.blocked(); toast(tr('That isn’t a deck code. Copy one with “Copy code”.')); return; }
    const d: DeckList = { id: newDeckId(), name: tr('Pasted deck'), note: OWN, cards: ids, tags: suits(ids) };
    store.decks.unshift(d); save(); editDeck(d.id);
  }
  return h('div.hold.building', null, h('h2', null, tr('Build a deck')), h('p.lead', null, tr('{decksize} cards, all different. Every card in the game is yours to use from the start.', { decksize: DECK_SIZE })),
    h('div.starts', null, start(book(null, () => editDeck('new'), { title: tr('Create new deck') }), tr('Start from nothing')), start(book(now, () => editDeck(now.id)), isMine(now) ? tr('Change the deck you play') : tr('Copy the deck you play'))),
    others.length ? h('h3', null, tr('Your decks')) : null, others.length ? ledge(others.map((d) => book(d, () => editDeck(d.id)))) : null,
    h('div.row.paste', null, box, h('button.quiet', { onclick: paste }, tr('Add deck'))));
}
