import { tr, trn } from '../lang';
import { CARDS } from '../engine/cards';
import { ARCHETYPES, type DeckList, SHELVES, standing, STARTER_DECKS } from '../engine/decks';
import { suits } from '../engine/draft';
import { type Archetype, DECK_SIZE } from '../engine/types';
import { artUrl, infoFor } from './card';
import { askFirst, calm, h, modal, toast } from './dom';
import { icon } from './icons';
import { bare, museumButton } from './filters';
import { ems, spineFit } from './fit';
import { difficulty, signs, tray } from './menu';
import { onShow } from './idle';
import { goal, progress } from './onboard';
import { bring, inLobby, meeting } from './online';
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

/** A place in the bookcase: an archetype, or the one with your own decks. */
type Bay = Archetype | 'yours';
/** The one you've walked up to, kept while you're away editing one of its decks. */
let stood: Bay | null = null;
export const leaveShelf = (): void => { stood = null; };
const decksOf = (bay: Bay) => (bay === 'yours' ? store.decks : standing(allDecks(), bay));

const BIGGEST = 290;
/** As many as there's room for beside the book in front. */
const SPINES = 7;
/** The biggest books that fit on a shelf this wide and tall, and how many go in a row. When there are too many to see at once, the shelf scrolls. */
function shelve(n: number, wide: number, tall: number): { cols: number; w: number } {
  const across = (cols: number) => wide / cols - 34;
  let best = { cols: 1, w: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const w = Math.floor(Math.min(BIGGEST, across(cols), (tall / Math.ceil(n / cols) - 64) * 0.75));
    if (w >= best.w) best = { cols, w };
  }
  if (best.w >= 112) return best;
  const cols = Math.max(2, Math.round(wide / 158));
  return { cols, w: Math.floor(Math.min(BIGGEST, across(cols))) };
}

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

/**
 * The bookcase. Every archetype has a compartment of the same size, so the whole case is seen at once. Walk up to one and its decks face you.
 * Regular and Online take a book off it to play with; Build decks takes one to change it, or starts a new one.
 */
