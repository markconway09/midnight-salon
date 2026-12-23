import { CARDS } from '../engine/cards';
import { type Draft, DRAFT_PAY, LIVES, ROUNDS, TOP, choose, drafted, leanings, suits, newDraft } from '../engine/draft';
import { back, describe, face, infoFor, textOf, tipFor } from './card';
import { calm, h, modal, sleep, toast } from './dom';
import { icon } from './icons';
import { backbar, rivals, tray } from './menu';
import { stow, ghost, turn } from './motion';
import { purse } from './museum';
import { sound } from './sound';
import { newDeckId, save, store } from './store';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One line about where a draft has got to, for the Play menu. */
export function draftNote(d: Draft | null): string {
  if (!d || d.over || !d.picks.length) return 'Build a deck one pick at a time, then see how far it gets.';
  if (!drafted(d)) return `Carry on: ${d.picks.length} of ${ROUNDS.length} cards picked.`;
  return `Carry on: ${plural(d.wins, 'win')}, ${plural(LIVES - d.losses, 'candle')} left.`;
}

/** Three candles. Each loss puts one out. */
export function lives(d: Draft): HTMLElement {
  const left = LIVES - d.losses;
  return h('div.candles.lives', { role: 'img', 'aria-label': `${left} of ${LIVES} candles left`, title: `${left} of ${LIVES} candles left` },
    ...Array.from({ length: LIVES }, (_, i) => { const c = h('i.candle', null, h('i.flame'), h('i.smoke')); c.classList.toggle('out', i >= left); return c; }));
}

/** The draft is done. Its wins are paid, once. */
export function closeDraft(d: Draft): void {
  if (d.over) return;
  d.over = true;
  store.record.florins += d.wins * DRAFT_PAY;
  store.bestDraft = Math.max(store.bestDraft, d.wins);
  save();
}

