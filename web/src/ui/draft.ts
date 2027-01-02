import { tr, trn } from '../lang';
import { AUGMENTS } from '../engine/augments';
import { augmented, CARDS } from '../engine/cards';
import { augmenting, type Draft, DRAFT_FEE, DRAFT_PAY, enhance, ENHANCEMENTS, enhancing, GOAL, inDraft, LIVES, ROUNDS, choose, chooseRule, drafted, leanings, newDraft, numbersIn, ruling, spent, takes } from '../engine/draft';
import { HOUSE } from '../engine/house';
import { artUrl, back, describe, face, infoFor, type Numbers, textOf, tipFor } from './card';
import { h, minus, modal, sleep } from './dom';
import { icon } from './icons';
import { rules } from './keywords';
import { difficulty, signs, tray } from './menu';
import { florins } from './meta';
import { stow, ghost, turn } from './motion';
import { applyTable, prizeShelf, purse, thing } from './museum';
import { award, type Place, PRIZES, settleDraft, SHELVES, SPARE, wonAll } from './prizes';
import { sound } from './sound';
import { save, store } from './store';
import { labels, tagName } from './tags';

const inWins = (n: number) => trn(n, '{n} win', '{n} wins');

/** One line about where a draft has got to. */
export function draftNote(d: Draft | null): string {
  if (d?.due) return tr('You won! Your prize is waiting to be opened.');
  if (!d || d.over) return tr('Build a deck one pick at a time. Win {goal} matches and you win a prize. Costs {draftfee}.', { goal: GOAL, draftfee: florins(DRAFT_FEE) });
  if (ruling(d)) return tr('Carry on: choose your house rule.');
  if (!drafted(d)) return tr('Carry on: {picks} of {rounds} cards picked.', { picks: d.picks.length, rounds: ROUNDS });
  if (augmenting(d)) return tr('Carry on: augment a card, then play your next match.');
  if (enhancing(d)) return tr('Carry on: enhance a card, then play your next match.');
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

/** One prize of each kind you don't have yet. They stand there for as long as you're looking. */
const tempting = () => SHELVES.filter(([, places]) => !places.includes('hall')).map(([, places]): [Place, string] => { const all = PRIZES.filter((p) => places.includes(p.place)), left = all.filter((p) => !store.museum.prizes.includes(p.id)), from = left.length ? left : all, p = from[Math.floor(Math.random() * from.length)]; return [p.place, p.id]; });
/** A card's numbers with everything it was given in this draft, and what one more enhancement would make of them. */
function numbersOf(d: Draft, id: string, plus = ''): Numbers | undefined {
  const all = [...(d.boosts?.[id] ?? []), ...(plus ? [plus] : [])].filter((x) => ENHANCEMENTS[x]), c = CARDS[id], after = (n: number) => numbersIn({ [id]: all.slice(0, n) }, id), [cost, power] = after(all.length);
  return all.length ? { power, printed: c.power, cost, printedCost: c.cost,
    why: () => [[tr('Printed on the card'), c.power], ...all.map((x, i) => [ENHANCEMENTS[x].name, after(i + 1)[1] - after(i)[1]] as [string, number]).filter(([, n]) => n)] } : undefined;
}
const costNow = (d: Draft, id: string, plus = '') => numbersOf(d, id, plus)?.cost ?? CARDS[id].cost;
/** Where a prize goes the moment you win it. */
const placed = (p: Place) => (p === 'back' ? tr('It’s on the back of your cards now.') : p === 'pointer' ? tr('It’s your mouse pointer now.') : p === 'wall' ? tr('Your matches are played in front of it from the next one on.') : tr('It’s on your table from the next match on.'));
/** The house rule you're playing by, on its own small sign. */
const ruleSign = (d: Draft) => { const r = HOUSE[d.house ?? '']; return r ? h('div.house', null, h('img', { src: artUrl(r.art), alt: '' }), h('span', null, h('b', null, r.name), h('small', null, r.text))) : null; };

/** The draft is done. Its wins are paid, once, and it may have won a prize. */
export function closeDraft(d: Draft): void {
  if (d.over) return;
  store.record.florins += settleDraft(d, store.museum);
  store.bestDraft = Math.max(store.bestDraft, d.wins);
  save();
}

/** The way in: what a draft is, what it costs and what there is to win. */
function entrance(shelf: HTMLElement, then: () => void, again = false): HTMLElement[] {
  const short = DRAFT_FEE - store.record.florins;
  const enter = () => { if (store.record.florins < DRAFT_FEE) return; store.record.florins -= DRAFT_FEE; store.draft = newDraft(); save(); sound.stake(); then(); };
  return [
    h('div.draft-head', null, again ? null : h('h2', null, tr('Enter a draft')),
      h('p', null, tr('Build a deck one card at a time. Win {goal} matches before you lose {lives}, and one of the prizes is yours.', { goal: GOAL, lives: LIVES }))),
    h('div.row', null, h('button.primary.large.priced', { disabled: short > 0, onclick: enter }, tr('Enter'), icon('coin'), String(DRAFT_FEE)),
      short > 0 ? h('p.hint', null, trn(short, 'You need {n} more florin. Every Regular match you play to dawn fills your purse a little.', 'You need {n} more florins. Every Regular match you play to dawn fills your purse a little.')) : null),
    shelf,
  ];
}
/** How the last one went, and the way into another. */
function closed(d: Draft, shelf: HTMLElement, then: () => void): HTMLElement[] {
  const paid = d.wins * DRAFT_PAY, spare = d.wins >= GOAL && d.due === false && wonAll(store.museum);
  return [
    h('div.draft-head', null, h('div.standing', null, lives(d), h('div', null, h('h2', null, tr('Your last draft closed with {wins}', { wins: inWins(d.wins) })), wins(d),
      h('p', null, [d.wins ? tr('It paid {paid} florins.', { paid }) : tr('No wins, so no florins that time.'), spare && tr('You own every prize, so a draft you win pays {spare} more instead.', { spare: SPARE }), store.bestDraft && tr('Your best draft is {wins}.', { wins: inWins(store.bestDraft) })].filter(Boolean).join(' '))))),
    ...entrance(shelf, then, true),
  ];
}
/** One from before there were prizes may have won enough already. */
const settle = () => { if (store.draft && !store.draft.over && drafted(store.draft) && spent(store.draft)) closeDraft(store.draft); };

/** The draft as it opens in the gallery: the way in, or how the one you're in stands. Picking cards has a room of its own. */
export function draftPanel(): HTMLElement {
  settle();
  const d = store.draft, go = () => { location.hash = '#draft'; }, shelf = prizeShelf(tempting(), tr('See every prize'));
  const now = !d ? entrance(shelf, go) : d.over && !d.due ? closed(d, shelf, go) : [
    h('div.draft-head', null, h('div.standing', null, lives(d), h('div', null, h('h2', null, d.due ? tr('You won the draft') : drafted(d) ? tr('{wins} of {goal} wins', { wins: d.wins, goal: GOAL }) : tr('Your draft')), wins(d), h('p', null, draftNote(d))))),
    ruleSign(d), d.picks.length && !d.due ? tray(d.picks, undefined, (id) => numbersOf(d, id), (id) => inDraft(d.boosts, id)) : null,
    h('div.row', null, h('button.primary.large', { onclick: go }, d.due ? tr('Open your prize') : tr('Carry on'))), d.due ? shelf : null];
  return h('div.hold.drafts', null, h('div.your-purse', null, purse()), ...now);
}

const byCost = (ids: string[]) => ids.slice().sort((a, b) => CARDS[a].cost - CARDS[b].cost);

export function draftScreen(): HTMLElement {
  const root = h('main.setup.draft');
  settle();
  let busy = false;

  const prizes = tempting(), shelf = () => prizeShelf(prizes, tr('See every prize'));
  /** The twelve drawers of the draft: what you've picked, cheapest first, and then the empty ones. */
  const slots = (d: Draft): HTMLElement => h('ol.deck-cards', null, ...byCost(d.picks).map((id) => {
    const c = CARDS[id], b = h('div.strip', { 'aria-label': describe(c), tabindex: '0' }, h('i', null, String(c.cost)), h('span', null, c.name), h('b', null, c.sketch ? icon('sketch') : String(c.power)));
    b.style.backgroundImage = `linear-gradient(90deg, var(--ink) 34%, transparent), url("./art/${c.id}.webp")`;
    tipFor(b, () => ({ def: c }));
    return h('li', { 'data-id': id }, b);
  }), ...Array.from({ length: ROUNDS - d.picks.length }, (_, i) => h(`li.empty${i ? '' : '.now'}` as 'li', { 'aria-label': i ? tr('Still to pick') : tr('This pick') }, '\u00a0')));
  const strategies = (d: Draft) => {
    const top = leanings(d.picks).filter(([, n]) => n > 1).slice(0, 3);
    return h('p.leaning', null, top.length ? top.map(([t, n]) => `${tagName(t)} ${n}`).join(', ') : tr('No strategy yet.'));
  };

  async function pick(id: string, button: HTMLElement): Promise<void> {
    const d = store.draft!;
    if (busy || !choose(d, id)) return;
    busy = true; save();
    const cards = [...root.querySelectorAll<HTMLElement>('.offered')], mine = button.querySelector<HTMLElement>('.card')!, from = mine.getBoundingClientRect();
    // It goes in among the others by its Cost, and flies to where it's going to be.
    const slot = root.querySelector<HTMLElement>('.deck-cards')!.children[byCost(d.picks).indexOf(id)];
    sound.pick();
    for (const x of cards) if (x !== button) x.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(46px) rotate(2deg)', opacity: 0 }], { duration: 300, easing: 'ease-in', fill: 'forwards' });
    mine.style.visibility = 'hidden';
    button.querySelector('.placard')?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
    await stow(ghost(root, from, from.width, face(CARDS[id])), slot.getBoundingClientRect(), 620);
    sound.arrive();
    draw(true);
    if (scrollY > 60) scrollTo({ top: 0, behavior: 'smooth' });
    root.querySelector(`.deck-cards [data-id='${id}']`)?.classList.add('fresh');
    await sleep(420);
    busy = false;
  }

  async function rule(id: string, button: HTMLElement): Promise<void> {
    if (busy || !chooseRule(store.draft!, id)) return;
    busy = true; save(); sound.hang();
    for (const x of root.querySelectorAll('.offered')) if (x !== button) x.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(46px) rotate(2deg)', opacity: 0 }], { duration: 300, easing: 'ease-in', fill: 'forwards' });
    await sleep(640);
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
        h('span.placard', null, h('b', null, c.name), h('span.rules', null, textOf(c)), h('span.tags', null, labels(c))));
      infoFor(b, () => ({ def: c }));
      if (deal) queueMicrotask(() => turn(leaf, back(), 460, 60 + i * 120));
      return b;
    });
    if (deal) sound.reveal();
    return [
      h('div.draft-head', null, h('h2', null, tr('Pick {n} of {rounds}', { n: at + 1, rounds: ROUNDS })), h('p', null, tr('Take one. The other two go back into storage.'))),
      h('div.offer', null, ...cards),
    ];
  }

  function ready(d: Draft): (HTMLElement | null)[] {
    return [
      h('div.draft-head', null, h('div.standing', null, lives(d), h('div', null, h('h2', null, d.wins || d.losses ? tr('{wins} of {goal} wins', { wins: d.wins, goal: GOAL }) : tr('Your deck is ready')), wins(d),
        h('p', null, tr('Win {goal} matches to get a prize. Each loss puts out a candle. Each win pays {draftpay} florins at the end.', { goal: GOAL, draftpay: DRAFT_PAY }))))),
      ruleSign(d),
      tray(d.picks, undefined, (id) => numbersOf(d, id), (id) => inDraft(d.boosts, id)),
      h('div.draft-head.small', null, h('h2', null, tr('Your opponent')), h('p', null, tr('A painter who drafted their deck too.')), h('div.row', null, difficulty(() => draw()))),
      h('div.row', null, h('button.primary.large', { onclick: () => { location.hash = '#draft-match'; } }, d.wins + d.losses ? tr('Next match') : tr('Start match')),
        h('button.quiet', { onclick: () => stop(d) }, tr('Close the draft'))),
    ];
  }

  /** The enhancement in your hand, and the card you're holding it up to. */
  let gift = '', onto = '';
  /** Between two matches: one of three enhancements, or augments, for one of your cards. Nothing is done until you say so, so you can hold them up to every card first. */
  function gifts(d: Draft): HTMLElement[] {
    if (!d.gifts!.includes(gift)) gift = '';
    if (!gift || !onto || !takes(d.boosts, onto, gift)) onto = '';
    const deck = tray(d.picks, gift ? (id) => (onto ? id === onto : takes(d.boosts, id, gift)) : undefined, (id) => numbersOf(d, id, id === onto ? gift : ''),
      (id) => (id === onto && AUGMENTS[gift] ? augmented(CARDS[id], gift) : inDraft(d.boosts, id)));
    const inOrder = [...deck.children] as HTMLButtonElement[];
    d.picks.slice().sort((a, b) => costNow(d, a, a === onto ? gift : '') - costNow(d, b, b === onto ? gift : '')).forEach((id, i) => {
      const b = inOrder[i], look = b.onclick;
      if (gift && takes(d.boosts, id, gift)) { b.classList.add('fits'); b.classList.remove('faded'); }
      b.onclick = (e) => { if (!gift || !takes(d.boosts, id, gift)) { look?.call(b, e); return; } onto = onto === id ? '' : id; sound.pick(); draw(); };
    });
    const was = onto && numbersOf(d, onto), now = onto && numbersOf(d, onto, gift), c = CARDS[onto];
    const extra = augmenting(d);
    const sum = extra ? `${AUGMENTS[gift]?.name}.${c?.plain ? ` ${tr('It no longer counts as a card with no abilities.')}` : ''}` : !now ? '' : [[now.cost, was ? was.cost : c.cost, tr('Cost#noun')] as const, [now.power, was ? was.power : c.power, tr('Power')] as const].filter(([a, b]) => a !== b).map(([a, b, what]) => `${what} ${minus(b)} → ${minus(a)}`).join(', ');
    const done = () => { if (!enhance(d, gift, onto)) return; save(); sound.gild(); gift = onto = ''; draw(); };
    return [
      h('div.draft-head', null, h('h2', null, extra ? tr('Augment a card') : tr('Enhance a card')), h('p', null, extra ? tr('Choose an augment, then the card that gets it. It’s an extra ability until this draft closes.') : tr('Choose an enhancement, then the card that gets it. It lasts until this draft closes.'))),
      h('div.gifts', null, ...d.gifts!.map((id) => { const e = ENHANCEMENTS[id] ?? AUGMENTS[id]; return h('button.gift', { 'aria-pressed': String(id === gift), onclick: () => { gift = gift === id ? '' : id; sound.pick(); draw(); } }, h('img', { src: artUrl(e.art), alt: '' }), h('span', null, h('b', null, e.name), h('small', null, rules(e.text)))); })),
      deck,
      h('div.row', null, h('button.primary.large', { disabled: !onto, onclick: done }, extra ? tr('Augment') : tr('Enhance')), h('p.hint', null, onto ? `${c.name}: ${sum}` : gift ? tr('Now choose one of the cards that are lit up.') : extra ? tr('A card can only have one augment.') : tr('A card can be enhanced twice in a draft.'))),
    ];
  }

  /** Won: a prize to open. It stays here until it's opened, however often you leave. */
  function winner(d: Draft): HTMLElement[] {
    const open = () => {
      const p = d.due && award(store.museum);
      if (!p) return;
      d.due = false; save(); applyTable(); draw(); sound.paid();
      const ask = modal(h('div.placard.ask.won-it', null, h('h2', null, tr(p.name)), thing(p.place, p.id), h('p', null, [`${tr(p.made)}.`, p.rare && tr('A rare prize!'), placed(p.place), p.does && tr(p.does)].filter(Boolean).join(' ')), h('p.hint', null, tr('You can change what’s in use in your museum.')),
        h('div.row', null, h('button.primary', { onclick: () => ask.close() }, tr('Continue')))));
    };
    return [
      h('div.draft-head', null, h('div.standing', null, lives(d), h('div', null, h('h2', null, tr('You won the draft')), wins(d),
        h('p', null, tr('Your wins paid {n} florins, and there’s a prize to open.', { n: d.wins * DRAFT_PAY }))))),
      h('div.row', null, h('button.primary.large.priced', { onclick: open }, tr('Open your prize'))),
      shelf(),
    ];
  }
  function stop(d: Draft): void {
    const ask = modal(h('div.placard.ask', null, h('h2', null, tr('Close this draft?')),
      h('p', null, d.wins ? tr('You’ll be paid {paid} florins for {wins}, and can start a new one.', { paid: d.wins * DRAFT_PAY, wins: inWins(d.wins) }) : tr('You haven’t won a match with it yet, so it pays nothing.')),
      h('div.row', null, h('button.primary', { onclick: () => { ask.close(); closeDraft(d); sound.paid(); draw(); } }, tr('Close the draft')), h('button.quiet', { onclick: () => ask.close() }, tr('Keep playing')))));
  }

  function draw(deal = false): void {
    const d = store.draft, picking = !!d && !d.over && !ruling(d) && !drafted(d);
    const now = !d ? entrance(shelf(), () => draw(true)) : d.due ? winner(d) : d.over ? closed(d, shelf(), () => draw(true)) : ruling(d) ? rulings(d) : picking ? choosing(d, deal) : enhancing(d) ? gifts(d) : ready(d);
    const body = h('div.draft-body', null, h('section', null, ...now.filter((x) => x !== null)), picking ? h('aside.deck-panel', null, ruleSign(d), h('h2', null, tr('Your deck')), strategies(d), slots(d)) : null);
    if (!picking) body.classList.add('done');
    if (!d || d.over) body.classList.add('way-in');
    root.replaceChildren(signs(tr('Draft'), '#drafts', purse()), body);
  }
  draw(true);
  return root;
}
