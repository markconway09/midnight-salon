import { tr, trn } from '../lang';
import { CARDS, PAINTINGS } from '../engine/cards';
import { STARTER_DECKS } from '../engine/decks';
import type { Archetype } from '../engine/types';
import { openJars } from './brush';
import { credit, describe, face, infoFor, type Numbers, tipFor } from './card';
import { askFirst, h, modal, toast } from './dom';
import { guestBook, openCities, openDoor, rivalFrom } from './guests';
import { icon } from './icons';
import { still } from './live';
import { type Act, actsOf, addPlace, arrange, BASE, BEAT, big, boxHours, burn, buy, cityDone, cityOf, crowds, distorted, drawnBy, EACH, empty, fullAt, hangAt, isFull, lasting, type Lot, mend, mendCost, move, nextCity, owned, type Painting, pass, type Passing, placeCost, price, rehang, repaint, sell, soldi, takeDown, touch, TRAITS, traitText, usedToday, useTrait, WAITING, KNOCK, callRate, wants, worth, took } from './idle';
import { isUnique, MENDS, openLooks, SKETCHES } from './looks';
import { requestRow } from './match';
import { signs } from './menu';
import { florins, KINDS, newMuseum, requestText } from './meta';
import { HALLS, hallNow, hallOf, hasHall, isBrush, pictureOf, PLACES, type Place, pointerOf, PRIZES, prizesWon, SHELVES, thingsFor, wallOf } from './prizes';
import { sound } from './sound';
import { save, store } from './store';
import { customise, sample } from './studio';
import { tagName, tagNames } from './tags';
import { howMany, visitors } from './visitors';

/** Until you give it a name, it has one that follows the language. */
export const museumName = () => tr(store.museum.name);
export const purse = () => h('span.purse-tag', { title: florins(store.record.florins) }, icon('coin'), h('b', null, String(store.record.florins)));

/** Put the prizes you've chosen to use where they belong: on the table, behind it, on your cards and under your hand. */
export const applyTable = () => {
  const { table } = store.museum, set = (k: string, v: string) => document.documentElement.style.setProperty(k, v);
  for (const [place] of PLACES) if (!['wall', 'hall', 'pointer'].includes(place)) set(`--table-${place}`, `url('${pictureOf(place, table[place])}')`);
  set('--table-wall', `url('${wallOf(store.museum)}')`); document.documentElement.dataset.wall = table.wall;
  // The clocks you can win have their hands exactly in the middle. The rose clock has a dark face, so its hands are bright.
  if (table.watch) document.documentElement.dataset.watch = table.watch; else delete document.documentElement.dataset.watch;
  set('--hands', table.watch === 'nephrite' ? '1.75' : '');
  set('--point', pointerOf(table.pointer, false)); set('--point-lit', pointerOf(table.pointer, true));
  openJars();
};

/** The sound of putting a prize to use. */
const PLACED: Partial<Record<Place, () => void>> = { wall: sound.steps, hall: sound.steps, back: sound.addCard, pointer: () => (isBrush(store.museum.table.pointer) ? sound.daub() : sound.takeUp()) };

/** A prize as you'd see it on a shelf. */
export const thing = (place: Place, id: string) => { const x = h('span.object', null, h('img', { src: pictureOf(place, id, store.museum.city), alt: '' })); x.classList.add(`o-${place}`); return x; };
const owns = (id: string) => !id || (id.startsWith('hall') ? hasHall(store.museum, id) : store.museum.prizes.includes(id));

/** Every prize there is, in a cabinet with a door for each kind. The ones that are yours can be put to use here. It opens at the kind you ask for. */
export function prizeCabinet(changed: () => void = () => {}, start = 0): void {
  const m = store.museum, shelves = h('div.cabinet'), bare = (when: string) => { const x = h('span.prize.bare'); x.classList.add(when); return x; };
  const doors = SHELVES.map(([title, places], i) => {
    const all = [...PRIZES, ...HALLS].filter((p) => places.includes(p.place));
    return h('button.brass', { role: 'tab', onclick: () => open(i) }, tr(title), h('b', null, `${all.filter((p) => owns(p.id)).length}/${all.length}`));
  });
  const place = (p: Place) => thingsFor(p).map((x) => {
    const mine = owns(x.id), used = (p === 'hall' ? hallNow(m) : m.table[p]) === x.id, name = tr(x.name), made = x.made ? tr(x.made) : '', about = x.rare ? tr('{made}. Rare', { made }) : made;
    const inside = [thing(p, x.id), h('b', null, name), h('small', null, used ? tr('In use') : mine ? tr('Yours') : about)];
    if (!mine) return h('span.prize.locked', { title: p === 'hall' ? tr('{name}: yours when your museum gets there', { name }) : tr('{name}: a draft prize', { name }) }, ...inside, icon('lock'));
    return h('button.prize', { 'aria-pressed': String(used), title: [name, about, x.does && tr(x.does)].filter(Boolean).join('. '), onclick: () => { m.table[p] = x.id === `hall-${m.city}` ? '' : x.id; save(); applyTable(); (PLACED[p] ?? sound.arrive)(); fill(); changed(); } }, ...inside);
  });
  let at = start;
  const fill = () => {
    const places = SHELVES[at][1], table = places.length > 1;
    shelves.className = `cabinet of-${places[0]}`;
    // The empty ends of a shelf are there too. On a phone the shelves are shorter, so other ends are empty.
    shelves.replaceChildren(...places.flatMap((p) => [...place(p), ...(p === 'watch' ? [bare('narrow')] : [])]), ...(table ? [1, 2, 3].map(() => bare('broad')) : ['wall', 'back'].includes(places[0]) ? [bare('any')] : []));
  };
  const open = (i: number) => { at = i; doors.forEach((b, n) => { b.setAttribute('aria-selected', String(n === i)); b.tabIndex = n === i ? 0 : -1; }); fill(); };
  open(start);
  const d = modal(h('div.showcase.prizes', null,
    h('header', null, h('h2', null, tr('Prizes')), h('div.plates', { role: 'tablist' }, ...doors), h('button.quiet', { onclick: () => d.close() }, tr('Close'))),
    h('div.pile-body', null, h('p.hint', null, tr('Win a draft for another one, and press one of yours to use it. Halls come with their cities.')), shelves)));
}

