import { tr, trn } from '../lang';
import { CARDS } from '../engine/cards';
import { openJars } from './brush';
import { credit, describe, face, infoFor, showCard, tipFor } from './card';
import { askFirst, h, modal, toast } from './dom';
import { icon } from './icons';
import { requestRow } from './match';
import { signs } from './menu';
import { addPlace, asking, CHANGE_COST, changeLots, florins, giveBack, hang, KINDS, newMuseum, PLACE_COST, price, requestText, setPay, setsOf, STAY, takeDown, takings, wallOf } from './meta';
import { hallOf, isBrush, pictureOf, PLACES, type Place, pointerOf, PRIZES, SHELVES, thingsFor } from './prizes';
import { sound } from './sound';
import { save, store } from './store';

/** Until you give it a name, it has one that follows the language. */
export const museumName = () => tr(store.museum.name);
export const purse = () => h('span.purse-tag', { title: florins(store.record.florins) }, icon('coin'), h('b', null, String(store.record.florins)));

/** Put the prizes you've chosen to use where they belong: on the table, on your cards and under your hand. */
export const applyTable = () => {
  const { table } = store.museum, set = (k: string, v: string) => document.documentElement.style.setProperty(k, v);
  for (const [place] of PLACES) if (place !== 'hall' && place !== 'pointer') set(`--table-${place}`, `url('${pictureOf(place, table[place])}')`);
  // The clocks you can win have their hands exactly in the middle. The rose clock has a dark face, so its hands are bright.
  if (table.watch) document.documentElement.dataset.watch = table.watch; else delete document.documentElement.dataset.watch;
  set('--hands', table.watch === 'nephrite' ? '1.75' : '');
  set('--point', pointerOf(table.pointer, false)); set('--point-lit', pointerOf(table.pointer, true));
  openJars();
};

/** The sound of putting a prize to use. */
const PLACED: Partial<Record<Place, () => void>> = { hall: sound.steps, back: sound.addCard, pointer: () => (isBrush(store.museum.table.pointer) ? sound.daub() : sound.takeUp()) };

/** A prize as you'd see it on a shelf. */
export const thing = (place: Place, id: string) => { const x = h('span.object', null, h('img', { src: pictureOf(place, id), alt: '' })); x.classList.add(`o-${place}`); return x; };
const owns = (id: string) => !id || store.museum.prizes.includes(id);

/** Every prize there is, in a cabinet with a door for each kind. The ones that are yours can be put to use here. It opens at the kind you ask for. */
export function prizeCabinet(changed: () => void = () => {}, start = 0): void {
  const m = store.museum, shelves = h('div.cabinet'), bare = (when: string) => { const x = h('span.prize.bare'); x.classList.add(when); return x; };
  const doors = SHELVES.map(([title, places], i) => {
    const all = PRIZES.filter((p) => places.includes(p.place));
    return h('button.brass', { role: 'tab', onclick: () => open(i) }, tr(title), h('b', null, `${all.filter((p) => owns(p.id)).length}/${all.length}`));
  });
  const place = (p: Place) => thingsFor(p).map((x) => {
    const mine = owns(x.id), used = m.table[p] === x.id, name = tr(x.name), made = x.made ? tr(x.made) : '', about = x.rare ? tr('{made}. Rare', { made }) : made;
    const inside = [thing(p, x.id), h('b', null, name), h('small', null, used ? tr('In use') : mine ? tr('Yours') : about)];
    if (!mine) return h('span.prize.locked', { title: tr('{name}: a draft prize', { name }) }, ...inside, icon('lock'));
    return h('button.prize', { 'aria-pressed': String(used), title: [name, about, x.does && tr(x.does)].filter(Boolean).join('. '), onclick: () => { m.table[p] = x.id; save(); applyTable(); (PLACED[p] ?? sound.arrive)(); fill(); changed(); } }, ...inside);
  });
  let at = start;
  const fill = () => {
    const places = SHELVES[at][1], table = places.length > 1;
    shelves.className = `cabinet of-${places[0]}`;
    // The empty ends of a shelf are there too. On a phone the shelves are shorter, so other ends are empty.
    shelves.replaceChildren(...places.flatMap((p) => [...place(p), ...(p === 'watch' ? [bare('narrow')] : [])]), ...(table ? [1, 2, 3].map(() => bare('broad')) : places[0] === 'back' ? [bare('any')] : []));
  };
  const open = (i: number) => { at = i; doors.forEach((b, n) => { b.setAttribute('aria-selected', String(n === i)); b.tabIndex = n === i ? 0 : -1; }); fill(); };
  open(start);
  const d = modal(h('div.showcase.prizes', null,
    h('header', null, h('h2', null, tr('Prizes')), h('div.plates', { role: 'tablist' }, ...doors), h('button.quiet', { onclick: () => d.close() }, tr('Close'))),
    h('div.pile-body', null, h('p.hint', null, tr('Win a draft for another one, and press one of yours to use it.')), shelves)));
}

