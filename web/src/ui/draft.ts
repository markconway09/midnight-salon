import { tr, trn } from '../lang';
import { CARDS } from '../engine/cards';
import { type Draft, DRAFT_FEE, DRAFT_PAY, GOAL, LIVES, ROUNDS, TOP, choose, chooseRule, drafted, leanings, suits, newDraft, ruling, spent } from '../engine/draft';
import { HOUSE } from '../engine/house';
import { artUrl, back, describe, face, infoFor, textOf, tipFor } from './card';
import { calm, h, modal, sleep, toast } from './dom';
import { icon } from './icons';
import { difficulty, signs, tray } from './menu';
import { florins } from './meta';
import { stow, ghost, turn } from './motion';
import { applyTable, purse } from './museum';
import { award, pictureOf, type Place, PRIZES, type Prize, settleDraft, SHELVES, SPARE } from './prizes';
import { sound } from './sound';
import { KEPT, newDeckId, save, store } from './store';
import { tagName, tagNames } from './tags';

const inWins = (n: number) => trn(n, '{n} win', '{n} wins');

/** One line about where a draft has got to, for the Play menu. */
export function draftNote(d: Draft | null): string {
  if (d?.due) return tr('You won! Your prize is waiting to be opened.');
  if (!d || d.over) return tr('Build a deck one pick at a time. Win {goal} matches and you win a prize. Costs {draftfee}.', { goal: GOAL, draftfee: florins(DRAFT_FEE) });
  if (ruling(d)) return tr('Carry on: choose your house rule.');
  if (!drafted(d)) return tr('Carry on: {picks} of {rounds} cards picked.', { picks: d.picks.length, rounds: ROUNDS.length });
  return trn(LIVES - d.losses, 'Carry on: {wins} of {goal} wins, {n} candle left.', 'Carry on: {wins} of {goal} wins, {n} candles left.', { wins: d.wins, goal: GOAL });
}

/** Three candles. Each loss puts one out. */
export function lives(d: Draft): HTMLElement {
  const left = LIVES - d.losses;
  return h('div.candles.lives', { role: 'img', 'aria-label': tr('{left} of {lives} candles left', { left, lives: LIVES }), title: tr('{left} of {lives} candles left', { left, lives: LIVES }) },
    ...Array.from({ length: LIVES }, (_, i) => { const c = h('i.candle', null, h('i.flame'), h('i.smoke')); c.classList.toggle('out', i >= left); return c; }));
}

/** A florin for every win so far, in as many places as it takes to win the draft. */
export function wins(d: Draft): HTMLElement {
  const label = tr('{wins} of {goal} wins', { wins: d.wins, goal: GOAL });
  return h('div.wins', { role: 'img', 'aria-label': label, title: label }, ...Array.from({ length: GOAL }, (_, i) => { const x = h('i.win'); x.classList.toggle('on', i < d.wins); return x; }));
}

const thing = (p: Prize) => { const x = h('span.object', null, h('img', { src: pictureOf(p.place, p.id), alt: '' })); x.classList.add(`o-${p.place}`); return x; };
/** Everything there is to win, standing in cabinets. */
const cabinets = () => h('div.cabinets', null, ...SHELVES.map(([title, places]) => {
  const all = PRIZES.filter((p) => places.includes(p.place));
  return all.length ? h('section', null, h('h3', null, tr(title)), h('div.cabinet', { style: `--across:${Math.min(5, all.length > 5 ? 4 : all.length)}` }, ...all.map((p) => {
    const mine = store.museum.prizes.includes(p.id), x = h('div.prize', null, thing(p), h('b', null, tr(p.name)), h('small', null, mine ? tr('Yours') : p.rare ? tr('{made}. Rare', { made: tr(p.made) }) : tr(p.made)));
    if (mine) x.classList.add('mine');
    return x;
  }))) : null;
}));
/** Where a prize goes the moment you win it. */
const placed = (p: Place) => (p === 'hall' ? tr('Your paintings hang there now.') : p === 'back' ? tr('It’s on the back of your cards now.') : p === 'pointer' ? tr('It’s your mouse pointer now.') : tr('It’s on your table from the next match on.'));
/** The house rule you're playing by, on its own small sign. */
const ruleSign = (d: Draft) => { const r = HOUSE[d.house ?? '']; return r ? h('div.house', null, h('img', { src: artUrl(r.art), alt: '' }), h('span', null, h('b', null, r.name), h('small', null, r.text))) : null; };

/** The draft is done. Its wins are paid, once, and it may have won a prize. */
export function closeDraft(d: Draft): void {
  if (d.over) return;
  store.record.florins += settleDraft(d, store.museum);
  store.bestDraft = Math.max(store.bestDraft, d.wins);
  save();
}

