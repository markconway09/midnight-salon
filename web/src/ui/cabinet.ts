import { tr } from '../lang';
import type { CardDef } from '../engine/cards';
import { ROOM_LIST } from '../engine/rooms';
import { artUrl, describe, face, showCard, tipFor } from './card';
import { fill, h, modal } from './dom';
import { bare, filters } from './filters';
import { mentions } from './keywords';
import { sound } from './sound';

/** Every card there is that `fits`, with the search bar over it. `make` says what a card in it does. */
function shelf(fits: (c: CardDef) => boolean, make: (def: CardDef) => HTMLElement): HTMLElement[] {
  const tiles = new Map<string, HTMLElement>(), grid = h('div.grid');
  const [bar, note] = filters((cards) => fill(grid, cards, (def) => {
    let t = tiles.get(def.id);
    if (!t) { t = make(def); tipFor(t, () => ({ def })); tiles.set(def.id, t); }
    return t;
  }, '.browse'), true, fits);
  return [bar, note, h('div.browse', null, grid)];
}

/** The cabinet beside the table of the testing room, with every card in it. `take` hears it when you press on one, and may carry it off. */
export function cabinet(take: (e: PointerEvent, def: CardDef) => void): { el: HTMLElement; key: HTMLButtonElement; close(): boolean } {
  const el = h('aside.card-chest', { hidden: true, 'aria-label': tr('All cards') });
  const key = h('button.chest-key', { 'aria-expanded': 'false', onclick: () => (el.hidden ? open() : close()) },
    h('span.fan-of-backs', { 'aria-hidden': 'true' }, ...[0, 1, 2].map(() => h('i.back.chosen'))), h('b', null, tr('All cards')));
  const set = (shut: boolean) => { el.hidden = shut; key.setAttribute('aria-expanded', String(!shut)); sound.drawer(); };
  function open(): void {
    // Only filled when it's first opened, and it keeps your search after that.
    if (!el.firstChild) {
      el.append(...shelf(() => true, (def) => {
        const b = h('button.card', { 'aria-label': describe(def), onclick: () => showCard(def) }, face(def, undefined, true));
        b.addEventListener('pointerdown', (e) => take(e, def));
        return b;
      }), h('p.hint', null, tr('Drag a card to either side of a room, to a hand, or onto a deck.')));
    }
    set(false);
  }
  function close(): boolean { if (el.hidden) return false; set(true); return true; }
  return { el, key, close };
}

/** Choose a card to take another one's place. */
export function pickCard(was: CardDef, fits: (c: CardDef) => boolean, then: (id: string) => void): void {
  const d = modal(h('div.placard.picker', null, h('h2', null, tr('Replace {card} with…', { card: was.name })),
    ...shelf((c) => c.id !== was.id && fits(c), (def) => h('button.card', { 'aria-label': describe(def), onclick: () => { d.close(); then(def.id); } }, face(def, undefined, true)))));
}

/** Choose a room to take another one's place. */
export function pickRoom(was: string, then: (id: string) => void): void {
  const tiles = ROOM_LIST.filter((r) => r.id !== was).map((r) => ({ words: bare(`${r.name} ${r.text.replaceAll('**', '')}`), el: h('button.room-tile', { onclick: () => { d.close(); then(r.id); } },
    h('img', { src: artUrl('room.' + r.id), alt: '', loading: 'lazy', decoding: 'async' }), h('b', null, r.name), h('span', null, mentions(r.text))) }));
  const list = h('div.rooms', null, ...tiles.map((t) => t.el)), none = h('p.hint', { hidden: true }, tr('No rooms match.'));
  const search = h('input', { type: 'search', placeholder: tr('Search names and rules'), 'aria-label': tr('Search rooms'), oninput: () => {
    const q = bare(search.value.trim());
    for (const t of tiles) t.el.hidden = !t.words.includes(q);
    none.hidden = tiles.some((t) => !t.el.hidden);
  } });
  const d = modal(h('div.placard.picker', null, h('h2', null, tr('Replace {card} with…', { card: ROOM_LIST.find((r) => r.id === was)?.name ?? '' })), h('div.filters', null, search), none, h('div.browse', null, list)));
}
