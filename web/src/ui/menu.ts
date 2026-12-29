import { tr, trn } from '../lang';
import { back, describe, face, type Numbers, showCard, tipFor } from './card';
import { calm, h } from './dom';
import { draftNote } from './draft';
import { icon } from './icons';
import { big, crowds } from './idle';
import { museumName, purse } from './museum';
import { levelName, options } from './options';
import { sound } from './sound';
import { store } from './store';
import { type CardDef, CARDS } from '../engine/cards';

const gear = () => h('button.round.end.gear', { 'aria-label': tr('Options'), title: tr('Options'), onclick: () => options() }, icon('gear'));

const BEFORE = () => ({ '#menu': tr('Main menu'), '#play': tr('Back to Play'), '#decks': tr('Back to the shelves') });
/** What every screen has: a small arrow to the one before it, its name, and whatever goes with it. Escape and the right mouse button go back too. */
export const signs = (title: string, before: keyof ReturnType<typeof BEFORE>, ...rest: (Node | null)[]) => {
  const way = BEFORE()[before];
  const bar = h('header.signs', null, h('a.way-out', { href: before, 'aria-label': way, title: tr('{way} (right-click or Esc)', { way }) }, icon('arrow')), h('h1.sign', null, title), ...rest, gear());
  // It stays in view, and what stays in view below it (the filters) has to know how tall it is.
  new ResizeObserver(() => bar.parentElement?.style.setProperty('--signs', `${bar.offsetHeight}px`)).observe(bar);
  return bar;
};

/** Something in a painting that takes you somewhere: a box around it, in parts of the painting, and where its light falls. */
interface Spot { href: string; name: string; note: string; shut?: boolean; box: [number, number, number, number]; light: [number, number, number, number]; plate: [number, number] }
/** What's going on in your museum, for the picture that leads there. */
const atHome = () => { const { up, door } = store.museum; return !up.some(Boolean) ? tr('Hang a painting, and people come to see it.') : [tr('{n} visitors an hour.', { n: big(crowds(store.museum).all) }), door.length ? trn(door.length, '{n} rival at the door.', '{n} rivals at the door.') : ''].filter(Boolean).join(' '); };
const SPOTS = (): Spot[] => [
  { href: '#play', name: tr('Play'), note: tr('Six hours, three rooms, one opponent.'), box: [0.4, 0.4, 0.122, 0.325], light: [0.462, 0.6, 0.1, 0.2], plate: [0.4615, 0.745] },
  { href: '#decks', name: tr('Build decks'), shut: !!store.onboarding, note: store.onboarding ? tr('Opens when you’ve won with every archetype.') : tr('Browse the shelves, or make a deck of your own.'), box: [0.182, 0.6, 0.216, 0.31], light: [0.29, 0.74, 0.14, 0.19], plate: [0.262, 0.868] },
  { href: '#museum', name: tr('Your museum'), note: atHome(), box: [0, 0.27, 0.225, 0.33], light: [0.115, 0.46, 0.15, 0.2], plate: [0.118, 0.6] },
  { href: '#studio', name: tr('Studio'), note: tr('New frames and effects for the cards you win with.'), box: [0.605, 0.53, 0.38, 0.44], light: [0.765, 0.77, 0.21, 0.24], plate: [0.76, 0.868] },
  { href: '#compendium', name: tr('Compendium'), note: tr('Every card, room and rule.'), box: [0.506, 0.6, 0.1, 0.32], light: [0.552, 0.76, 0.085, 0.19], plate: [0.553, 0.868] },
];
const part = (n: number) => `${(n * 100).toFixed(2)}%`;

/** The ways to play, in Willem van Haecht's picture cabinet: the table where people are choosing, the picture in the middle of the floor, and the archway into the next room. */
const WAYS = (): Spot[] => [
  { href: '#draft', name: tr('Draft'), note: draftNote(store.draft), box: [0, 0.6, 0.255, 0.2], light: [0.12, 0.68, 0.16, 0.19], plate: [0.122, 0.755] },
  { href: '#regular', name: tr('Regular'), note: tr('Bring a deck of your own, or one off the shelf.'), box: [0.17, 0.72, 0.45, 0.28], light: [0.39, 0.83, 0.27, 0.17], plate: [0.41, 0.885] },
  { href: '#online', name: tr('Online'), note: tr('Play a friend with a code.'), box: [0.495, 0.27, 0.17, 0.42], light: [0.575, 0.5, 0.11, 0.25], plate: [0.578, 0.6] },
];

