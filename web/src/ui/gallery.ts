import { tr, trn } from '../lang';
import { STARTER_DECKS } from '../engine/decks';
import { DRAFT_FEE, LIVES } from '../engine/draft';
import { compendiumPanel } from './compendium';
import { calm, h } from './dom';
import { draftPanel } from './draft';
import { icon } from './icons';
import { big, crowds } from './idle';
import { gear } from './menu';
import { florins } from './meta';
import { museumName, purse } from './museum';
import { awaited, inLobby } from './online';
import { doorPanel, onlinePanel, regularPanel } from './playing';
import { buildPanel, decksPanel } from './shelves';
import { sound } from './sound';
import { findDeck, openDecks, RANDOM, store } from './store';
import { studioPanel } from './studio';
import { auctionPanel, storeroomPanel, wallPanel } from './wall';

// The main menu: the Archduke Leopold Wilhelm's gallery in Brussels, as David Teniers painted it, at night. You walk through it with a candle.
// The door leads to a match, the table is for decks, and the Archduke himself, who had the first printed catalogue of a collection made, keeps the Compendium.
// Choose one of them and you step up to it: the painting comes closer, and its menu opens beside it. You never leave the gallery for any of this,
// only for a match, a draft, the deck editor and the hall of your museum.

type Section = 'play' | 'decks' | 'museum' | 'studio' | 'compendium';
export type Part = 'regular' | 'drafts' | 'online' | 'door' | 'decks' | 'build' | 'wall' | 'auction' | 'storeroom' | 'studio' | 'compendium';
/** What opens where. `tell` is for when something has changed that the menu beside it mentions too. */
export const PARTS: Record<Part, { href: string; of: Section; make: (tell: () => void) => HTMLElement }> = {
  regular: { href: '#play', of: 'play', make: regularPanel }, drafts: { href: '#drafts', of: 'play', make: draftPanel }, online: { href: '#online', of: 'play', make: onlinePanel }, door: { href: '#door', of: 'play', make: doorPanel },
  decks: { href: '#decks', of: 'decks', make: decksPanel }, build: { href: '#build', of: 'decks', make: buildPanel },
  wall: { href: '#wall', of: 'museum', make: wallPanel }, auction: { href: '#auction', of: 'museum', make: auctionPanel }, storeroom: { href: '#storeroom', of: 'museum', make: storeroomPanel },
  studio: { href: '#studio', of: 'studio', make: studioPanel }, compendium: { href: '#compendium', of: 'compendium', make: compendiumPanel },
};
/** The part of the gallery an address belongs to, if any. */
export const sectionAt = (hash: string): Section | undefined => Object.values(PARTS).find((p) => p.href === hash)?.of;

/** Something in the painting: a box around it and where its light falls, in parts of the painting. Then where you look when you step up to it, and how close you get. */
interface Spot { name: string; href: string; note: string; box: [number, number, number, number]; light: [number, number, number, number]; plate: [number, number]; look: [number, number]; zoom: number }
/** What's going on in your museum. */
const atHome = () => { const { up, door } = store.museum; return !up.some(Boolean) ? tr('Hang a painting, and people come to see it.') : [tr('{n} visitors an hour.', { n: big(crowds(store.museum).all) }), door.length ? trn(door.length, '{n} rival at the door.', '{n} rivals at the door.') : ''].filter(Boolean).join(' '); };
const SPOTS = (): Record<Section, Spot> => ({
  play: { name: tr('Play'), href: '#play', note: '', box: [0.4, 0.4, 0.122, 0.325], light: [0.462, 0.6, 0.1, 0.2], plate: [0.4615, 0.735], look: [0.462, 0.5], zoom: 1.5 },
  decks: { name: tr('Decks'), href: '#decks', note: store.onboarding ? tr('Every win opens more of them.') : tr('Browse the shelves, or make a deck of your own.'), box: [0.182, 0.6, 0.216, 0.31], light: [0.29, 0.74, 0.14, 0.19], plate: [0.262, 0.868], look: [0.3, 0.72], zoom: 1.75 },
  museum: { name: tr('Your museum'), href: '#wall', note: atHome(), box: [0, 0.27, 0.225, 0.33], light: [0.115, 0.46, 0.15, 0.2], plate: [0.118, 0.6], look: [0.12, 0.43], zoom: 1.7 },
  studio: { name: tr('Studio'), href: '#studio', note: tr('New frames and effects for the cards you win with.'), box: [0.605, 0.53, 0.38, 0.44], light: [0.765, 0.77, 0.21, 0.24], plate: [0.76, 0.868], look: [0.79, 0.68], zoom: 1.6 },
  compendium: { name: tr('Compendium'), href: '#compendium', note: tr('Every card, room and rule.'), box: [0.506, 0.6, 0.1, 0.32], light: [0.552, 0.76, 0.085, 0.19], plate: [0.553, 0.868], look: [0.56, 0.7], zoom: 1.8 },
});