export function draftScreen(): HTMLElement {
  const root = h('main.setup.draft');
  if (!store.draft) { store.draft = newDraft(); save(); }
  let busy = false;

  /** The twelve drawers of the draft, cheapest first. Each pick has its place waiting. */
  const slots = (d: Draft): HTMLElement => {
    const filled = d.picks.map((id, i) => ({ id, cost: ROUNDS[i], i })), now = d.picks.length;
    const rows = ROUNDS.map((cost, i) => ({ cost, i, id: filled[i]?.id })).sort((a, b) => a.cost - b.cost || a.i - b.i);
    return h('ol.deck-cards', null, ...rows.map(({ cost, i, id }) => {
      if (!id) {
        const li = h('li.empty', { 'aria-label': i === now ? 'This pick' : 'Still to pick' }, h('i', null, cost === TOP ? `${cost}+` : String(cost)));
        if (i === now) li.classList.add('now');
        li.dataset.slot = String(i);
        return li;
      }
      const c = CARDS[id], b = h('div.strip', { 'aria-label': describe(c), tabindex: '0' }, h('i', null, String(c.cost)), h('span', null, c.name), h('b', null, c.sketch ? icon('sketch') : String(c.power)));
      b.style.backgroundImage = `linear-gradient(90deg, var(--ink) 34%, transparent), url("./art/${c.id}.webp")`;
      tipFor(b, () => ({ def: c }));
      const li = h('li', null, b);
      li.dataset.slot = String(i);
      return li;
    }));
  };
  const strategies = (d: Draft) => {
    const top = leanings(d.picks).filter(([, n]) => n > 1).slice(0, 3);
    return h('p.leaning', null, top.length ? top.map(([t, n]) => `${t} ${n}`).join(', ') : 'No strategy yet.');
  };

  async function pick(id: string, button: HTMLElement): Promise<void> {
    const d = store.draft!, at = d.picks.length;
    if (busy || !choose(d, id)) return;
    busy = true; save();
    const cards = [...root.querySelectorAll<HTMLElement>('.offered')], mine = button.querySelector<HTMLElement>('.card')!, from = mine.getBoundingClientRect();
    const slot = root.querySelector<HTMLElement>(`[data-slot='${at}']`)!;
    sound.pick();
    if (!calm.matches) {
      for (const x of cards) if (x !== button) x.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(46px) rotate(2deg)', opacity: 0 }], { duration: 300, easing: 'ease-in', fill: 'forwards' });
      mine.style.visibility = 'hidden';
      button.querySelector('.placard')?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
      await stow(ghost(root, from, from.width, face(CARDS[id])), slot.getBoundingClientRect(), 620);
    }
    sound.arrive();
    draw(true);
    if (scrollY > 60) scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
    root.querySelector(`[data-slot='${at}']`)?.classList.add('fresh');
    await sleep(calm.matches ? 0 : 420);
    busy = false;
  }

  function choosing(d: Draft, deal: boolean): HTMLElement[] {
    const at = d.picks.length;
    const cards = d.offer.map((id, i) => {
      const c = CARDS[id], leaf = h('span.leaf', null, face(c)), card = h('div.card', null, leaf);
      const b = h('button.offered', { 'aria-label': `Pick ${describe(c)}`, onclick: () => void pick(id, b) }, card,
        h('span.placard', null, h('b', null, c.name), h('span.rules', null, textOf(c)), h('span.tags', null, c.tags.join(', '))));
      infoFor(b, () => ({ def: c }));
      if (deal) queueMicrotask(() => turn(leaf, back(), 460, 60 + i * 120));
      return b;
    });
    if (deal) sound.reveal();
    return [
      h('div.draft-head', null, h('h2', null, `Pick ${at + 1} of ${ROUNDS.length}`), h('p', null, 'Take one. The other two go back into storage.')),
      h('div.offer', null, ...cards),
    ];
  }

  function ready(d: Draft): HTMLElement[] {
    return [
      h('div.draft-head', null, h('div.standing', null, lives(d), h('div', null, h('h2', null, d.wins || d.losses ? plural(d.wins, 'win') : 'Your deck is ready'),
        h('p', null, `Each loss puts out a candle. When all three are out, the draft closes and pays ${DRAFT_PAY} florins for every win.`)))),
      tray(d.picks),
      h('h2', null, 'Your opponent'), h('p', null, 'They drafted their deck too.'),
      rivals(() => draw()),
      h('div.row', null, h('button.primary.large', { onclick: () => { location.hash = '#draft-match'; } }, d.wins + d.losses ? 'Next match' : 'Start match'),
        h('button.quiet', { onclick: () => keep(d) }, 'Keep this deck'), h('button.quiet', { onclick: () => stop(d) }, 'Close the draft')),
    ];
  }

  function closed(d: Draft): HTMLElement[] {
    return [
      h('div.draft-head', null, h('div.standing', null, lives({ ...d, losses: LIVES }), h('div', null, h('h2', null, `The draft closes with ${plural(d.wins, 'win')}`),
        h('p', null, d.wins ? `It paid ${d.wins * DRAFT_PAY} florins. ` : 'No wins, so no florins this time. ', store.bestDraft ? `Your best draft is ${plural(store.bestDraft, 'win')}.` : null)))),
      tray(d.picks),
      h('div.row', null, h('button.primary.large', { onclick: () => { store.draft = newDraft(); save(); draw(true); } }, 'Start a new draft'), h('button.quiet', { onclick: () => keep(d) }, 'Keep this deck')),
    ];
  }

  function keep(d: Draft): void {
    if (store.decks.some((x) => x.cards.slice().sort().join() === d.picks.slice().sort().join())) { toast('This deck is already with yours.'); return; }
    const tags = suits(d.picks);
    store.decks.unshift({ id: newDeckId(), name: `Drafted ${tags[0] ?? 'deck'}`, note: 'Kept from a draft.', cards: d.picks.slice(), tags });
    save(); toast('Kept. It stands on your own shelf now.');
  }
  function stop(d: Draft): void {
    const ask = modal(h('div.placard.ask', null, h('h2', null, 'Close this draft?'),
      h('p', null, d.wins ? `You’ll be paid ${d.wins * DRAFT_PAY} florins for ${plural(d.wins, 'win')}, and can start a new one.` : 'You haven’t won a match with it yet, so it pays nothing.'),
      h('div.row', null, h('button.primary', { onclick: () => { ask.close(); closeDraft(d); sound.paid(); draw(); } }, 'Close the draft'), h('button.quiet', { onclick: () => ask.close() }, 'Keep playing'))));
  }

  function draw(deal = false): void {
    const d = store.draft!, picking = !drafted(d);
    root.replaceChildren(backbar('Draft', purse()), h(`div.draft-body${picking ? '' : '.done'}` as 'div', null,
      h('section', null, ...(picking ? choosing(d, deal) : d.over ? closed(d) : ready(d))),
      picking ? h('aside.deck-panel', null, h('h2', null, 'Your deck'), strategies(d), slots(d)) : null));
  }
  draw(true);
  return root;
}
