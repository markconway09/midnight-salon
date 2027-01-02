import { tr } from '../lang';
import { back, describe, face, type Numbers, showCard, tipFor } from './card';
import { h } from './dom';
import { icon } from './icons';
import { levelName, options } from './options';
import { store } from './store';
import { type CardDef, CARDS } from '../engine/cards';

/** The way to the options. */
export const gear = () => h('button.round.end.gear', { 'aria-label': tr('Options'), title: tr('Options'), onclick: () => options() }, icon('gear'));

const BEFORE = () => ({ '#drafts': tr('Back to Play'), '#decks': tr('Back to Decks'), '#wall': tr('Back to the gallery') });
/** What every screen has: a small arrow to the one before it, its name, and whatever goes with it. Escape and the right mouse button go back too. */
export const signs = (title: string, before: keyof ReturnType<typeof BEFORE>, ...rest: (Node | null)[]) => {
  const way = BEFORE()[before];
  const bar = h('header.signs', null, h('a.way-out', { href: before, 'aria-label': way, title: tr('{way} (right-click or Esc)', { way }) }, icon('arrow')), h('h1.sign', null, title), ...rest, gear());
  // It stays in view, and what stays in view below it (the filters) has to know how tall it is.
  new ResizeObserver(() => bar.parentElement?.style.setProperty('--signs', `${bar.offsetHeight}px`)).observe(bar);
  return bar;
};

/** A deck laid out in a velvet tray. Without a deck it's twelve cards face down. The cards you're looking for stand out. In a draft some cards have been enhanced, and have numbers of their own. */
export const tray = (ids: string[] | null, wanted?: (id: string) => boolean, numbers: (id: string) => Numbers | undefined = () => undefined, as: (id: string) => CardDef = (id) => CARDS[id]) => h('div.fan.tray', null, ...(ids
  ? ids.slice().sort((a, b) => (numbers(a)?.cost ?? CARDS[a].cost) - (numbers(b)?.cost ?? CARDS[b].cost)).map((id) => {
    const def = as(id), n = numbers(id), b = h('button.card.small', { 'aria-label': describe(def, n), onclick: () => showCard(def, n) }, face(def, n));
    if (wanted) b.classList.add(wanted(id) ? 'wanted' : 'faded');
    tipFor(b, () => ({ def, n }));
    return b;
  })
  : Array.from({ length: 12 }, () => h('div.card.small', null, back()))));

/** How hard bots play, and the way to change it. */
export const difficulty = (redraw: () => void) => h('button.quiet', { onclick: () => options(redraw) }, tr('Difficulty: {level}', { level: levelName(store.level) }));
