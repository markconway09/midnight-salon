import { tr, trn } from '../lang';
import { CARDS } from '../engine/cards';
import { describe, face, showCard, tipFor } from './card';
import { h, toast } from './dom';
import { type Act, actsOf, addPlace, BASE, BEAT, big, boxHours, cityOf, crowds, EACH, fullAt, hangAt, isFull, lasting, type Lot, owned, type Painting, pass, placeCost, price, rehang, soldi, took, touch, usedToday, wants } from './idle';
import { icon } from './icons';
import { florins } from './meta';
import { ACTS, asHung, auctionNote, awayNote, buyPainting, countUp, emptyBox, museumName, purse } from './museum';
import { whileOpen } from './playing';
import { sound } from './sound';
import { save, store } from './store';

// The museum as it opens beside the painting in the main menu: what you do there every day. Everything else is done in the hall itself, in museum.ts.

const soldiNow = () => h('span.purse-tag.soldi', { title: soldi(store.museum.soldi) }, icon('soldo'), h('b', null, big(store.museum.soldi)));
/** A painting with its Power, to look at. */
function hung(p: Painting | Lot): HTMLElement {
  const b = h('button.card', { 'aria-label': describe(CARDS[p.id], asHung(p)), onclick: () => showCard(CARDS[p.id], asHung(p)) }, face(CARDS[p.id], asHung(p)));
  tipFor(b, () => ({ def: CARDS[p.id], n: asHung(p) }));
  return b;
}

/** The fewer paintings there are, the bigger they hang. */
const roomy = (n: number) => `--cols:${n <= 5 ? n : n <= 12 ? Math.ceil(n / 2) : 7};--big:${n <= 4 ? 10.6 : n <= 5 ? 9 : n <= 12 ? 7.4 : 6.2}`;

/** Your wall, who comes to see it, and what they leave. */
export function wallPanel(tell: () => void): HTMLElement {
  const m = store.museum, root = h('div.hold.my-wall'), amount = h('b'), room = h('small'), level = h('i.bar');
  const collect = h('button.primary.large.priced.box', { onclick: () => emptyBox(kept, () => root.querySelector('.soldi b')) }, h('span', null, tr('Empty the box')), h('b', null, icon('soldo'), amount));
  const kept = () => { save(); draw(); tell(); };
  let now = crowds(m);
  function act(p: Painting, what: Act): void {
    if (what === 'touch') { const n = touch(m, p); if (!n) return; sound.touch(); kept(); toast(tr('The paintings beside it draw double for {n} hours.', { n })); return; }
    const paid = rehang(m, p);
    if (!paid) return;
    sound.hang(); sound.stake(); kept(); toast(tr('They all came at once: {m}.', { m: soldi(paid) })); countUp(root.querySelector('.soldi b'), m.soldi - paid, m.soldi);
  }
  function till(): void {
    const full = isFull(m), left = fullAt(m) - Date.now(), busy = now.all > 0;
    amount.textContent = big(m.box); collect.disabled = m.box < 1; collect.classList.toggle('full', full);
    level.style.setProperty('--at', `${busy ? Math.min(100, Math.max(0, 100 - (100 * left) / (boxHours(m) * 3_600_000))) : 0}%`);
    room.textContent = !busy ? tr('Nobody visits bare walls') : full ? tr('Full: nobody else comes in') : tr('Full in {time}', { time: lasting(left) });
  }
  function draw(): void {
    now = crowds(m);
    const city = cityOf(m), cost = placeCost(m), n = m.up.length + (cost ? 1 : 0), away = awayNote(), way = (at: number, goal: number, text: string) => h('div', null, h('i.bar', { style: `--at:${Math.min(100, Math.round((100 * at) / goal))}%` }), h('small', null, text));
    root.replaceChildren(h('header', null, h('h2', null, museumName()), h('small', null, tr(city.name)), soldiNow()), away ? h('p.while-away', null, away) : '',
      h('div.two-parts', null, h('div.on-it', { style: `--cols:${n > 8 ? 5 : n > 4 ? 4 : Math.max(n, 2)}` },
        ...m.up.map((p, i) => (p ? h('div', null, hung(p), h('small', { title: tr('Visitors an hour') }, `${big(now.each[i]!.n)}/h`),
          ...(usedToday(p) ? [] : actsOf(m, p).filter((a) => a === 'touch' || a === 'rehang').map((a) => h('button.quiet', { onclick: () => act(p, a) }, ACTS()[a]))))
          : h('div', null, h('a.spot-free', { href: m.depot.length ? '#storeroom' : '#auction' }, tr('Free'))))),
        cost ? h('div', null, h('div.spot-free.for-sale', null, h('span', null, tr('One more place')), h('button.primary.priced', { disabled: m.soldi < cost, 'aria-label': tr('Add a place to your wall for {m}', { m: soldi(cost) }), onclick: () => { if (addPlace(m)) { sound.buy(); kept(); } } }, icon('soldo'), big(cost)))) : null),
      h('div.takings', null, h('p', null, h('b', null, big(now.all)), ' ', tr('visitors an hour')), collect, h('div', null, level, room),
        way(m.visitors, city.visitors, tr('{n} of {goal} visitors', { n: big(Math.min(m.visitors, city.visitors)), goal: big(city.visitors) })), way(m.beaten.length, city.rivals, tr('{n} of {goal} rivals beaten', { n: Math.min(m.beaten.length, city.rivals), goal: city.rivals })))),
      h('p.hint', null, tr('Restore, move and sell your paintings in the hall. That’s also where your prizes, your patrons and the other cities are.')));
    till();
  }
  draw();
  whileOpen(root, () => { pass(m); if (Math.floor(crowds(m).all) !== Math.floor(now.all)) { draw(); tell(); } else till(); });
  return root;
}

