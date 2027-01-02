import { tr } from '../lang';
import { TOKENS } from '../engine/cards';
import { ROOM_LIST } from '../engine/rooms';
import { artUrl, describe, face, showCard, showRoom, tipFor } from './card';
import { fill, h } from './dom';
import { filters } from './filters';
import { howTo } from './howto';
import { mentions } from './keywords';

/** The tab that's open, kept while you're somewhere else in the menus. */
let at = 0;

/** Every card, every room and every rule. */
export function compendiumPanel(): HTMLElement {
  const body = h('div.tab-body');
  const cards = () => {
    const grid = h('div.grid');
    const tile = (def: (typeof TOKENS)[number]) => {
      const b = h('button.card', { 'aria-label': describe(def), onclick: () => showCard(def) }, face(def, undefined, true));
      tipFor(b, () => ({ def }));
      return b;
    };
    const made = h('div.grid');
    fill(made, TOKENS, tile, '.scroller', 1);
    const [bar, note] = filters((list) => { fill(grid, list, tile, '.scroller'); scroller.scrollTop = 0; }), scroller = h('div.scroller', null, note, grid, h('h2', null, tr('Made during a match')), made);
    return [bar, scroller];
  };
  const rooms = () => [h('div.scroller', null, h('div.rooms', null, ...ROOM_LIST.map((r) => h('button.room-tile', { onclick: () => showRoom(r) },
    h('img', { src: artUrl('room.' + r.id), alt: '', loading: 'lazy', decoding: 'async' }), h('b', null, r.name), h('span', null, mentions(r.text))))))];
  const tabs: [string, () => HTMLElement[]][] = [[tr('Cards'), cards], [tr('Rooms'), rooms], [tr('How to play'), () => [howTo()]]];
  const buttons = tabs.map(([name], i) => h('button.brass', { role: 'tab', onclick: () => open(i) }, name));
  const open = (i: number) => {
    at = i;
    buttons.forEach((x, n) => x.setAttribute('aria-selected', String(n === i)));
    body.replaceChildren(...tabs[i][1]());
  };
  open(at);
  return h('div.hold.compendium', null, h('header', null, h('h2', null, tr('Compendium')), h('div.plates', { role: 'tablist' }, ...buttons)), body);
}
