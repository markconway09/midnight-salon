import type { Level } from '../engine/bot';
import { artUrl, back, describe, face, showCard, tipFor } from './card';
import { h } from './dom';
import { draftNote } from './draft';
import { icon } from './icons';
import { hung, rankOf, RANKS } from './meta';
import { purse } from './museum';
import { options } from './options';
import { save, store } from './store';
import { CARDS } from '../engine/cards';

export const rail = (href: string, where: string, title: string, rest: (Node | null)[] = []) =>
  h('header.topbar', null, h('a.quiet.button', { href }, where), h('h1', null, title), ...rest,
    h('button.round.end', { 'aria-label': 'Options', title: 'Options', onclick: () => options() }, icon('gear')));
export const topbar = (title: string, ...rest: (Node | null)[]) => rail('#menu', 'Main menu', title, rest);
/** The same, for the screens behind the Play menu. */
export const backbar = (title: string, ...rest: (Node | null)[]) => rail('#play', 'Back', title, rest);

const picture = (art: string) => h('span.frame', null, h('img', { src: artUrl(art), alt: '' }));
const hang = (href: string, art: string, title: string, text: string) =>
  h('a.hanging', { href }, picture(art), h('span.placard', null, h('b', null, title), h('span', null, text)));

export function menuScreen(): HTMLElement {
  const { won, lost, drawn } = store.record;
  return h('main.menu', null,
    h('header.masthead', null, h('h1', null, 'Midnight Salon'),
      h('p', null, 'The museum is shut, the paintings are awake, and there are three rooms to win before dawn.')),
    h('nav.wall', { 'aria-label': 'Main menu' },
      hang('#play', 'night-watch', 'Play', 'Six hours, three rooms, one opponent.'),
      hang('#decks', 'connoisseur', 'Build decks', 'Browse the shelves, or make a deck of your own.'),
      hang('#museum', 'painter-at-work', 'Your museum', 'Spend your winnings on paintings.'),
      hang('#compendium', 'the-librarian', 'Compendium', 'Every card, room and rule.')),
    h('footer.record', null, purse(),
      h('span', null, h('b', null, store.museum.name), ` is a ${RANKS[rankOf(store.museum)].name} with ${hung(store.museum)} ${hung(store.museum) === 1 ? 'painting' : 'paintings'}`),
      won + lost + drawn ? h('span', null, `Won ${won}, lost ${lost}${drawn ? `, drew ${drawn}` : ''}`) : null,
      h('button.round.end', { 'aria-label': 'Options', title: 'Options', onclick: () => options() }, icon('gear'))));
}

const LEVELS: [Level, string, string, string][] = [
  ['visitor', 'The Visitor', 'Plays on instinct and never retreats.', 'schoolboy'],
  ['critic', 'The Critic', 'Plans ahead and knows when to fold.', 'print-collector'],
  ['curator', 'The Curator', 'Tests every option. Raises when it smells a win.', 'rune-wanderer'],
];

/** The second menu: ways to play. Online is still behind its curtain. */
export function playScreen(): HTMLElement {
  const shut = h('button.hanging.shut', { disabled: true }, h('span.frame', null, h('img', { src: artUrl('two-ambassadors'), alt: '' }), h('i.veil')),
    h('span.placard', null, h('b', null, 'Online'), h('span', null, 'Matches against friends. This room isn’t open yet.')));
  return h('main.modes', null, topbar('Play'), h('nav.wall', { 'aria-label': 'Ways to play' },
    hang('#regular', 'card-players', 'Regular', 'Bring a deck of your own, or one off the shelf.'),
    hang('#draft', 'draughtsman', 'Draft', draftNote(store.draft)), shut));
}

/** A deck laid out in a velvet tray. Without a deck it's twelve cards face down. */
export const tray = (ids: string[] | null) => h('div.fan.tray', null, ...(ids
  ? ids.slice().sort((a, b) => CARDS[a].cost - CARDS[b].cost).map((id) => {
    const def = CARDS[id], b = h('button.card.small', { 'aria-label': describe(def), onclick: () => showCard(def) }, face(def));
    tipFor(b, () => ({ def }));
    return b;
  })
  : Array.from({ length: 12 }, () => h('div.card.small', null, back()))));

export const rivals = (redraw: () => void) => h('div.levels', { role: 'radiogroup', 'aria-label': 'Your opponent' }, ...LEVELS.map(([id, name, note, art]) => h('button.rival', {
  role: 'radio', 'aria-checked': String(store.level === id), onclick: () => { store.level = id; save(); redraw(); },
}, h('span.frame', null, h('img', { src: artUrl(art), alt: '' })), h('b', null, name), h('span', null, note))));