/** One shelf with a few of the prizes. Press it to open the whole cabinet. */
export function prizeShelf(things: [Place, string][], label: string, changed?: () => void): HTMLElement {
  return h('button.shelf-of-prizes', { onclick: () => prizeCabinet(changed) }, h('span.cabinet', null, ...things.map(([p, id]) => h('span.prize', null, thing(p, id)))),
    h('span.shelf-tag', null, label, h('b', null, `${prizesWon(store.museum)}/${PRIZES.length}`)));
}

// ---- the museum itself --------------------------------------------------------------------------------

/** Who came while the game was closed. You're told once, when you see your wall again. */
let report: Passing | null = null;
export const cameWhileAway = (p: Passing): void => { if (p.visitors >= 10 || p.guests.length) report = p; };

/** The same in words, or nothing. */
export function awayNote(): string {
  const names = report?.guests.map((id) => rivalFrom(id)!.name) ?? [];
  return report ? [report.visitors >= 10 ? tr('While you were away, {n} visitors came.', { n: big(report.visitors) }) : '', names.length ? tr('At the door: {names}.', { names: names.join(', ') }) : ''].filter(Boolean).join(' ') : '';
}

type Tab = 'painting' | 'auction' | 'storeroom' | 'door' | 'patrons';
const isLot = (x: Painting | Lot): x is Lot => !('use' in x);
export const asHung = (p: Painting | Lot): Numbers => ({ power: p.power, printed: CARDS[p.id].power, cost: CARDS[p.id].cost, printedCost: CARDS[p.id].cost, unique: isLot(p) ? !!p.unique : undefined });

const doubled = (p: Painting) => ((p.until ?? 0) > Date.now() ? tr('It draws double for {time}.', { time: lasting(p.until! - Date.now()) }) : '');
/** Take the soldi out of the collection box. `kept` saves and draws again, and then the number by the coin counts up. */
export function emptyBox(kept: () => void, soldo: () => Element | null): void {
  const m = store.museum, { paid, extra } = empty(m);
  if (!paid) return;
  report = null;
  sound.stake(); kept();
  if (extra) toast(tr('The box was full: {n} of those soldi are extra.', { n: big(extra) }));
  countUp(soldo(), m.soldi - paid, m.soldi);
}
/** Buy a painting at the auction, with every look that comes with it. Returns what there is to say about it and whether it hangs now, or nothing if it can't be bought. */
export function buyPainting(lot: Lot): { text: string; hung: boolean } | null {
  const m = store.museum, had = !!owned(m, lot.id), free = m.up.includes(null), shut = SKETCHES.filter((id) => !isUnique(id, m.plates)), cost = buy(m, lot, store.record.florins);
  if (!cost) { sound.blocked(); return null; }
  store.record.florins -= cost;
  // The third unique painting that shares an archetype with a Sketch opens its unique look too. All of them are on until you switch them off.
  const pages = lot.unique ? shut.filter((id) => isUnique(id, m.plates)) : [];
  for (const id of lot.unique ? [lot.id, ...pages] : []) store.looks[id] = { ...store.looks[id], plate: 'unique' };
  sound.buy(); save();
  return { hung: free && !had, text: lot.unique ? `${tr('Unique: {card} keeps this name plate for good.', { card: CARDS[lot.id].name })}${pages.length ? ` ${trn(pages.length, '{cards} has its unique look now too.', '{n} Sketches have their unique look now too.', { cards: pages.map((id) => CARDS[id].name).join() })}` : ''}` : had ? tr('It takes the place of the one you had, with {n} Power.', { n: lot.power }) : free ? doubled(owned(m, lot.id)!) || tr('It hangs on your wall.') : tr('Your wall is full, so it waits in the storeroom.') };
}

