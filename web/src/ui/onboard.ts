import { tr, trn } from '../lang';
import type { DeckList } from '../engine/decks';
import { h, joined, modal } from './dom';
import { tray } from './menu';
import { rules } from './keywords';
import { type Opened, LESSONS, leadOf, meet, PATH, SHOWN, winWith } from './path';
import { sound } from './sound';
import { save, store } from './store';
import { tagName } from './tags';

// What a new player sees of the path in path.ts.

/** Before the first match with an archetype: how it works. Done once you've closed it, or at once if there's nothing new about this deck. */
export function introduce(d: DeckList): Promise<void> {
  const fresh = store.onboarding ? meet(store.onboarding, d) : [];
  if (!fresh.length) return Promise.resolve();
  save();
  return new Promise((done) => {
    const w = modal(h('div.placard.ask.lesson', null, ...fresh.flatMap((t) => [h('h2', null, tagName(t)), h('p.rules', null, rules(LESSONS()[t])), tray(SHOWN[t])]),
      h('div.row', null, h('button.primary', { onclick: () => w.close() }, tr('Start the match')))), done);
  });
}

/** What a win with the deck you have to win with would open. */
export function ahead(): Opened { const o = store.onboarding!; return winWith({ ...o, met: [] }, leadOf(o).id)!; }
/** The same in a sentence. */
export function goal(): string {
  const lead = leadOf(store.onboarding!).name, { tag, decks, next } = ahead(), kind = tagName(tag);
  if (!next) return tr('Win a match with {deck} to open every deck that’s left, and to build your own.', { deck: lead });
  return decks.length ? tr('Win a match with {deck} to open the other {kind} decks and the first {next} deck.', { deck: lead, kind, next: tagName(next.tag) }) : tr('Win a match with {deck} to open the first {next} deck.', { deck: lead, next: tagName(next.tag) });
}
export const progress = (): string => { const n = store.onboarding!.step, all = PATH.length; return n ? tr('You’ve won with {n} of the {all} archetypes. After the last one you can build decks of your own.', { n, all }) : tr('There are {all} archetypes. Once you’ve won with every one of them, you can build decks of your own.', { all }); };

/** After a match: what this win has opened, or what still has to be won. */
export function pathAfter(d: DeckList, won: boolean): { news: HTMLElement; next: string; last: boolean } | undefined {
  const o = store.onboarding, got = o && won ? winWith(o, d.id) : null;
  if (!o) return undefined;
  if (!got) return { news: h('p.opened', null, goal()), next: tr('Play again'), last: false };
  if (!got.next) {
    store.onboarding = null;
    return { news: h('p.opened', null, h('b', null, tr('Every deck is open now.')), ' ', tr('You can also build your own now, under Decks.')), next: tr('Play again'), last: false };
  }
  store.deck = got.next.deck.id;
  const names = joined([...got.decks, got.next.deck].map((x) => x.name));
  return { news: h('p.opened', null, h('b', null, trn(got.decks.length + 1, '{n} deck has opened:', '{n} decks have opened:')), ` ${names}. `, tr('The next one to win with is {deck}.', { deck: got.next.deck.name })), next: tr('Play {deck}', { deck: got.next.deck.name }), last: false };
}

/** The way out of all this, for somebody who knows the game. */
export function askSkip(then: () => void): void {
  const ask = modal(h('div.placard.ask', null, h('h2', null, tr('Skip onboarding?')), h('p', null, tr('Every deck opens at once and you can build your own, but nobody will explain the archetypes to you. This can’t be undone.')), h('div.row', null,
    h('button.primary', { onclick: () => { store.onboarding = null; save(); ask.close(); sound.room(); then(); } }, tr('Skip onboarding')),
    h('button.quiet', { onclick: () => ask.close() }, tr('Keep going')))));
}
/** Straight to the menu. What comes after the tutorial stays as it is. */
export function skipTutorial(): void {
  if (store.onboarding) store.onboarding.tutorial = false;
  save(); location.hash = '#menu';
}
