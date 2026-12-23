import { CARDS } from '../engine/cards';
import { back, describe, face, infoFor, showCard, tipFor } from './card';
import { h, modal, toast } from './dom';
import { icon } from './icons';
import { requestRow } from './match';
import { topbar } from './menu';
import { florins, FRAMES, hung, KINDS, price, rankOf, RANKS, requestText, varnishPrice } from './meta';
import { sound } from './sound';
import { save, store } from './store';

export const applyWall = () => { document.documentElement.dataset.wall = String(store.museum.wall); };
export const purse = () => h('span.purse-tag', { title: florins(store.record.florins) }, icon('coin'), h('b', null, String(store.record.florins)));

/** Your own museum: the paintings you've bought, tonight's auction and what the patrons want. */
export function museumScreen(): HTMLElement {
  const m = store.museum, root = h('main.museum');

  function buy(id: string): void {
    const cost = price(id);
    if (store.record.florins < cost) { toast(`That costs ${florins(cost)}. You have ${store.record.florins}.`); return; }
    const before = rankOf(m);
    store.record.florins -= cost;
    m.owned[id] = { frame: 'silver', varnish: false };
    m.lots = m.lots.filter((x) => x !== id);
    save(); sound.buy(); draw();
    root.querySelector(`[data-id="${id}"]`)?.classList.add('new');
    const rank = rankOf(m);
    if (rank > before) { m.wall = rank; m.back = rank; save(); applyWall(); draw(); promoted(rank); }
  }
  function promoted(rank: number): void {
    const r = RANKS[rank];
    sound.paid();
    const d = modal(h('div.placard.ask', null, h('h2', null, `You’re now a ${r.name}`),
      h('p', null, `New wall colour: ${r.wall}. New card back: ${r.back}. Both are up already, and you can change them in your museum.`),
      h('div.card.mid', null, back()), h('div.row', null, h('button.primary', { onclick: () => d.close() }, 'Continue'))));
  }

  function inspect(id: string): void {
    const own = m.owned[id], cost = varnishPrice(id);
    const box = h('div.finish');
    const paint = () => box.replaceChildren(
      h('p', null, 'Frame'),
      h('div.swatches', { role: 'radiogroup', 'aria-label': 'Frame' }, ...FRAMES.map(([f, name]) => {
        const b = h('button', { role: 'radio', 'aria-checked': String(own.frame === f), 'aria-label': name, title: name, onclick: () => { own.frame = f; save(); sound.frame(); again(); } });
        b.classList.add(`f-${f}`);
        return b;
      })),
      own.varnish ? h('p', null, 'Freshly varnished.') : h('button.primary', {
        disabled: store.record.florins < cost,
        onclick: () => { store.record.florins -= cost; own.varnish = true; save(); sound.transform(); again(); },
      }, `Varnish it for ${cost}`, icon('coin')));
    const again = () => { document.querySelector('dialog')?.remove(); draw(); inspect(id); };
    paint();
    showCard(CARDS[id], undefined, box);
  }

  function draw(): void {
    const rank = rankOf(m), next = RANKS[rank + 1], n = hung(m);
    const name = h('input.museum-name', { value: m.name, 'aria-label': 'Museum name', maxlength: '28', oninput: () => { m.name = name.value.trim() || 'My museum'; save(); } });
    const wall = h('div.salon', null, ...Object.keys(m.owned).map((id) => {
      const b = h('button.card', { 'data-id': id, 'aria-label': describe(CARDS[id]), onclick: () => inspect(id) }, face(CARDS[id], undefined, true));
      infoFor(b, () => ({ def: CARDS[id], open: () => inspect(id) }));
      return b;
    }));
    const bare = h('div.bare', null, h('h2', null, 'Your walls are bare'), h('p', null, 'Buy your first painting at tonight’s auction. It hangs here, and the card gets its own frame in every match.'));
    const lots = m.lots.map((id) => {
      const cost = price(id), c = h('button.card', { 'aria-label': describe(CARDS[id]), onclick: () => showCard(CARDS[id]) }, face(CARDS[id]));
      tipFor(c, () => ({ def: CARDS[id] }));
      return h('div.lot', null, c, h('button.primary', { disabled: store.record.florins < cost, 'aria-label': `Buy ${CARDS[id].name} for ${florins(cost)}`, onclick: () => buy(id) }, 'Buy', icon('coin'), String(cost)));
    });
    const style = RANKS.map((r, i) => h('button.back-pick', {
      disabled: i > rank, 'aria-pressed': String(m.back === i), title: i > rank ? `${r.back}: hang ${r.at} paintings` : r.back, 'aria-label': r.back,
      onclick: () => { m.back = i; save(); sound.addCard(); draw(); },
    }, h('span', { style: `position:absolute;inset:0` }, Object.assign(h('span.back'), { className: `back b-${i}` })), i > rank ? icon('lock') : null));
    const walls = RANKS.map((r, i) => {
      const b = h('button.wall-pick', { disabled: i > rank, 'aria-pressed': String(m.wall === i), title: i > rank ? `${r.wall}: hang ${r.at} paintings` : r.wall, 'aria-label': r.wall,
        onclick: () => { m.wall = i; save(); applyWall(); sound.wallpaper(); draw(); } }, i > rank ? icon('lock') : null);
      b.dataset.wall = String(i);
      return b;
    });
    root.replaceChildren(topbar('Your museum', purse()),
      h('div.museum-body', null,
        h('section', null,
          h('div.plaque', null, name, h('b', null, RANKS[rank].name), next
            ? h('div.rank', null, h('i.bar', { style: `--at:${Math.round((100 * (n - RANKS[rank].at)) / (next.at - RANKS[rank].at))}%` }), h('small', null, `${n} of ${next.at} paintings to become a ${next.name}`))
            : h('small', null, `${n} paintings on the walls`)),
          n ? wall : bare),
        h('aside', null,
          h('h2', null, 'Tonight’s auction'), h('div.lots', null, ...lots), h('p.hint', null, m.lots.length ? 'New lots after every match.' : 'You own every painting there is.'),
          h('h2', null, 'Patrons’ requests'), h('div.requests', null, ...m.requests.map((r) => requestRow(requestText(r), r.have, KINDS[r.kind].goal, KINDS[r.kind].pay))),
          h('h2', null, 'Wall colour'), h('div.picks', null, ...walls),
          h('h2', null, 'Card back'), h('div.picks', null, ...style))));
  }
  draw();
  return root;
}