/** What's for sale, in words. Unique paintings stay from one auction to the next, and your own strongest card is there too, so it isn't always what the last opponent played. */
export function auctionNote(): string {
  const m = store.museum, { lots, from: name } = m, now = lots.filter((x) => !x.kept);
  if (!lots.length) return name ? tr('Neither of you played a single painting, so there’s nothing for sale. There’s a new auction after every match.') : tr('After a match, the paintings your opponent played are sold here, with the Power they ended with. So is the strongest one you played.');
  const stay = lots.some((x) => x.unique && !took(m, x)) ? ` ${tr('Unique paintings stay here until you buy them.')}` : '';
  return `${m.sold ? tr('You’ve bought {card}. There’s a new auction after your next match.', { card: CARDS[m.sold]?.name ?? '' }) : !now.length ? tr('Neither of you played a single painting.') : now.every((x) => x.own) ? tr('{name} didn’t play a single painting, but your own strongest one is for sale.', { name })
    : now.some((x) => x.own) ? tr('Played by {name}, except for the strongest one you played yourself. You can buy one of these paintings.', { name }) : tr('Played by {name}. You can buy one of these paintings.', { name })}${stay}`;
}

/**
 * Your own museum: the hall with your wall and its visitors, and a shelf at the bottom. Its panel only opens when you want it, for the painting you're looking at,
 * the auction, the storeroom, the door or the patrons. Press the wall, or go back a step, and there's nothing in front of the hall again.
 */
