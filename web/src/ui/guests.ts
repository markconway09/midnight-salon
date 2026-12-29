import { tr, trn } from '../lang';
import { CARDS } from '../engine/cards';
import { STARTER_DECKS } from '../engine/decks';
import { artUrl, face, infoFor } from './card';
import { askFirst, h, joined, modal } from './dom';
import { icon } from './icons';
import { big, CITIES, type City, cityDone, cityOf, FAMOUS, nextCity, type Painting, travel } from './idle';
import { HALLS } from './prizes';
import { type Rival, rivalOf } from './rivals';
import { sound } from './sound';
import { openDecks, RANDOM, save, store } from './store';
import { tagName, tagNames } from './tags';

/** The rival you're on your way to play, by the name of their deck. */
export const facing = { rival: '' };
export const rivalFrom = (id: string): Rival | null => { const d = STARTER_DECKS.find((x) => x.id === id); return d ? rivalOf(d) : null; };
const beaten = (id: string) => store.museum.beaten.includes(id);

/** Somebody at your door. Choose what to play them with, or send them away. */
export function openDoor(id: string, redraw: () => void): void {
  const r = rivalFrom(id)!, pick = h('select', { 'aria-label': tr('Your deck'), onchange: () => { store.deck = pick.value; save(); } },
    h('option', { value: RANDOM, selected: store.deck === RANDOM }, tr('Random deck')), ...openDecks().map((d) => h('option', { value: d.id, selected: d.id === store.deck }, d.name)));
  const d = modal(h('div.placard.ask.caller', null, h('img', { src: artUrl(r.face), alt: '' }), h('div', null,
    h('h2', null, r.name), h('p', null, tr('Plays {deck}: {kinds}.', { deck: r.deck.name, kinds: tagNames(r.deck.tags) })),
    h('p.hint', null, beaten(id) ? tr('You’ve beaten them before. You can still win florins and see their paintings at the auction.') : tr('Beat them for the first time and your whole wall draws {n}% more for good.', { n: FAMOUS })),
    h('label.with-deck', null, tr('Your deck'), pick),
    h('div.row', null, h('button.primary', { onclick: () => { d.close(); facing.rival = id; location.hash = '#rival-match'; } }, tr('Play')),
      h('button.quiet', { title: tr('Somebody else can come in their place'), onclick: () => { store.museum.door = store.museum.door.filter((x) => x !== id); save(); d.close(); redraw(); } }, tr('Send them away')),
      h('button.quiet', { onclick: () => d.close() }, tr('Not now'))))));
}

/** The guest book: all the rivals there are, with the ones you've beaten in colour. */
export function guestBook(): void {
  const all = STARTER_DECKS.map((d) => rivalOf(d)!), won = all.filter((r) => beaten(r.deck.id)).length, note = h('p.hint', { role: 'status' });
  const says = (r: Rival) => tr(beaten(r.deck.id) ? '{name}: beaten. Plays {deck}.' : '{name}: not beaten yet. Comes to see {kinds} paintings, or their own.', { name: r.name, deck: r.deck.name, kinds: joined(r.deck.tags.map((t) => tagName(t))) });
  const usual = won === all.length ? tr('You’ve beaten everybody.') : tr('Point at somebody to see what brings them to your door. Everybody you beat when they come makes your wall draw {n}% more.', { n: FAMOUS });
  note.textContent = usual;
  const d = modal(h('div.showcase.guest-book', null,
    h('header', null, h('h2', null, tr('Guest book')), h('b.count', null, tr('{n} of {all} beaten', { n: won, all: all.length })), h('button.quiet', { onclick: () => d.close() }, tr('Close'))),
    h('div.pile-body', null, note, h('div.names', null, ...all.map((r) => {
      const tell = () => { note.textContent = says(r); }, x = h('button.signed', { 'aria-label': says(r), onpointerenter: tell, onfocus: tell, onclick: tell }, h('img', { src: `./ui/covers/${r.face}.webp`, alt: '', loading: 'lazy' }), h('small', null, r.short), beaten(r.deck.id) ? icon('check') : null);
      x.classList.toggle('beaten', beaten(r.deck.id));
      return x;
    })))));
}