/** The paintings your last opponent played, and your own strongest one, for sale. */
export function auctionPanel(tell: () => void): HTMLElement {
  const m = store.museum, root = h('div.hold.auction');
  if (m.fresh) { m.fresh = false; save(); }
  function draw(): void {
    root.replaceChildren(h('header', null, h('h2', null, tr('Auction')), purse()), h('p.lead', null, auctionNote()), h('div.for-sale-now', { style: roomy(m.lots.length) }, ...m.lots.map((x) => {
      const cost = price(x.power), mine = owned(m, x.id), dear = cost > store.record.florins;
      const el = h('div', null, hung(x), h('small', null, m.sold ? '' : mine && mine.power >= x.power ? tr('You have it with {n} Power', { n: mine.power }) : `${big(BASE + EACH * x.power + (x.beat ? BEAT : 0))}/h`),
        h('button.primary.priced', { disabled: !wants(m, x) || dear, 'aria-label': tr('Buy {name} for {m}', { name: CARDS[x.id].name, m: florins(cost) }), title: wants(m, x) && dear ? tr('You have {n} florins', { n: store.record.florins }) : null, onclick: () => { const done = buyPainting(x); if (!done) return; draw(); tell(); toast(done.text); } }, icon('coin'), String(cost)), x.own ? h('small', null, tr('Played by you')) : null);
      if (m.sold) el.classList.add(took(m, x) ? 'yours' : 'gone');
      return el;
    })));
  }
  draw();
  return root;
}

/** Paintings that wait for a place on the wall. */
export function storeroomPanel(tell: () => void): HTMLElement {
  const m = store.museum, root = h('div.hold.storeroom');
  function draw(): void {
    const free = m.up.indexOf(null);
    root.replaceChildren(h('header', null, h('h2', null, tr('Storeroom'))), h('p.lead', null, !m.depot.length ? tr('Paintings you take down wait here.') : free < 0 ? tr('Your wall is full. In the hall you can carry one of these to a place there and change them over.') : tr('These wait here until you hang them again.')),
      h('div.for-sale-now', { style: roomy(m.depot.length) }, ...m.depot.map((p) => h('div', null, hung(p), h('small', null, p.fixed ? trn(p.fixed, '{n} restoration', '{n} restorations') : ''),
        h('button.primary', { disabled: free < 0, onclick: () => { hangAt(m, p, free); save(); sound.hang(); draw(); tell(); toast(tr('It hangs on your wall.')); } }, tr('Hang it up'))))));
  }
  draw();
  return root;
}