/** The deck you play with, by its name. */
const deckName = () => (store.deck === RANDOM ? tr('Random deck') : findDeck(store.deck).name);
/** How a draft stands, in a few words. */
const draftNow = () => { const d = store.draft; return d?.due ? tr('A prize to open') : !d || d.over ? tr('{m} to enter', { m: florins(DRAFT_FEE) }) : trn(LIVES - d.losses, '{wins} won, {n} candle left', '{wins} won, {n} candles left', { wins: d.wins }); };
interface Way { name: string; href: string; note: string; shut?: boolean }
/** What there is to choose from in each part. The Studio and the Compendium are one thing each, and take up the whole wall. */
const WAYS = (): Record<Section, Way[]> => {
  const m = store.museum, learning = !!store.onboarding, later = tr('Opens when you’ve won with every archetype.');
  return {
    play: [{ name: tr('Regular match'), href: '#play', note: deckName() }, { name: tr('Draft'), href: '#drafts', note: draftNow() }, { name: tr('Online match'), href: '#online', note: inLobby() ? tr('Your friend is in the lobby') : awaited() ? tr('Waiting for your friend') : tr('Play a friend with a code') },
      { name: tr('Rivals at the door'), href: '#door', note: m.door.length ? tr('{n} waiting', { n: m.door.length }) : tr('Nobody yet') }, { name: tr('Testing room'), href: '#test-match', note: learning ? later : tr('Both sides and every card are yours'), shut: learning }],
    decks: [{ name: tr('Choose a deck'), href: '#decks', note: learning ? tr('{n} of {all} are open', { n: openDecks().length, all: STARTER_DECKS.length }) : trn(store.decks.length + STARTER_DECKS.length, '{n} deck', '{n} decks') }, { name: tr('Build a deck'), href: '#build', note: learning ? later : tr('From nothing, a copy or a code'), shut: learning }],
    museum: [{ name: tr('On the wall'), href: '#wall', note: tr('{n} visitors an hour#short', { n: big(crowds(m).all) }) }, { name: tr('Auction'), href: '#auction', note: m.sold ? tr('Sold for tonight') : trn(m.lots.length, '{n} painting for sale', '{n} paintings for sale') },
      { name: tr('Storeroom'), href: '#storeroom', note: m.depot.length ? trn(m.depot.length, '{n} painting', '{n} paintings') : tr('Empty') }, { name: tr('Walk into the hall'), href: '#museum', note: tr('Your whole museum') }],
    studio: [], compendium: [],
  };
};

const AR = 1.2489, NEAR = 820;
const part = (n: number) => `${(n * 100).toFixed(2)}%`;
/** Something that isn't open yet rattles on its nail. */
const rattle = (plate: HTMLElement) => (e: Event) => { e.preventDefault(); sound.blocked(); plate.animate([{ rotate: '0deg' }, { rotate: '-2.5deg' }, { rotate: '2deg' }, { rotate: '-1deg' }, { rotate: '0deg' }], 320); };

let here: { root: HTMLElement; go: (to: Part | null) => void } | null = null;
/** Step up to a part of the gallery, or back to see all of it, without leaving it. Says whether you were there to begin with. */
export function stepTo(to: Part | null): boolean {
  if (!here?.root.isConnected || here.root.matches('.leaving')) return false;
  here.go(to);
  return true;
}