/** The six cities, what each has to offer, and what you left on their walls. */
export function openCities(redraw: () => void): void {
  const m = store.museum, tile = (c: City, i: number) => {
    const here = i === m.city, past = m.past.find((x) => x.city === i), way = (n: number, goal: number, text: string) => h('div.way', null, h('i.bar', { style: `--at:${Math.min(100, Math.round((100 * n) / goal))}%` }), h('small', null, text));
    const x = h('section.a-city', null, h('img', { src: `./ui/rooms/hall-${i}-small.webp`, alt: '' }), h('div', null, h('h3', null, i > m.city ? icon('lock') : null, tr(c.name)), h('small', null, tr(HALLS[i].name)),
      h('p', null, tr('Up to {places} paintings and {mends} restorations each.', { places: c.places, mends: c.mends }), c.rule() ? ` ${c.rule()}` : ''),
      past ? h('div.left-there', null, ...past.ids.filter((id) => CARDS[id]).map((id) => { const b = h('span.card', { title: CARDS[id].name }, face(CARDS[id], undefined, true)); infoFor(b, () => ({ def: CARDS[id] })); return b; }))
        : here ? h('div.ways-on', null, way(m.visitors, c.visitors, tr('{n} of {goal} visitors', { n: big(Math.min(m.visitors, c.visitors)), goal: big(c.visitors) })), way(m.beaten.length, c.rivals, tr('{n} of {goal} rivals beaten', { n: Math.min(m.beaten.length, c.rivals), goal: c.rivals }))) : null));
    x.classList.toggle('here', here); x.classList.toggle('ahead', i > m.city);
    return x;
  };
  const next = nextCity(m), ready = cityDone(m);
  const d = modal(h('div.showcase.cities', null,
    h('header', null, h('h2', null, tr('Cities')), next && ready ? h('button.primary', { onclick: () => { d.close(); choosePainting(next, redraw); } }, tr('Move to {city}', { city: tr(next.name) })) : null, h('button.quiet', { onclick: () => d.close() }, tr('Close'))),
    h('div.pile-body', null, h('p.hint', null, !next && ready ? tr('You’ve done it all: a museum in every city, and everybody in your guest book.')
      : tr('When enough people have seen your museum, and you’ve beaten enough rivals, you can move it to the next city. Crowds double there, but you start again with one place. What hangs stays behind for good, except for one painting.')),
    h('div.all-cities', null, ...CITIES.map(tile)))));
}

/** Before you go: the one painting that comes along as it is. */
function choosePainting(to: City, redraw: () => void): void {
  const m = store.museum, all = [...m.up.filter((p) => !!p), ...m.depot].sort((a, b) => b.fixed - a.fixed || b.power - a.power);
  const go = (p: Painting) => askFirst(tr('Move to {city} with {card}?', { city: tr(to.name), card: CARDS[p.id].name }),
    tr('Everything else on your wall stays in {here} for good, and so do your soldi. The storeroom comes along, without its restorations. Looks, florins and your guest book are always yours.', { here: tr(cityOf(m).name) }),
    tr('Move'), tr('Not yet'), () => { if (!travel(m, p)) return; save(); d.close(); sound.unlock(); redraw(); });
  const d = modal(h('div.showcase', null, h('header', null, h('h2', null, tr('Which painting comes along?')), h('button.quiet', { onclick: () => d.close() }, tr('Not yet'))),
    h('div.pile-body', null, h('p.hint', null, tr('It keeps its restorations.')), h('div.lots', null, ...all.map((p) => h('div.lot', null,
      h('button.card', { 'aria-label': CARDS[p.id].name, onclick: () => go(p) }, face(CARDS[p.id], { power: p.power, printed: CARDS[p.id].power, cost: CARDS[p.id].cost, printedCost: CARDS[p.id].cost })), h('small', null, trn(p.fixed, '{n} restoration', '{n} restorations'))))))));
}
