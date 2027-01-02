import { tr } from '../lang';
import { DECK_SIZE } from '../engine/types';
import { h } from './dom';
import { FAMOUS, KNOCK, callRate, lasting, pass, WAITING } from './idle';
import { icon } from './icons';
import { facing, guestBook, rivalFrom } from './guests';
import { tray } from './menu';
import { goal, progress } from './onboard';
import { choice, levels } from './options';
import { meeting } from './online';
import { leadOf } from './path';
import { rivalOf } from './rivals';
import { bookInHand, editDeck, plates } from './shelves';
import { STARTER_DECKS } from '../engine/decks';
import { sound } from './sound';
import { canPlay, findDeck, RANDOM, save, store } from './store';
import { tagNames } from './tags';

// The ways to play, as they open beside the painting in the main menu. The draft has its own in draft.ts.

/** The deck you play with, or null if that's up to chance. A new player may still have one that isn't open. */
const inHand = () => {
  if (store.deck === RANDOM) return null;
  if (!canPlay(findDeck(store.deck))) { store.deck = leadOf(store.onboarding!).id; save(); }
  return findDeck(store.deck);
};
const toShelves = () => { location.hash = '#decks'; };
/** Your deck in a line, for the ways to play that are about somebody else. */
const withDeck = () => { const d = inHand(); return h('div.with', null, h('span', null, tr('You play with')), bookInHand(toShelves), h('b', null, d ? d.name : tr('Random deck')), h('button.quiet', { onclick: toShelves }, tr('Change deck'))); };

/** A match against one of the painters: your deck, all of it, and how hard they play. */
export function regularPanel(): HTMLElement {
  const path = store.onboarding, d = inHand(), who = d && rivalOf(d), left = d ? DECK_SIZE - d.cards.length : 0;
  return h('div.hold.regular', null,
    path ? h('div.road', null, h('p', null, goal()), h('p.hint', null, progress())) : null,
    h('div.laid-out', null, bookInHand(toShelves), h('div', null, h('h2', null, d ? d.name : tr('Random deck')), d?.tags.length ? plates(d.tags) : null, who ? h('p.played-by', null, tr('{painter} plays this deck.', { painter: who.name })) : null,
      h('p.about', null, !d ? tr('Take a book with your eyes shut. A different deck each match.') : left ? tr('{cards} of {decksize} cards. It needs {left} more before you can play it.', { cards: d.cards.length, decksize: DECK_SIZE, left }) : tr(d.note)))),
    h('div.as-fits', null, tray(d && d.cards)),
    h('div.row', null, left ? h('button.primary.large', { onclick: () => editDeck(d!.id) }, tr('Finish this deck')) : h('button.primary.large', { onclick: () => { location.hash = '#match'; } }, tr('Start match')),
      h('button.quiet', { onclick: toShelves }, tr('Change deck')),
      h('div.against', null, h('span', null, tr('Your opponent')), choice(tr('Bot difficulty'), levels(), store.level, (l) => { store.level = l; save(); }))));
}

/** A match against a friend. */
export function onlinePanel(tell: () => void): HTMLElement {
  const root = h('div.hold.online');
  const lay = () => root.replaceChildren(h('h2', null, tr('Play a friend')), withDeck(), meeting(inHand(), root, draw)), draw = () => { lay(); tell(); };
  lay();
  return root;
}

/** Whoever the paintings on your wall have brought to your door. */
export function doorPanel(tell: () => void): HTMLElement {
  const m = store.museum, root = h('div.hold.at-door');
  let waiting = '';
  function draw(): void {
    waiting = m.door.join();
    const rate = callRate(m);
    root.replaceChildren(h('h2', null, tr('Rivals at the door')), h('p.lead', null, tr('They came for the paintings on your wall. Beat somebody for the first time and your whole wall draws {n}% more for good.', { n: FAMOUS })),
      m.door.length ? withDeck() : '',
      h('div.guests', null, ...m.door.map((id) => {
        const r = rivalFrom(id)!, known = m.beaten.includes(id);
        return h('div.guest', null, h('img', { src: `./ui/covers/${r.face}.webp`, alt: '' }), h('span', null, h('b', null, r.name), h('small', null, tr('Plays {deck}: {kinds}.', { deck: r.deck.name, kinds: tagNames(r.deck.tags) }))),
          known ? h('span.known', { title: tr('You’ve beaten them before. You can still win florins and see their paintings at the auction.') }, icon('check')) : null,
          h('button.quiet', { title: tr('Somebody else can come in their place'), onclick: () => { m.door = m.door.filter((x) => x !== id); save(); draw(); tell(); } }, tr('Send them away')),
          h('button.primary', { onclick: () => { facing.rival = id; facing.back = '#door'; location.hash = '#rival-match'; } }, tr('Play')));
      })),
      h('div.row', null, h('button.quiet', { onclick: guestBook }, tr('Guest book'), ' ', h('b', null, tr('{n} of {all}', { n: m.beaten.length, all: STARTER_DECKS.length }))),
        h('p.hint', null, m.door.length >= WAITING ? tr('Nobody else can wait until one of these has gone.') : rate ? tr('What hangs on your wall decides who comes. The next one is here in about {time}.', { time: lasting(((KNOCK - m.knock) / rate) * 3_600_000) }) : tr('Hang a painting and rivals come to see it.'))));
  }
  draw();
  whileOpen(root, () => { pass(m); if (m.door.join() !== waiting) { save(); sound.knock(); draw(); tell(); } });
  return root;
}

/** Runs every second for as long as something is on the screen. */
export function whileOpen(el: HTMLElement, then: () => void): void {
  let seen = false;
  const clock = setInterval(() => {
    if (el.isConnected) { seen = true; then(); } else if (seen) clearInterval(clock);
  }, 1000);
}