export function galleryScreen(start: Part | null): HTMLElement {
  let at = start;
  const spots = Object.entries(SPOTS()) as [Section, Spot][];
  // Each lamp is only as big as the light it gives, with that part of the painting in it.
  const lamps = spots.map(([, { light: [x, y, rx, ry] }]) => h('i.lamp', { style: `left:${part(x - rx)};top:${part(y - ry)};width:${part(2 * rx)};height:${part(2 * ry)};--size:${part(0.5 / rx)} ${part(0.5 / ry)};--at:${part((x - rx) / (1 - 2 * rx))} ${part((y - ry) / (1 - 2 * ry))}` }));
  const candle = h('i.carried', null, h('i')), things = h('nav', { 'aria-label': tr('Main menu') });
  const view = h('div.view', null, h('div.painting', null, candle, ...lamps, h('i.flame.sconce'), h('i.flame.sconce')), things), dusk = h('i.dusk'), record = h('footer.record');
  const beside = h('nav.beside'), board = h('section.board'), foot = h('nav.foot', { 'aria-label': tr('Main menu') });
  const root = h('main.gallery', null, view, dusk, h('h1', null, tr('Midnight Salon')), record, beside, board, foot);

  /** The whole gallery: what's in the painting, and how you're doing. */
  function rest(): void {
    const links = (Object.entries(SPOTS()) as [Section, Spot][]).map(([key, { href, name, note, box: [x, y, w, tall], plate: [px, py] }], i) => {
      const a = h('a.thing', { href, 'data-of': key, 'aria-label': `${name}. ${note}`, style: `left:${part(x)};top:${part(y)};width:${part(w)};height:${part(tall)}` },
        h('span.plaque-on', { style: `left:${part((px - x) / w)};top:${part((py - y) / tall)}` }, h('b', null, name), note ? h('small', null, note) : null));
      const light = (on: boolean) => lamps[i].classList.toggle('lit', on);
      a.onpointerenter = a.onfocus = () => light(true);
      a.onpointerleave = a.onblur = () => light(false);
      return a;
    });
    const [px, py] = SPOTS().play.plate, { won, lost, drawn } = store.record, show = store.museum.up.filter(Boolean).length;
    lamps.forEach((l) => l.classList.remove('lit'));
    things.replaceChildren(...links, h('a.straight-on', { href: '#match', style: `left:${part(px)};top:${part(py)}` }, tr('Start with {deck}', { deck: deckName() })));
    record.replaceChildren(purse(), h('span', null, h('b', null, museumName()), ` ${!show ? tr('has no paintings on show') : trn(show, 'has {n} painting on show', 'has {n} paintings on show')}`),
      won + lost + drawn ? h('span', null, drawn ? tr('Won {won}, lost {lost}, drew {drawn}', { won, lost, drawn }) : tr('Won {won}, lost {lost}', { won, lost })) : '', gear());
  }
  /** What there is to choose from where you are, and the way to everything else. */
  function menus(fresh: boolean): void {
    if (!at) return;
    const of = PARTS[at].of, now = PARTS[at].href, ways = WAYS()[of];
    beside.replaceChildren(...(ways.length ? [h('h2', null, SPOTS()[of].name), ...ways.map(({ name, href, note, shut }) => {
      const a = h('a.plaque', { href, 'aria-current': href === now && 'page', 'aria-disabled': shut && 'true' }, h('b', null, shut ? icon('lock') : null, name), h('small', null, note));
      if (shut) a.onclick = rattle(a);
      return a;
    })] : []));
    beside.classList.toggle('fresh', fresh);
    foot.replaceChildren(h('a.brass.out', { href: '#menu', title: tr('{way} (right-click or Esc)', { way: tr('Whole gallery') }) }, icon('arrow'), tr('Whole gallery')), ...(Object.entries(SPOTS()) as [Section, Spot][]).map(([key, { name, href }]) => h('a.brass', { href, 'aria-current': key === of && 'true' }, name)), gear());
  }

  /** Where the painting is when you stand here. Only moved and made bigger, so the graphics card does all the work. */
  function stand(): void {
    const near = root.classList.contains('close-by'), spot = at && SPOTS()[PARTS[at].of], w = innerWidth, t = innerHeight;
    root.classList.toggle('close-by', !!spot);
    view.inert = record.inert = !!spot; beside.inert = board.inert = foot.inert = !spot;
    // What you step up to stands behind its menu, on whichever side that is.
    if (at) root.dataset.part = at;
    if (!spot || w <= NEAR) { view.style.transform = ''; return; }
    const W = Math.max(w, t * AR) * 1.03, H = W / AR, { look: [lx, ly], zoom: z } = spot, slack = w * 0.006, middle = beside.childElementCount ? beside.offsetLeft : w / 2, into = (v: number, least: number) => Math.min(-slack, Math.max(least + slack, v));
    const x = into(middle - lx * W * z, w - W * z), y = into(0.46 * t - ly * H * z, t - H * z), left = (w - W) / 2, top = Math.min(0, Math.max(t - H, t / 2 - 0.62 * H));
    view.style.transform = `translate(${(x - left).toFixed(1)}px,${(y - top).toFixed(1)}px) scale(${z})`;
    // The dark falls in around the light, so it starts from where the light is going to be.
    if (!near) dusk.style.transition = 'opacity .5s';
    dusk.style.transform = `translate(${(x + lx * W * z).toFixed(1)}px,${(y + ly * H * z).toFixed(1)}px) scale(3.2)`;
    if (!near) { void dusk.offsetWidth; dusk.style.transition = ''; }
  }

  let coming = 0;
  const tell = () => { if (at) menus(false); };
  function open(): void {
    if (!at) { board.replaceChildren(); return; }
    const made = PARTS[at].make(tell);
    board.replaceChildren(made);
  }
  function go(to: Part | null): void {
    const of = to && PARTS[to].of, was = at && PARTS[at].of, held = document.activeElement;
    // Whoever gets about with the keyboard stays on the plaque they pressed.
    const keys = !!held && root.contains(held) && held.matches(':focus-visible');
    at = to; menus(of !== was); stand();
    if (!to) rest();
    if (keys) (to ? beside.querySelector<HTMLElement>('[aria-current]') ?? foot.querySelector<HTMLElement>('[aria-current]') : things.querySelector<HTMLElement>(`[data-of=${was}]`))?.focus({ preventScroll: true });
    clearTimeout(coming);
    // You're already on your way by the time the menu is made.
    const step = ++steps;
    if (!to) coming = window.setTimeout(open, 340);
    else requestAnimationFrame(() => { if (step === steps) coming = window.setTimeout(open); });
  }
  let steps = 0;

  // The light in your hand goes where the pointer goes, and the room shifts a little as you look around.
  let turning = 0, then = 0, x = 0, y = 0, px = 0, py = 0;
  const look = (now: number) => {
    const k = calm.matches ? 0 : 1 - Math.exp(-Math.min(50, now - then) / 70), dx = x / innerWidth - 0.5 - px, dy = y / innerHeight - 0.5 - py;
    then = now; px += dx * k; py += dy * k;
    view.style.setProperty('--px', px.toFixed(4)); view.style.setProperty('--py', py.toFixed(4));
    if (!at) { const r = view.getBoundingClientRect(); candle.style.setProperty('--x', `${(x - r.left).toFixed(1)}px`); candle.style.setProperty('--y', `${(y - r.top).toFixed(1)}px`); }
    turning = k && Math.abs(dx) + Math.abs(dy) > 0.001 && root.isConnected ? requestAnimationFrame(look) : 0;
  };
  root.onpointermove = (e) => {
    if (e.pointerType !== 'mouse') return;
    x = e.clientX; y = e.clientY;
    candle.classList.add('lit');
    if (!turning) { then = performance.now() - 7; turning = requestAnimationFrame(look); }
  };
  new ResizeObserver(() => { if (root.isConnected) { root.classList.add('still'); stand(); void root.offsetWidth; root.classList.remove('still'); } }).observe(root);

  rest(); menus(false); stand(); open();
  here = { root, go };
  return root;
}