/** A painting you walk through with a candle. Whatever leads somewhere lights up when you come close. */
function walkable(kind: 'gallery' | 'gallery.ways', label: string, spots: Spot[], ...rest: (Node | null)[]): HTMLElement {
  // Each lamp is only as big as the light it gives, with that part of the painting in it.
  const lamps = spots.map(({ light: [x, y, rx, ry] }) => h('i.lamp', { style: `left:${part(x - rx)};top:${part(y - ry)};width:${part(2 * rx)};height:${part(2 * ry)};--size:${part(0.5 / rx)} ${part(0.5 / ry)};--at:${part((x - rx) / (1 - 2 * rx))} ${part((y - ry) / (1 - 2 * ry))}` }));
  const links = spots.map(({ href, name, note, shut, box: [x, y, w, tall], plate: [px, py] }, i) => {
    const plate = h('span.plaque-on', { style: `left:${part((px - x) / w)};top:${part((py - y) / tall)}` }, h('b', null, shut ? icon('lock') : null, name), h('small', null, note));
    const a = h('a.thing', { href, 'aria-disabled': shut && 'true', onclick: shut ? (e: Event) => { e.preventDefault(); sound.blocked(); if (!calm.matches) plate.animate([{ rotate: '0deg' }, { rotate: '-2.5deg' }, { rotate: '2deg' }, { rotate: '-1deg' }, { rotate: '0deg' }], 320); } : undefined, 'aria-label': `${name}. ${note}`, style: `left:${part(x)};top:${part(y)};width:${part(w)};height:${part(tall)}` }, plate);
    const light = (on: boolean) => lamps[i].classList.toggle('lit', on);
    a.onpointerenter = a.onfocus = () => light(true);
    a.onpointerleave = a.onblur = () => light(false);
    return a;
  });
  const candle = h('i.carried', null, h('i')), view = h('div.view', null,
    h('div.painting', null, candle, ...lamps, ...(kind === 'gallery' ? [h('i.flame.sconce'), h('i.flame.sconce')] : [])), h('nav', { 'aria-label': label }, ...links));
  const root = h(`main.${kind}`, null, view, ...rest);
  // The light in your hand goes where the pointer goes, and the room shifts a little as you look around.
  let turning = 0, then = 0, x = 0, y = 0, px = 0, py = 0;
  const look = (now: number) => {
    const k = calm.matches ? 0 : 1 - Math.exp(-Math.min(50, now - then) / 70), dx = x / innerWidth - 0.5 - px, dy = y / innerHeight - 0.5 - py;
    then = now; px += dx * k; py += dy * k;
    view.style.setProperty('--px', px.toFixed(4)); view.style.setProperty('--py', py.toFixed(4));
    const r = view.getBoundingClientRect();
    candle.style.setProperty('--x', `${(x - r.left).toFixed(1)}px`); candle.style.setProperty('--y', `${(y - r.top).toFixed(1)}px`);
    turning = k && Math.abs(dx) + Math.abs(dy) > 0.001 && root.isConnected ? requestAnimationFrame(look) : 0;
  };
  root.onpointermove = (e) => {
    if (e.pointerType !== 'mouse') return;
    x = e.clientX; y = e.clientY;
    candle.classList.add('lit');
    if (!turning) { then = performance.now() - 7; turning = requestAnimationFrame(look); }
  };
  return root;
}

/**
 * The main menu: the Archduke Leopold Wilhelm's gallery in Brussels, as David Teniers painted it, at night. You walk through it with a candle.
 * The door leads to a match, the table is for decks, and the Archduke himself, who had the first printed catalogue of a collection made, keeps the Compendium.
 */
export function menuScreen(): HTMLElement {
  const { won, lost, drawn } = store.record, show = store.museum.up.filter(Boolean).length;
  return walkable('gallery', tr('Main menu'), SPOTS(), h('h1', null, tr('Midnight Salon')),
    h('footer.record', null, purse(),
      h('span', null, h('b', null, museumName()), ` ${!show ? tr('has no paintings on show') : trn(show, 'has {n} painting on show', 'has {n} paintings on show')}`),
      won + lost + drawn ? h('span', null, drawn ? tr('Won {won}, lost {lost}, drew {drawn}', { won, lost, drawn }) : tr('Won {won}, lost {lost}', { won, lost })) : null, gear()));
}

/** The second menu: ways to play. */
export const playScreen = (): HTMLElement => walkable('gallery.ways', tr('Ways to play'), WAYS(), signs(tr('Play'), '#menu'));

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