export function draftScreen(): HTMLElement {
  const root = h('main.setup.draft');
  // One from before there were prizes may have won enough already.
  if (store.draft && !store.draft.over && drafted(store.draft) && spent(store.draft)) closeDraft(store.draft);
  let busy = false;

  /** The twelve drawers of the draft, cheapest first. Each pick has its place waiting. */
  const slots = (d: Draft): HTMLElement => {
    const filled = d.picks.map((id, i) => ({ id, cost: ROUNDS[i], i })), now = d.picks.length;
    const rows = ROUNDS.map((cost, i) => ({ cost, i, id: filled[i]?.id })).sort((a, b) => a.cost - b.cost || a.i - b.i);
    return h('ol.deck-cards', null, ...rows.map(({ cost, i, id }) => {
      if (!id) {
        const li = h('li.empty', { 'aria-label': i === now ? tr('This pick') : tr('Still to pick') }, h('i', null, cost === TOP ? `${cost}+` : String(cost)));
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
    return h('p.leaning', null, top.length ? top.map(([t, n]) => `${tagName(t)} ${n}`).join(', ') : tr('No strategy yet.'));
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

  function enter(): void {
    if (store.record.florins < DRAFT_FEE) return;
    store.record.florins -= DRAFT_FEE;
    store.draft = newDraft(); save(); sound.stake(); draw(true);
  }
  /** The way in: what a draft is, what it costs and what there is to win. */
  function entrance(): HTMLElement[] {
    const short = DRAFT_FEE - store.record.florins;
    return [
      h('div.draft-head', null, h('h2', null, store.draft ? tr('Enter another draft') : tr('Enter a draft')),
        h('p', null, tr('Choose a house rule that both players have to follow, then build a deck one card at a time. Win {goal} matches before you lose {lives}, and one of the things below is yours. Which one is chance, but never one you already have.', { goal: GOAL, lives: LIVES }))),
      h('div.row', null, h('button.primary.large.priced', { disabled: short > 0, onclick: enter }, tr('Enter'), icon('coin'), String(DRAFT_FEE)),
        short > 0 ? h('p.hint', null, trn(short, 'You need {n} more florin. Every Regular match you play to dawn fills your purse a little.', 'You need {n} more florins. Every Regular match you play to dawn fills your purse a little.')) : null),
      cabinets(),
    ];
  }

  async function rule(id: string, button: HTMLElement): Promise<void> {
    if (busy || !chooseRule(store.draft!, id)) return;
    busy = true; save(); sound.hang();
    if (!calm.matches) {
      for (const x of root.querySelectorAll('.offered')) if (x !== button) x.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(46px) rotate(2deg)', opacity: 0 }], { duration: 300, easing: 'ease-in', fill: 'forwards' });
      await sleep(640);
    }
    busy = false; draw(true);
  }
  function rulings(d: Draft): HTMLElement[] {
    return [
      h('div.draft-head', null, h('h2', null, tr('Choose the house rule')), h('p', null, tr('It counts for you and your opponents, in every match of this draft.'))),
      h('div.offer.rules-offer', null, ...d.rules!.map((id) => {
        const r = HOUSE[id], b = h('button.offered.rule', { 'aria-label': `${r.name}: ${r.text}`, onclick: () => void rule(id, b) }, h('span.frame', null, h('img', { src: artUrl(r.art), alt: '' })),
          h('span.placard', null, h('b', null, r.name), h('span.rules', null, r.text)));
        return b;
      })),
    ];
  }

  function choosing(d: Draft, deal: boolean): HTMLElement[] {
    const at = d.picks.length;
    const cards = d.offer.map((id, i) => {
      const c = CARDS[id], leaf = h('span.leaf', null, face(c)), card = h('div.card', null, leaf);
      const b = h('button.offered', { 'aria-label': tr('Pick {c}', { c: describe(c) }), onclick: () => void pick(id, b) }, card,
        h('span.placard', null, h('b', null, c.name), h('span.rules', null, textOf(c)), h('span.tags', null, tagNames(c.tags))));
      infoFor(b, () => ({ def: c }));
      if (deal) queueMicrotask(() => turn(leaf, back(), 460, 60 + i * 120));
      return b;
    });
    if (deal) sound.reveal();
    return [
      h('div.draft-head', null, h('h2', null, tr('Pick {n} of {rounds}', { n: at + 1, rounds: ROUNDS.length })), h('p', null, tr('Take one. The other two go back into storage.'))),
      h('div.offer', null, ...cards),
    ];
  }

  function ready(d: Draft): (HTMLElement | null)[] {
    return [
      h('div.draft-head', null, h('div.standing', null, lives(d), h('div', null, h('h2', null, d.wins || d.losses ? tr('{wins} of {goal} wins', { wins: d.wins, goal: GOAL }) : tr('Your deck is ready')), wins(d),
        h('p', null, tr('Win {goal} matches to get a prize. Each loss puts out a candle, and the draft closes with the last one. Every win pays {draftpay} florins at the end.', { goal: GOAL, draftpay: DRAFT_PAY }))))),
      ruleSign(d),
      tray(d.picks),
      h('div.draft-head.small', null, h('h2', null, tr('Your opponent')), h('p', null, tr('A painter who drafted their deck too.')), h('div.row', null, difficulty(() => draw()))),
      h('div.row', null, h('button.primary.large', { onclick: () => { location.hash = '#draft-match'; } }, d.wins + d.losses ? tr('Next match') : tr('Start match')),
        keeper(d), h('button.quiet', { onclick: () => stop(d) }, tr('Close the draft'))),
    ];
  }

  /** Won: a prize to open. It stays here until it's opened, however often you leave. */
  function winner(d: Draft): HTMLElement[] {
    const open = () => {
      const p = d.due && award(store.museum);
      if (!p) return;
      d.due = false; save(); applyTable(); draw(); sound.paid();
      const ask = modal(h('div.placard.ask.won-it', null, h('h2', null, tr(p.name)), thing(p), h('p', null, [`${tr(p.made)}.`, p.rare && tr('A rare prize!'), placed(p.place), p.does && tr(p.does)].filter(Boolean).join(' ')), h('p.hint', null, tr('You can change what’s in use in your museum.')),
        h('div.row', null, h('button.primary', { onclick: () => ask.close() }, tr('Continue')))));
    };
    return [
      h('div.draft-head', null, h('div.standing', null, lives(d), h('div', null, h('h2', null, tr('You won the draft')), wins(d),
        h('p', null, tr('Your wins paid {n} florins, and you’ve won one of the things below.', { n: d.wins * DRAFT_PAY }))))),
      h('div.row', null, h('button.primary.large.priced', { onclick: open }, tr('Open your prize')), keeper(d)),
      cabinets(),
    ];
  }
  function closed(d: Draft): HTMLElement[] {
    const paid = d.wins * DRAFT_PAY, spare = d.wins >= GOAL && d.due === false && store.museum.prizes.length === PRIZES.length;
    return [
      h('div.draft-head', null, h('div.standing', null, lives(d), h('div', null, h('h2', null, tr('Your last draft closed with {wins}', { wins: inWins(d.wins) })), wins(d),
        h('p', null, [d.wins ? tr('It paid {paid} florins.', { paid }) : tr('No wins, so no florins that time.'), spare && tr('You own every prize, so a draft you win pays {spare} more instead.', { spare: SPARE }), store.bestDraft && tr('Your best draft is {wins}.', { wins: inWins(store.bestDraft) })].filter(Boolean).join(' '))))),
      tray(d.picks),
      h('div.row', null, keeper(d)),
      ...entrance(),
    ];
  }

  /** Decks of your own come after the onboarding. */
  const keeper = (d: Draft) => (store.onboarding ? null : h('button.quiet', { onclick: () => keep(d) }, tr('Keep this deck')));
  function keep(d: Draft): void {
    if (store.decks.some((x) => x.cards.slice().sort().join() === d.picks.slice().sort().join())) { toast(tr('This deck is already with yours.')); return; }
    const tags = suits(d.picks);
    store.decks.unshift({ id: newDeckId(), name: tags.length ? tr('Drafted: {kind}', { kind: tagName(tags[0]) }) : tr('Drafted deck'), note: KEPT, cards: d.picks.slice(), tags });
    save(); toast(tr('Kept. It stands on your own shelf now.'));
  }
  function stop(d: Draft): void {
    const ask = modal(h('div.placard.ask', null, h('h2', null, tr('Close this draft?')),
      h('p', null, d.wins ? tr('You’ll be paid {paid} florins for {wins}, and can start a new one.', { paid: d.wins * DRAFT_PAY, wins: inWins(d.wins) }) : tr('You haven’t won a match with it yet, so it pays nothing.')),
      h('div.row', null, h('button.primary', { onclick: () => { ask.close(); closeDraft(d); sound.paid(); draw(); } }, tr('Close the draft')), h('button.quiet', { onclick: () => ask.close() }, tr('Keep playing')))));
  }

  function draw(deal = false): void {
    const d = store.draft, picking = !!d && !d.over && !ruling(d) && !drafted(d);
    const now = !d ? entrance() : d.due ? winner(d) : d.over ? closed(d) : ruling(d) ? rulings(d) : picking ? choosing(d, deal) : ready(d);
    const body = h('div.draft-body', null, h('section', null, ...now.filter((x) => x !== null)), picking ? h('aside.deck-panel', null, ruleSign(d), h('h2', null, tr('Your deck')), strategies(d), slots(d)) : null);
    if (!picking) body.classList.add('done');
    root.replaceChildren(signs(tr('Draft'), '#play', purse()), body);
  }
  draw(true);
  return root;
}