/** One shelf with a few of the prizes. Press it to open the whole cabinet. */
export function prizeShelf(things: [Place, string][], label: string, changed?: () => void): HTMLElement {
  return h('button.shelf-of-prizes', { onclick: () => prizeCabinet(changed) }, h('span.cabinet', null, ...things.map(([p, id]) => h('span.prize', null, thing(p, id)))),
    h('span.shelf-tag', null, label, h('b', null, `${store.museum.prizes.length}/${PRIZES.length}`)));
}

/** Your own museum: the paintings on show, tonight's auction, what the patrons want, and the prizes you use. */
export function museumScreen(): HTMLElement {
  const m = store.museum, root = h('main.museum'), full = () => m.show.length >= wallOf(m);

  function buy(id: string): void {
    const cost = hang(m, id, store.record.florins);
    if (!cost) { toast(full() ? tr('Your walls are full. A place opens when a painting leaves.') : tr('That costs {m}. You have {florins}.', { m: florins(asking(m, id)), florins: store.record.florins })); return; }
    store.record.florins -= cost;
    save(); sound.buy(); draw();
    root.querySelector(`[data-id="${id}"]`)?.classList.add('new');
  }

  /** A painting bought by mistake can go back until you've played a match. */
  function undo(id: string): void {
    store.record.florins += giveBack(m, id);
    save(); sound.removeCard(); sound.coin(); draw();
  }

  /** One from before your last match can only be thrown away. Nobody pays for it. */
  function remove(id: string): void {
    askFirst(tr('Take {card} down?', { card: CARDS[id].name }), tr('It leaves your museum now, and you don’t get any florins back.'), tr('Take it down'), tr('Leave it up'), () => { takeDown(m, id); save(); sound.removeCard(); draw(); });
  }
  function widen(): void {
    askFirst(tr('Add a place to your walls?'), tr('It costs {m} and stays for good. You have {florins}.', { m: florins(PLACE_COST[m.extra]), florins: store.record.florins }), tr('Add it'), tr('Not now'), () => {
      store.record.florins -= addPlace(m, store.record.florins);
      save(); sound.buy(); draw();
    });
  }
  function change(): void {
    store.record.florins -= changeLots(m, store.record.florins, store.wins);
    save(); sound.coin(); sound.unpack(); draw();
    root.querySelector('.lots')?.classList.add('new');
  }

  /** The places on your walls, and one more you can have added. A painting has a brass tag that says how long it stays. */
  function wall(): HTMLElement {
    const places = wallOf(m), cost = PLACE_COST[m.extra], across = [0, 3, 4, 5].find((n) => n * 2 >= places + (cost ? 1 : 0)) ?? 5;
    const more = cost && h('div.spot-free.for-sale', null, h('span', null, tr('One more place')), h('button.primary.priced', { disabled: store.record.florins < cost, 'aria-label': tr('Add a place to your walls for {m}', { m: florins(cost) }), title: tr('It stays for good'), onclick: widen }, icon('coin'), String(cost)));
    return h('div.salon', { style: `--across:${across}` }, ...Array.from({ length: places }, (_, i) => {
      const x = m.show[i];
      if (!x) return h('div.spot-free', null, h('span', null, tr('Free')));
      const b = h('button.card', { 'data-id': x.id, 'aria-label': describe(CARDS[x.id]), onclick: () => showCard(CARDS[x.id]) }, face(CARDS[x.id], undefined, true));
      infoFor(b, () => ({ def: CARDS[x.id] }));
      const back = x.bought && h('button.quiet.undo', { title: tr('Give it back and get {m}', { m: florins(x.bought.paid) }), 'aria-label': tr('Give {card} back and get {m}', { card: CARDS[x.id].name, m: florins(x.bought.paid) }), onclick: () => undo(x.id) }, icon('undo'), tr('Undo'));
      const down = !back && h('button.quiet.undo', { title: tr('Take it down, without a refund'), 'aria-label': tr('Take {card} down, without a refund', { card: CARDS[x.id].name }), onclick: () => remove(x.id) }, tr('Remove'));
      return h('div.hung-here', null, b, h('div.under', null, h('small.stays', null, trn(x.left, 'Last match', '{n} matches')), back, down));
    }), more || null);
  }
  function lot(id: string): HTMLElement {
    const cost = asking(m, id), sale = id === m.sale, now = m.show.map((x) => x.id), then = [...now, id], more = setPay(then) - setPay(now);
    const c = h('button.card', { 'aria-label': describe(CARDS[id]), onclick: () => showCard(CARDS[id]) }, face(CARDS[id]));
    tipFor(c, () => ({ def: CARDS[id] }));
    const x = h('div.lot', null, c, h('small', { title: credit(id)?.artist ?? '' }, tr('Mastery {n}', { n: store.wins[id] ?? 0 })),
      h('button.primary', { disabled: store.record.florins < cost || full(), title: tr('Hang it in your museum'), 'aria-label': tr(sale ? 'Hang {card} for {cost}, half price' : 'Hang {card} for {cost}', { card: CARDS[id].name, cost: florins(cost) }), onclick: () => buy(id) }, icon('coin'), sale ? h('s', null, String(price(id))) : null, String(cost)),
      more > 0 ? h('small.makes-set', { title: setsOf(then).filter((s) => s.ids.includes(id)).map((s) => s.name).join(', ') }, tr('Set +{more}', { more })) : null);
    if (sale) { x.classList.add('sale'); c.append(h('span.half', null, tr('Half price'))); }
    return x;
  }
  function draw(): void {
    const name = h('input.museum-name', { value: museumName(), 'aria-label': tr('Museum name'), maxlength: '28', oninput: () => { const typed = name.value.trim(); m.name = !typed || typed === tr('My museum') ? newMuseum().name : typed; save(); } });
    const sets = setsOf(m.show.map((x) => x.id));
    root.style.setProperty('--room', `url('${hallOf(m)}')`);
    root.replaceChildren(signs(tr('Your museum'), '#menu', purse()),
      h('div.museum-body', null,
        h('section', null,
          h('div.entry', null, h('div.plaque', null, name, h('p', null, tr('A painting hangs here for {stay} matches, and visitors pay to see it. Meanwhile, that card gets 2 mastery points from a win and 1 from a loss. If it isn’t in your deck, it gets 1 when it leaves.', { stay: STAY }))), prizeShelf((['candle', 'watch', 'back', 'pointer'] as Place[]).map((p) => [p, m.table[p]]), tr('Prizes'), draw)),
          wall(),
          h('div.takings', null, h('b', null, icon('coin'), m.show.length ? tr('{m} after your next match', { m: florins(takings(m)) }) : tr('Nobody visits bare walls')),
            ...sets.map((x) => h('span', null, `${x.name} `, h('b', null, `+${x.pay}`))),
            sets.length ? null : h('small', null, tr('Two paintings by one painter, or of one archetype, make a set that pays extra.')))),
        h('aside', null,
          h('h2', null, tr('Tonight’s auction')), h('div.lots', null, ...m.lots.map(lot)),
          h('p.hint', null, full() ? tr('Your walls are full. A place opens when a painting leaves.') : m.lots.length ? tr('New paintings after every match. The one with the least mastery is half price.') : tr('Everything is sold. New paintings come after your next match.')),
          h('button.quiet.change-lots.priced', { disabled: m.changed || store.record.florins < CHANGE_COST, title: tr('Eight other paintings, with a new one at half price. Once after every match.'), onclick: change }, m.changed ? tr('Changed. You can do it again after a match.') : tr('Bring in other paintings'), m.changed ? null : h('b', null, icon('coin'), String(CHANGE_COST))),
          h('h2', null, tr('Patrons’ requests')), h('div.requests', null, ...m.requests.map((r) => requestRow(requestText(r), r.have, KINDS[r.kind].goal, KINDS[r.kind].pay)))),
      ));
  }
  draw();
  return root;
}