export function shelvesScreen(place: 'regular' | 'online' | 'decks'): HTMLElement {
  const build = place === 'decks', online = place === 'online';
  const root = h(`main.library${build ? '.building' : ''}` as 'main');
  const desk = h('aside.desk', { 'aria-label': tr('The deck you took') });
  const books = new Map<HTMLElement, string>(), bays = new Map<Bay | 'random', HTMLElement>();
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

  /** The place in the case that the deck on the desk came from. */
  const home = (id: string): Bay | 'random' => { if (id === RANDOM) return 'random'; const d = findDeck(id); return isMine(d) ? 'yours' : d.tags[0]; };
  let from: Bay | 'random' = stood && decksOf(stood).some((d) => d.id === taken) ? stood : home(taken);
  const take = (id: string) => {
    taken = id; from = stood && !searching() ? stood : home(id);
    if (build) onDesk = id;
    const d = id === RANDOM ? null : findDeck(id);
    // A deck that isn't finished can be looked at here, but not played.
    if (!build && (!d || (isReady(d) && canPlay(d)))) { store.deck = id; save(); if (online) bring(); }
    desk.classList.add('open');
    mark(); lay();
  };
  const mark = () => {
    books.forEach((id, el) => { el.classList.toggle('taken', id === taken); el.setAttribute('aria-pressed', String(id === taken)); });
    bays.forEach((el, bay) => el.classList.toggle('lit', bay === from));
  };

  const style = (d: DeckList) => { const n = hash(d.id); return `--spine:url('/ui/books/${binding(d)}.webp');--leather:${LEATHERS[(n >>> 13) % LEATHERS.length]};--tall:${(84 + (n >>> 5) % 15) / 100};--thick:${(100 + (n >>> 9) % 60) / 100}`; };
  /**
   * The front of a book: a painting bound in leather. A small one in the case has no title, and uses the small picture made by tools/covers.mjs.
   * On an open shelf that one is there at once, and the painting itself comes over it as soon as it's ready.
   */
  function cover(d: DeckList | null, small: boolean, ...on: (HTMLElement | null)[]): HTMLElement {
    const art = d && coverOf(d), ready = !!d && !!rivalOf(d), quick = `./ui/covers/${art}.webp`;
    return h('span.cover', null, ready ? h('img.art', { src: quick, alt: '', draggable: 'false', decoding: 'sync' }) : null, art && !(small && ready) ? h('img.art', { src: artUrl(art), alt: '', draggable: 'false', decoding: 'async' }) : null, ...on);
  }
  /** The label's size is part of the cover's width, so it grows with the book. */
  const label = (name: string) => h('span.title', { style: `font-size:${spineFit(name, 70, 32, 12.5).toFixed(2)}cqw` }, name);

  /** A deck on an open shelf, turned to show its cover. */
  function book(d: DeckList): HTMLElement {
    const mine = isMine(d), shut = !canPlay(d), left = DECK_SIZE - d.cards.length;
    const b = h(`button.book${mine ? '.mine' : ''}${left ? '.part' : ''}${shut ? '.shut' : ''}` as 'button', {
      'aria-label': [d.name, mine && tr('Your own deck'), shut && tr('Not open yet'), tagNames(d.tags), left && trn(left, 'Needs {n} more card', 'Needs {n} more cards'), shown && trn(visiting(d), '{n} card from your museum', '{n} cards from your museum')].filter(Boolean).join('. '),
      onclick: () => take(d.id), style: style(d),
    }, h('span.turn', null, h('i.side'), cover(d, false, label(d.name), shown ? h('span.held', { 'aria-hidden': 'true' }, String(visiting(d))) : shut ? h('span.padlock', { 'aria-hidden': 'true' }, icon('lock')) : null)));
    books.set(b, d.id);
    return b;
  }
  const blank = () => h('button.book.blank', { onclick: () => editDeck('new'), 'aria-label': tr('Create new deck') }, h('span.turn', null, h('i.side'), cover(null, false, h('img.brush', { src: './ui/pointer-moran.webp', alt: '' }), label(tr('Create new deck')))));

  /** One compartment of the case: a brass plate, one book facing you, and the others beside it. */
  function cubby(plate: string, about: string, inside: (HTMLElement | null)[], onclick: () => void, kind = ''): HTMLElement {
    return h(`button.cubby${kind}` as 'button', { onclick, title: about, 'aria-label': `${plate}. ${about}` }, h('span.niche', null, ...inside), h('span.nameplate', { style: `--ems:${ems(plate).toFixed(2)}` }, plate));
  }
  function bayOf(bay: Bay, plate: string, about: string): HTMLElement {
    const decks = decksOf(bay), shut = !!decks.length && !decks.some(canPlay);
    // In front stands the deck you've taken, or else the one that explains the archetype best, if it's open.
    const leads = decks.filter((d) => PATH.some(([, id]) => id === d.id)), front = (bay === from && decks.find((d) => d.id === taken)) || leads.find(canPlay) || decks.find(canPlay) || leads[0] || decks[0];
    const el = cubby(plate, [about, decks.length && trn(decks.length, '{n} deck', '{n} decks'), shut && tr('Not open yet')].filter(Boolean).join(' '), [
      front ? h('span.front', { style: style(front) }, cover(front, true)) : null, ...decks.filter((d) => d !== front).slice(0, SPINES).map((d) => h(`i.spine${canPlay(d) ? '' : '.shut'}` as 'i', { style: style(d) })),
      shut ? h('span.padlock', { 'aria-hidden': 'true' }, icon('lock')) : null], () => walkUp(bay), `${shut ? '.shut' : ''}${decks.length > 1 && decks.length < 5 ? '.leaning' : ''}`);
    bays.set(bay, el);
    return el;
  }

  /** The whole bookcase, one place for every archetype. */
  function bookcase(): HTMLElement {
    const only = path && openDecks().length < 2;
    const random = cubby(tr('Random deck'), tr('Take a book with your eyes shut. A different deck each match.'), [h('img', { src: './ui/florin.webp', alt: '' })], () => take(RANDOM), '.lucky');
    if (only) { random.classList.add('shut'); (random as HTMLButtonElement).disabled = true; }
    const lead = path && leadOf(path);
    const next = lead && cubby(tr('Next to win with'), lead.name, [h('span.front', { style: style(lead) }, cover(lead, true))], () => take(lead.id), '.next');
    if (next) books.set(next, lead.id);
    if (!build) bays.set('random', random);
    return h('div.case', null,
      next ?? bayOf('yours', tr('Your decks'), tr('Decks you’ve built, copied, pasted or drafted')),
      build ? cubby(tr('Create new deck'), '', [h('span.front', { style: '--spine:url(\'/ui/books/7.webp\')' }, cover(null, false, h('img.brush', { src: './ui/pointer-moran.webp', alt: '' })))], () => editDeck('new'), '.blank') : random,
      ...SHELVES.map((tag) => bayOf(tag, tagName(tag), ARCHETYPES[tag])));
  }

  /** Books facing you on a shelf of their own, as many to a row as fit. */
  function display(head: (HTMLElement | null)[], items: HTMLElement[], none: HTMLElement | null): HTMLElement {
    const racks = h('div.racks'), el = h('div.case.near', null, h('header', null, ...head), racks);
    if (!items.length) racks.append(h('div.rack', null, none));
    let had = '';
    fitting = () => {
      if (!items.length) return;
      // On a phone the page scrolls instead of the shelf, so there's no height to fit into.
      const page = getComputedStyle(wall).overflowY === 'visible', { cols, w } = shelve(items.length, racks.clientWidth, page ? 0 : wall.clientHeight - racks.offsetTop - 34);
      if (had === `${cols} ${w}`) return;
      had = `${cols} ${w}`;
      el.style.setProperty('--w', `${w}px`);
      racks.replaceChildren(...Array.from({ length: Math.ceil(items.length / cols) }, (_, i) => h('div.rack', null, ...items.slice(i * cols, (i + 1) * cols))));
    };
    return el;
  }
  function shelf(bay: Bay): HTMLElement {
    const mine = bay === 'yours', plate = mine ? tr('Your decks') : tagName(bay), about = mine ? tr('Decks you’ve built, copied, pasted or drafted') : ARCHETYPES[bay];
    const items = [...(mine && !path ? [blank()] : []), ...decksOf(bay).map(book)];
    const portrait = h('span.portrait', { 'aria-hidden': 'true' }, h('span.frame', null, h('img', { src: artUrl('the-librarian'), alt: '' })));
    infoFor(portrait, () => ({ def: CARDS['the-librarian'] }));
    return display([h('span.nameplate', null, plate), h('p', null, about), h('button.quiet.to-case', { onclick: stepAway }, tr('Back to the shelves'))], items,
      h('div.bare-shelf', null, portrait, h('p', null, tr('Decks you make in Build decks will stand here.'))));
  }
  function found(): HTMLElement {
    const list = allDecks().filter(fits);
    if (shown) list.sort((a, b) => visiting(b) - visiting(a));
    const none = shown && !store.museum.up.some(Boolean) ? tr('No paintings hang in your museum right now.') : wanted && !Object.values(CARDS).some((c) => !c.token && bare(c.name).includes(wanted)) ? tr('There’s no card with that name.') : tr('No deck has that.');
    return display(list.length ? [h('span.nameplate', null, trn(list.length, '{n} deck', '{n} decks')), h('p', null, shown ? tr('Most paintings from your museum first') : tr('Decks with that card'))] : [], list.map(book), h('p.bare-shelf', null, none));
  }

  function shelves(): HTMLElement[] {
    books.clear(); bays.clear(); fitting = () => {};
    if (searching()) return [found()];
    if (stood) return [shelf(stood)];
    return [path ? h('div.road', null, h('p', null, goal()), h('p.hint', null, progress())) : null, bookcase()].filter((x) => x !== null);
  }
  /** Where something is on the wall, to walk towards it or away from it. */
  const spot = (el: Element | undefined) => { const w = wall.getBoundingClientRect(), r = (el ?? wall).getBoundingClientRect(); return `${r.left + r.width / 2 - w.left}px ${r.top + r.height / 2 - w.top}px`; };
  /** Up to one compartment. Its books turn from their spines to their covers. */
  function walkUp(bay: Bay): void {
    const origin = spot(bays.get(bay));
    stood = bay;
    fillWall(); sound.stepUp();
    if (wall.scrollTop) wall.scrollTop = 0; else if (scrollY) scrollTo(0, 0);
    const near = wall.lastElementChild as HTMLElement;
    ([...books].find(([, id]) => id === taken)?.[0] ?? near.querySelector<HTMLElement>('.book') ?? near.querySelector<HTMLElement>('.to-case'))?.focus({ preventScroll: true });
    if (calm.matches) return;
    near.style.transformOrigin = origin;
    near.animate([{ opacity: 0, transform: 'scale(.55)' }, { opacity: 1, offset: 0.5 }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.7,.3,1)' });
    near.querySelectorAll('.turn').forEach((el, i) => el.animate([{ transform: 'rotateY(86deg)' }, {}], { duration: 460, delay: 70 + Math.min(i, 12) * 35, easing: 'cubic-bezier(.25,.8,.35,1)', fill: 'backwards' }));
  }
  /** And back, to see the whole case again. */
  function stepAway(): void {
    const bay = stood!;
    stood = null;
    fillWall(); sound.stepUp();
    const el = bays.get(bay), all = wall.lastElementChild as HTMLElement;
    el?.scrollIntoView({ block: 'nearest' }); el?.focus({ preventScroll: true });
    if (calm.matches) return;
    all.style.transformOrigin = spot(el);
    all.animate([{ opacity: 0, transform: 'scale(1.5)' }, { opacity: 1, offset: 0.6 }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,.7,.3,1)' });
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
        h('button.quiet', { disabled: !!left, onclick: () => { store.deck = taken; save(); location.hash = inLobby() ? '#online' : '#regular'; } }, inLobby() ? tr('Take it to the lobby') : tr('Play this deck')),
        h('button.quiet', { onclick: () => { if (d) void copyCode(d); } }, tr('Copy code')),
        mine ? h('button.quiet', { onclick: () => askDelete(d, () => { if (store.deck === d.id) { store.deck = STARTER_DECKS[0].id; save(); } taken = fallback(); draw(); }) }, tr('Delete')) : null)
      : key ? h('div.row.act', null, look, h('button.primary.large', { onclick: () => take(canPlay(key.deck) ? key.deck.id : leadOf(path!).id) }, tr('Take {deck}', { deck: (canPlay(key.deck) ? key.deck : leadOf(path!)).name })))
      : h('div.row.act', null, look, left ? h('button.primary.large', { onclick: open }, tr('Finish this deck')) : online ? null : h('button.primary.large', { onclick: () => { location.hash = '#match'; } }, tr('Start match')));
    // What you and a friend can do stays in view under the deck, like the button that starts any other match.
    desk.replaceChildren(...[shut, h('div.desk-body', null, ...about, online ? null : against), online ? against : null, act].filter((x) => x !== null));
  }

  const wall = h('div.shelves');
  let fitting = () => {};
  new ResizeObserver(() => fitting()).observe(wall);
  function fillWall(): void {
    wall.replaceChildren(...shelves());
    fitting(); mark();
    // The arrow by the title, Escape and the right mouse button first step back from a shelf, and only then leave the room.
    const out = root.querySelector<HTMLAnchorElement>('.way-out'), near = !!stood && !searching(), way = near ? tr('Back to the shelves') : build ? tr('Main menu') : tr('Back to Play');
    if (!out) return;
    out.onclick = near ? (e) => { e.preventDefault(); stepAway(); } : null;
    out.setAttribute('aria-label', way); out.title = tr('{way} (right-click or Esc)', { way });
  }
  const search = () => { wanted = bare(box.value.trim()); fillWall(); wall.scrollTop = 0; lay(); };
  const box = h('input', { type: 'search', placeholder: tr('Find decks with a card'), 'aria-label': tr('Find decks with a card'), oninput: search });
  const hung: HTMLElement = museumButton(() => { shown = !shown; hung.setAttribute('aria-pressed', String(shown)); search(); });
  hung.title = tr('Only decks with paintings from your museum, most of them first');
  const finder = h('div.finder', null, box, hung);

  function draw(): void {
    const y = wall.isConnected ? wall.scrollTop : undefined;
    // The deck you've changed may have left the shelf you took it from.
    if (stood && !decksOf(stood).some((d) => d.id === taken) && stood !== 'yours') stood = from === 'random' ? null : from;
    root.replaceChildren(build ? signs(tr('Build decks'), '#menu', finder, h('button.quiet', { onclick: pasteCode }, tr('Paste a deck code')), h('button.quiet', { onclick: () => { location.hash = '#test-match'; }, title: tr('Try any card on a table of your own, where you play both sides') }, tr('Testing room'))) : signs(online ? tr('Online match') : tr('Regular match'), '#play', finder), h('div.library-body', null, wall, desk));
    fillWall(); lay();
    if (y !== undefined) wall.scrollTop = y;
    else requestAnimationFrame(() => (stood ? [...books].find(([, id]) => id === taken)?.[0] : from && bays.get(from))?.scrollIntoView({ block: 'nearest' }));
  }
  draw();
  return root;
}