export function museumScreen(): HTMLElement {
  const m = store.museum, root = h('main.museum');
  pass(m);
  // A unique painting in a new auction is the one you came for.
  let looking: Painting | Lot | null = (m.fresh && m.lots.find((x) => x.unique && !x.kept)) || null;
  // A new auction is the first thing you see after a match, and an empty museum says how it works.
  let open: Tab | null = m.fresh ? 'auction' : m.had.length || m.lots.length ? null : 'painting', opened: Tab | null = null;
  let now = crowds(m), waiting = [...m.door], carrying = false, skip = false, seeking = false;
  /** Each painting's crowd the last time it was drawn, so whatever has changed can be shown. */
  let before = new Map<Painting, number>();
  const amount = h('b'), room = h('small'), level = h('i.bar'), collect = h('button.primary.box', { onclick: () => collected() }, h('span', null, tr('Empty the box')), h('b', null, icon('soldo'), amount));

  // ---- things you do
  const kept = () => { save(); draw(); };
  /** Open a part of the panel, or put it away. */
  const turnTo = (to: Tab | null) => { open = to; draw(); };
  /** Look at a painting of yours, wherever it is. */
  const show = (p: Painting) => { looking = p; open = m.up.includes(p) ? 'painting' : 'storeroom'; };
  const collected = () => emptyBox(kept, () => root.querySelector('.soldi b'));
  function buyLot(lot: Lot): void {
    const done = buyPainting(lot);
    if (!done) return;
    show(owned(m, lot.id)!); kept(); toast(done.text);
    if (done.hung) root.querySelector(`[data-id="${lot.id}"]`)?.classList.add('new');
  }
  function put(p: Painting, at: number): void {
    const from = m.up.indexOf(p);
    if (from === at) return;
    if (from >= 0) { const more = move(m, from, at); sound.hang(); kept(); if (more) toast(tr('Moved: your whole wall draws {n}% more for 4 hours.', { n: more })); return; }
    const hours = hangAt(m, p, at);
    sound.hang(); kept(); if (hours) toast(doubled(p));
    root.querySelector(`[data-id="${p.id}"]`)?.classList.add('new');
  }
  const down = (p: Painting) => { takeDown(m, p); if (open) show(p); sound.removeCard(); kept(); };
  const returned = () => toast(tr('It came back: it’s in your storeroom.'));
  function part(p: Painting): void {
    askFirst(tr('Sell {card}?', { card: CARDS[p.id].name }), tr('You get {m}, half of what it costs at the auction. Its restorations are gone, but the looks they opened stay.', { m: florins(worth(p)) }), tr('Sell it'), tr('Keep it'), () => {
      const got = sell(m, p); store.record.florins += got.florins;
      sound.paid(); sound.coin(); kept();
      if (got.soldi) toast(tr('Everybody came to see it go: {m}.', { m: soldi(got.soldi) })); else if (got.back) returned();
    });
  }
  function act(p: Painting, what: Act): void {
    if (what === 'touch') { const n = touch(m, p); if (!n) return; sound.touch(); kept(); toast(tr('The paintings beside it draw double for {n} hours.', { n })); return; }
    if (what === 'rehang') { const paid = rehang(m, p); if (!paid) return; sound.hang(); sound.stake(); kept(); toast(tr('They all came at once: {m}.', { m: soldi(paid) })); countUp(root.querySelector('.soldi b'), m.soldi - paid, m.soldi); return; }
    if (what === 'repaint') { askFirst(tr('Repaint {card}?', { card: CARDS[p.id].name }), tr('It becomes another painting for good, and nobody knows which. It can only happen once.'), tr('Repaint it'), tr('Leave it as it is'), () => { if (!repaint(m, p)) return; openLooks(store.opened, p.id, p.fixed); sound.transform(); kept(); toast(tr('It’s {card} now.', { card: CARDS[p.id].name })); }); return; }
    const i = m.up.indexOf(p), beside = [m.up[i - 1], m.up[i + 1]].filter((q) => !!q);
    if (!beside.length) { toast(tr('Nothing hangs beside it.')); sound.blocked(); return; }
    const ask = modal(h('div.placard.ask', null, h('h2', null, tr('Burn {card}?', { card: CARDS[p.id].name })), h('p', null, tr('You lose it, and one painting beside it draws more until you move city. Which one?')), h('div.row', null,
      ...beside.map((q) => h('button.primary', { onclick: () => { ask.close(); const done = burn(m, p, q); if (!done) return; looking = q; sound.destroy(); kept(); toast(done.back ? tr('{card} draws {n}% more. The burned painting came back to your storeroom.', { card: CARDS[q.id].name, n: done.n }) : tr('{card} draws {n}% more.', { card: CARDS[q.id].name, n: done.n })); } }, CARDS[q.id].name)), h('button.quiet', { onclick: () => ask.close() }, tr('Keep it')))));
  }
  function restore(p: Painting): void {
    const done = mend(m, p);
    if (!done) { sound.blocked(); return; }
    const isNew = !store.opened[p.id]?.includes(done.look.choice.id);
    openLooks(store.opened, p.id, p.fixed); store.record.florins += done.florins;
    sound.gild(); kept();
    toast([isNew ? tr('Restored. {look} is open for {card}.', { look: tr(done.look.choice.name), card: CARDS[p.id].name }) : tr('Restored: its crowd has doubled.'), done.florins ? tr('It also paid {m}.', { m: florins(done.florins) }) : ''].filter(Boolean).join(' '));
  }

  /** Hang it all so that the most visitors come. It's looked for a little at a time, so the hall goes on in the meantime. */
  async function rearrange(): Promise<void> {
    if (seeking) return;
    seeking = true; draw();
    const had = [...m.up], search = arrange(m);
    let at = search.next();
    while (!at.done) {
      for (const from = performance.now(); !at.done && !carrying && performance.now() - from < 8;) at = search.next();
      await new Promise(requestAnimationFrame);
      if (!root.isConnected) { seeking = false; return; }
    }
    seeking = false;
    const got = at.value;
    if (!got?.changed) { draw(); if (got) toast(tr('Your wall already draws as many visitors as it can.')); return; }
    sound.hang(); kept();
    for (const p of m.up) if (p && !had.includes(p)) root.querySelector(`[data-id="${p.id}"]`)?.classList.add('new');
    toast(got.more >= 1 ? trn(Math.floor(got.more), '{m} more visitor an hour.', '{m} more visitors an hour.', { m: big(got.more) }) : tr('As many visitors as before, and more while the game is closed.'));
  }

  /** Carry a painting with the mouse: to another place, or down to the shelf, which puts it in the storeroom. */
  function carried(el: HTMLElement, p: Painting): void {
    el.onpointerdown = (e) => {
      if (e.button || e.pointerType === 'touch') return;
      const box = el.getBoundingClientRect(), ghost = still(el);
      let over: Element | null = null;
      const go = (to: PointerEvent) => {
        const x = to.clientX - e.clientX, y = to.clientY - e.clientY;
        if (!carrying) {
          if (Math.hypot(x, y) < 7) return;
          carrying = true; el.classList.add('lifted'); ghost.classList.add('dragging'); ghost.style.cssText = `--cw:${box.width}px;position:fixed;z-index:80;left:${box.left}px;top:${box.top}px;pointer-events:none;margin:0`;
          document.body.append(ghost); sound.takeUp();
        }
        ghost.style.translate = `${x}px ${y}px`;
        const at = document.elementFromPoint(to.clientX, to.clientY)?.closest('.place, .panel, .museum-shelf') ?? null;
        if (at !== over) { over?.classList.remove('over'); at?.classList.add('over'); over = at; }
      };
      const stop = (to: PointerEvent) => {
        removeEventListener('pointermove', go); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop);
        if (!carrying) return;
        carrying = false; skip = true; setTimeout(() => { skip = false; });
        ghost.remove(); el.classList.remove('lifted'); over?.classList.remove('over');
        if (to.type !== 'pointerup' || !over) return;
        if (open === 'painting') looking = p;
        if (over.matches('.place')) put(p, Number(over.getAttribute('data-at'))); else if (m.up.includes(p)) down(p);
      };
      addEventListener('pointermove', go); addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
    };
  }
  /** A painting you can look at, or carry about. */
  function framed(p: Painting): HTMLElement {
    const b = h('button.card', { 'data-id': p.id, 'aria-label': describe(CARDS[p.id], asHung(p)), 'aria-pressed': String(seen() === p), onclick: () => { if (skip) return; if (seen() === p) looking = open = null; else show(p); sound.arrive(); draw(); } }, face(CARDS[p.id], asHung(p)));
    infoFor(b, () => ({ def: CARDS[p.id], n: asHung(p) }));
    carried(b, p);
    return b;
  }

  // ---- what you see
  function head(): HTMLElement {
    const city = cityOf(m), next = nextCity(m), done = cityDone(m);
    const name = h('input.museum-name', { value: museumName(), 'aria-label': tr('Museum name'), maxlength: '28', oninput: () => { const typed = name.value.trim(); m.name = !typed || typed === tr('My museum') ? newMuseum().name : typed; save(); } });
    const far = Math.min(1, m.visitors / city.visitors, m.beaten.length / city.rivals);
    const way = h('button.quiet.to-city', { title: tr('Cities'), onclick: () => openCities(draw) }, h('b', null, tr(city.name)), h('i.bar', { style: `--at:${Math.round(100 * far)}%` }),
      h('small', null, done && next ? tr('Ready to move to {city}', { city: tr(next.name) }) : tr('{n} of {goal} visitors, {won} of {rivals} rivals beaten', { n: big(Math.min(m.visitors, city.visitors)), goal: big(city.visitors), won: Math.min(m.beaten.length, city.rivals), rivals: city.rivals })));
    way.classList.toggle('done', done && !!next);
    return h('div.museum-head', null, h('div.where', null, name, h('button.quiet', { onclick: () => prizeCabinet(draw) }, tr('Prizes'), ' ', h('b', null, `${prizesWon(m)}/${PRIZES.length}`))), way,
      h('div.hourly', null, h('div', null, h('b', null, big(now.all)), h('small', null, tr('visitors an hour'))),
        m.up.some(Boolean) || m.depot.length ? h('button.quiet', { disabled: seeking, title: tr('Hangs your paintings so that the most visitors come. It chooses which ones, where they hang and which ability each one uses.'), onclick: () => void rearrange() }, seeking ? tr('Trying it out…') : tr('Best arrangement')) : null),
      h('div.till', null, collect, h('div', null, level, room)));
  }
  /** How the collection box is filling up. It's drawn again every second. */
  function till(): void {
    const full = isFull(m), left = fullAt(m) - Date.now(), busy = now.all > 0;
    amount.textContent = big(m.box); collect.disabled = m.box < 1; collect.classList.toggle('full', full);
    level.style.setProperty('--at', `${busy ? Math.min(100, Math.max(0, 100 - (100 * left) / (boxHours(m) * 3_600_000))) : 0}%`);
    room.textContent = !busy ? tr('Nobody visits bare walls') : full ? tr('Full: nobody else comes in') : tr('Full in {time}', { time: lasting(left) });
  }
  function wall(): HTMLElement {
    const cost = placeCost(m), more = cost ? h('div.place', null, h('div.spot-free.for-sale', null, h('span', null, tr('One more place')), h('button.primary.priced', { disabled: m.soldi < cost, 'aria-label': tr('Add a place to your wall for {m}', { m: soldi(cost) }), onclick: () => { if (addPlace(m)) { sound.buy(); kept(); } } }, icon('soldo'), big(cost)))) : null;
    const row = h('div.salon', { style: `--n:${m.up.length + (cost ? 1 : 0)}` }, ...m.up.map((p, i) => {
      if (!p) { const x = seen(), stored = x && !isLot(x) && !m.up.includes(x) ? x : null; return h('div.place', { 'data-at': String(i) }, h('button.spot-free', { onclick: () => { if (stored) { put(stored, i); turnTo('storeroom'); } else turnTo(m.depot.length ? 'storeroom' : 'auction'); } }, stored ? tr('Hang it here') : tr('Free'))); }
      const n = now.each[i]!.n, was = before.get(p), acts = actsOf(m, p).filter((a) => a === 'touch' || a === 'rehang'), idle = !usedToday(p);
      const x = h('div.place', { 'data-at': String(i) }, framed(p), h('div.under', null, h('b.crowd', { title: tr('Visitors an hour') }, `${big(n)}/h`),
        ...(idle ? acts.map((a) => h('button.quiet.do', { onclick: () => act(p, a) }, ACTS()[a])) : []), idle && p.use.includes('Wayfarers') ? h('small.do', null, tr('Can move')) : null));
      if (seen() === p) x.classList.add('looked-at');
      if (was !== undefined && Math.abs(n - was) >= 1) x.append(h(`b.arriving${n < was ? '.less' : ''}` as 'b', { 'aria-hidden': 'true' }, `${n < was ? '−' : '+'}${big(Math.abs(n - was))}`));
      return x;
    }), more);
    before = new Map(m.up.flatMap((p, i) => (p ? [[p, now.each[i]!.n]] : [])));
    return row;
  }
  function notes(): HTMLElement {
    const away = awayNote();
    return h('div.wall-notes', null, away ? h('p.while-away', null, away) : null, ...now.wall.map(([what, n]) => h('span', null, `${what} `, h('b', null, n))));
  }

  /** The painting the panel is about, if it's open at one: on the wall, in the auction or in the storeroom. */
  function seen(): Painting | Lot | null {
    const x = looking, on = x && !isLot(x) && m.up.includes(x);
    if (open === 'painting') return on ? x : m.up.find((p) => p) ?? null;
    return x && (open === 'auction' ? isLot(x) : open === 'storeroom' && !isLot(x) && !on) ? x : null;
  }
  /** The label of the painting you're looking at: what it does here, who comes, and what you can do with it. */
  function label(): HTMLElement {
    const x = seen();
    if (!x) return h('section.label', null, h('h2', null, tr('An empty wall')), h('p', null, tr('After every match, the paintings your opponent played are sold at the auction, and the strongest one you played. Buy one and it hangs here. Everybody who comes to see it leaves a soldo in the box, also while the game is closed.')),
      h('p.hint', null, tr('Soldi pay for restorations and more places. Florins, from your matches, pay for paintings.')));
    const c = CARDS[x.id], at = isLot(x) ? -1 : m.up.indexOf(x), more = at >= 0 && distorted(m, at), two = cityOf(m).abilities > 1;
    const why: [string, number][] = at >= 0 ? now.each[at]!.why : [[tr('Any painting'), BASE], [tr('Its Power'), EACH * x.power], ...(x.beat ? [[tr('It won its room'), BEAT] as [string, number]] : [])];
    if (at < 0 && !isLot(x) && x.fixed) why.push([trn(x.fixed, '{n} restoration', '{n} restorations'), why.reduce((n, [, v]) => n + v, 0) * (2 ** x.fixed - 1)]);
    const trait = (t: Archetype) => {
      const inside = [h('b', null, tagName(t)), h('span', null, traitText(t, more))];
      if (isLot(x)) return h('div.trait', null, ...inside);
      if (!x.use.includes(t)) return h('button.trait', { title: `${tr('Use this one instead')}: ${traitText(t, more)}`, onclick: () => { useTrait(m, x, t); sound.plaque(); kept(); } }, ...inside);
      const a = TRAITS[t].act, can = a && actsOf(m, x).includes(a), used = usedToday(x) && (a === 'touch' || a === 'rehang');
      return h('div.trait.on', null, ...inside, can ? h('button.quiet.do', { disabled: used, onclick: () => act(x, a) }, used ? tr('Again tomorrow') : ACTS()[a]) : null);
    };
    const nudge = (by: number) => { const to = at + by, name = by < 0 ? tr('Move it left') : tr('Move it right'), b = h('button.round', { disabled: to < 0 || to >= m.up.length, 'aria-label': name, title: name, onclick: () => put(x as Painting, to) }, icon('arrow')); b.classList.add(by < 0 ? 'left' : 'right'); return b; };
    const el = h('section.label', null, h('header', null, h('h2', null, c.name), h('small', null, [credit(x.id)?.artist, tr('{n} Power', { n: x.power }), more ? tr('distorted') : '', isLot(x) && x.unique ? tr('unique') : ''].filter(Boolean).join(', ')), at >= 0 && m.up.length > 1 ? h('span.nudge', null, nudge(-1), nudge(1)) : null),
      h('div.about-it', null, h('div.traits', null, c.tags.length > cityOf(m).abilities && !isLot(x) ? h('small', null, two ? tr('It uses two of these. Choose which.') : tr('It uses one of these. Choose which.')) : null, ...c.tags.map(trait)),
        h('ul.why', null, ...why.map(([what, n]) => h('li', null, h('span', null, what), h('b', null, `${n < 0 ? '−' : '+'}${big(Math.abs(n))}`))), h('li.total', null, h('span', null, tr('Visitors an hour')), h('b', null, big(why.reduce((n, [, v]) => n + v, 0))))), isLot(x) ? sale(x) : tools(x, at)));
    return el;
  }
  function sale(x: Lot): HTMLElement {
    const mine = owned(m, x.id), cost = price(x.power);
    return h('div.tools', null, h('div.row', null, h('button.primary.priced', { disabled: !wants(m, x) || cost > store.record.florins, onclick: () => buyLot(x) }, tr('Buy it'), h('b', null, icon('coin'), String(cost))),
      h('p.hint', null, m.sold ? tr('You’ve already bought one from this auction.') : x.unique ? `${tr('Unique: {card} keeps this name plate for good.', { card: CARDS[x.id].name })}${mine ? ` ${tr('Yours keeps its restorations and the higher Power.')}` : ''}` : mine ? (mine.power < x.power ? tr('You have it with {n} Power. This one takes its place and keeps its restorations.', { n: mine.power }) : tr('You already have it, with {n} Power.', { n: mine.power }))
        : tr('Brings rivals to your door: {names}.', { names: callers(x.id) }))));
  }
  /** Who a painting brings, the ones you haven't beaten first. */
  const callers = (id: string) => { const all = drawnBy(id), list = [...all.filter((x) => !m.beaten.includes(x)), ...all.filter((x) => m.beaten.includes(x))]; return list.slice(0, 3).map((x) => rivalFrom(x)!.short).join(', ') + (list.length > 3 ? '…' : ''); };
  function tools(p: Painting, at: number): HTMLElement {
    const cost = mendCost(m, p), next = MENDS[p.fixed];
    return h('div.tools', null, h('div.row', null,
      h('div.looks', { 'aria-label': tr('Restorations') }, ...MENDS.map((x, i) => { const s = sample('button', x.part, x.choice, p.id, { title: `${i + 1}. ${tr(x.choice.name)}`, 'aria-label': tr(x.choice.name), onclick: () => customise(p.id, draw) }), open = store.opened[p.id]?.includes(x.choice.id); s.classList.toggle('shut', !open); s.classList.toggle('to-come', i === p.fixed); if (!open) s.append(icon('lock')); return s; })),
      cost ? h('button.primary.priced', { disabled: m.soldi < cost, title: tr('Its crowd doubles, and {look} opens for this card', { look: tr(next.choice.name) }), onclick: () => restore(p) }, tr('Restore'), h('b', null, icon('soldo'), big(cost))) : next ? h('small', null, tr('{city} can’t restore it further', { city: tr(cityOf(m).name) })) : null,
        at >= 0 ? h('button.quiet', { onclick: () => down(p) }, tr('Take it down')) : h('button.quiet', { disabled: !m.up.includes(null), title: m.up.includes(null) ? null : tr('Your wall is full. Carry it to a place to change them over.'), onclick: () => { put(p, m.up.indexOf(null)); show(p); draw(); } }, tr('Hang it up')),
        h('button.quiet.priced', { onclick: () => part(p) }, tr('Sell#verb'), h('b', null, icon('coin'), String(worth(p))))));
  }

  /** The shelf at the bottom, with a tab for everything there is to do here. The one that's open closes when you press it again. */
  function shelf(): HTMLElement {
    const doors: [Tab, string, number][] = [['painting', tr('This painting'), 0], ['auction', tr('Auction'), m.sold ? 0 : m.lots.length], ['storeroom', tr('Storeroom'), m.depot.length], ['door', tr('At the door'), m.door.length], ['patrons', tr('Patrons'), 0]];
    const el = h('div.museum-shelf.plates', { role: 'tablist' }, ...doors.map(([id, name, n]) => h('button.brass', { role: 'tab', 'aria-selected': String(id === open), onclick: () => turnTo(open === id ? null : id) }, name, n ? h('b', null, String(n)) : null)));
    if (m.fresh) el.children[1].classList.add('news');
    return el;
  }
  /** Whatever is open, above the shelf. The auction and the storeroom have the painting you've picked beside them. */
  function panel(): HTMLElement | null {
    if (!open) return null;
    const list = open === 'painting' ? null : h('div.drawer-body', null, ...{ auction, storeroom, door, patrons }[open]()), about = !list || seen() ? label() : null;
    const el = h('section.panel', null, list, about, h('button.round.put-away', { 'aria-label': tr('Close'), title: tr('Close'), onclick: () => turnTo(null) }, icon('arrow')));
    if (list && about) el.classList.add('wide');
    if (open !== opened) el.classList.add('coming');
    return el;
  }
  function auction(): HTMLElement[] {
    if (!m.lots.length) return [h('p.hint', null, auctionNote())];
    return [h('p.hint', null, auctionNote()), h('div.lots', null, ...m.lots.map((x) => {
      const cost = price(x.power), b = h('button.card', { 'aria-label': describe(CARDS[x.id], asHung(x)), 'aria-pressed': String(looking === x), onclick: () => { looking = looking === x ? null : x; sound.arrive(); draw(); } }, face(CARDS[x.id], asHung(x)));
      tipFor(b, () => ({ def: CARDS[x.id], n: asHung(x) }));
      const el = h('div.lot', null, b, h('button.primary.priced', { disabled: !wants(m, x) || cost > store.record.florins, 'aria-label': tr('Buy {name} for {m}', { name: CARDS[x.id].name, m: florins(cost) }), onclick: () => buyLot(x) }, icon('coin'), String(cost)), x.own ? h('small', null, tr('Played by you')) : null);
      if (m.sold) el.classList.add(took(m, x) ? 'yours' : 'gone');
      return el;
    }))];
  }
  function storeroom(): HTMLElement[] {
    return [h('p.hint', null, tr('{n} of {all} paintings have been yours so far.', { n: m.had.length, all: PAINTINGS.length }), ' ', m.depot.length ? tr('These wait here until you hang them again.') : tr('Paintings you take down wait here.')),
      h('div.lots', null, ...m.depot.map((p) => h('div.lot', null, framed(p), h('small', null, p.fixed ? trn(p.fixed, '{n} restoration', '{n} restorations') : tagNames(CARDS[p.id].tags)))))];
  }
  function door(): HTMLElement[] {
    const rate = callRate(m), book = h('button.quiet', { onclick: guestBook }, tr('Guest book'), ' ', h('b', null, tr('{n} of {all}', { n: m.beaten.length, all: STARTER_DECKS.length })));
    return [h('div.row', null, book, h('p.hint', null, m.door.length >= WAITING ? tr('Nobody else can wait until one of these has gone.') : rate ? tr('What hangs on your wall decides who comes. The next one is here in about {time}.', { time: lasting(((KNOCK - m.knock) / rate) * 3_600_000) }) : tr('Hang a painting and rivals come to see it.'))),
      ...m.door.map((id) => { const r = rivalFrom(id)!; return h('button.guest', { onclick: () => openDoor(id, draw) }, h('img', { src: `./ui/covers/${r.face}.webp`, alt: '' }), h('span', null, h('b', null, r.name), h('small', null, tagNames(r.deck.tags))), m.beaten.includes(id) ? icon('check') : null, h('span.brass', null, tr('Play'))); })];
  }
  const patrons = (): HTMLElement[] => [h('p.hint', null, tr('Do this in your matches, and a patron pays you florins.')), h('div.requests', null, ...m.requests.map((r) => requestRow(requestText(r), r.have, KINDS[r.kind].goal, KINDS[r.kind].pay)))];

  function draw(): void {
    now = crowds(m); waiting = [...m.door];
    if (looking && (isLot(looking) ? !m.lots.includes(looking) : !m.up.includes(looking) && !m.depot.includes(looking))) { looking = null; if (open === 'painting') open = null; }
    if (open === 'auction' && m.fresh) { m.fresh = false; save(); }
    const same = open === opened, at = same ? root.querySelector('.drawer-body')?.scrollTop ?? 0 : 0, tab = [...root.querySelectorAll('.museum-shelf button')].indexOf(document.activeElement!), inside = root.querySelector('.panel')?.contains(document.activeElement);
    root.style.setProperty('--room', `url('${hallOf(m)}')`);
    // On Berlin's bare wall a faint shadow is enough. The other halls are full of things to get lost among.
    people.el.classList.toggle('faint', hallNow(m) === 'hall-0');
    // The visitors stay where they are while everything around them is drawn again.
    for (const x of [...root.children]) if (x !== people.el) x.remove();
    root.append(signs(tr('Your museum'), '#wall', h('span.purse-tag.soldi', { title: soldi(m.soldi) }, icon('soldo'), h('b', null, big(m.soldi))), purse()),
      head(), wall(), notes(), h('div.museum-floor', null, panel()), shelf());
    till(); come(); opened = open;
    if (inside) root.querySelector<HTMLElement>('.panel .put-away')?.focus({ preventScroll: true });
    if (tab >= 0) root.querySelectorAll<HTMLElement>('.museum-shelf button')[tab]?.focus({ preventScroll: true });
    if (at) root.querySelector('.drawer-body')?.scrollTo(0, at);
    // On a phone the panel is further down the page.
    if (!same && open && innerWidth <= 820) root.querySelector('.panel')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  /** Nobody comes in any more once the box is full, and whoever was there goes home. */
  const come = () => people.set(isFull(m) ? 0 : howMany(now.all));
  const people = visitors(() => [...root.querySelectorAll<HTMLElement>('.place > .card')].map((c) => { const r = c.getBoundingClientRect(), p = m.up[Number(c.parentElement!.dataset.at)]; return [(r.left + r.width / 2 - root.getBoundingClientRect().left) / innerWidth, p ? now.each[m.up.indexOf(p)]?.n ?? 1 : 1]; }));
  root.append(people.el);
  root.addEventListener('click', (e) => { if (open && !skip && !(e.target as Element).closest('button, input, a, .panel, .museum-shelf, .place, .museum-head, .signs')) { sound.tap(); turnTo(null); } });
  draw();

  // Time goes by while you watch.
  let shown = false;
  const clock = setInterval(() => {
    if (!root.isConnected) { if (shown) clearInterval(clock); return; }
    shown = true;
    pass(m);
    const came = m.door.filter((id) => !waiting.includes(id)), busy = carrying || document.activeElement?.matches('.museum-name') || !!document.querySelector('dialog[open]');
    if (came.length) { waiting = [...m.door]; save(); sound.knock(); toast(tr('{name} is at the door.', { name: rivalFrom(came.at(-1)!)!.name })); }
    const next = crowds(m);
    if (!busy && (came.length || root.querySelectorAll('.guest').length !== (open === 'door' ? m.door.length : 0) || Math.floor(next.all) !== Math.floor(now.all))) { draw(); return; }
    // Whatever runs out counts down while you watch.
    if (String(next.wall) !== String(now.wall)) { now.wall = next.wall; root.querySelector('.wall-notes')?.replaceWith(notes()); }
    till(); come();
  }, 1000);
  return root;
}

export const ACTS = (): Record<Act, string> => ({ touch: tr('Press it'), rehang: tr('Rehang it'), burn: tr('Burn it'), repaint: tr('Repaint it') });
/** A number that runs up to what it's worth now. */
export function countUp(el: Element | null, from: number, to: number): void {
  if (!el) return;
  const start = performance.now(), step = (t: number) => {
    const k = Math.min(1, (t - start) / 700);
    el.textContent = big(from + (to - from) * (1 - (1 - k) ** 3));
    if (k < 1 && el.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
