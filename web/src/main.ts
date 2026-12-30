import '@fontsource/federo/latin-400.css';
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-800.css';
import './style.css';
import { tr, trn } from './lang';
import { augmenting, boostsOf, botDraft, botGifts, drafted, enhanced, enhancing, LIVES, record } from './engine/draft';
import { log } from './net/backend';
import { Bench } from './net/bench';
import { LocalTable, type Table } from './net/table';
import { stepBack } from './ui/back';
import { hideTip, watchRightClicks } from './ui/card';
import { watchKeywords } from './ui/keywords';
import { compendiumScreen } from './ui/compendium';
import { editScreen } from './ui/decks';
import { applyCalm, h, toast } from './ui/dom';
import { fontReady } from './ui/fit';
import { GOAL } from './engine/draft';
import { closeDraft, draftScreen, lives, wins } from './ui/draft';
import { matchScreen } from './ui/match';
import { offerReturn, onMeeting, toLobby, wander } from './ui/online';
import { takeUpBrush } from './ui/brush';
import { menuScreen, playScreen } from './ui/menu';
import { facing, rivalFrom } from './ui/guests';
import { pass } from './ui/idle';
import { applyTable, cameWhileAway, museumScreen } from './ui/museum';
import { setLanguage } from './ui/language';
import { onNewTexts } from './ui/options';
import { hallOf, wallOf } from './ui/prizes';
import { introduce, pathAfter } from './ui/onboard';
import { meetDrafter, meetRival } from './ui/rivals';
import { leaveShelf, shelvesScreen } from './ui/shelves';
import { studioScreen } from './ui/studio';
import { listenToControls } from './ui/noises';
import { music, sound } from './ui/sound';
import { dealDeck, RANDOM, save, store } from './ui/store';
import { fetchDeep } from './ui/deep';
import { warm } from './ui/live';
import { tutor, tutorialDeck, tutorialTable } from './ui/tutorial';
import { readyDrapes } from './ui/drape';
import { curtainTo, walkTo, watchSteps } from './ui/walk';
import { startWindow } from './ui/window';

const app = document.getElementById('app')!;
let table: Table | null = null;

function tidyUp(): void {
  hideTip();
  document.querySelectorAll('dialog').forEach((d) => d.remove());
}
/** Drawing the same screen once more, behind the options, instead of going to another one. */
let redrawing = false;
function show(build: () => HTMLElement): void {
  if (redrawing) { app.replaceChildren(build()); return; }
  tidyUp(); walkTo(app, build);
}

function startMatch(): void {
  table?.close();
  const mine = dealDeck(), foe = meetRival(mine.id);
  tidyUp();
  void curtainTo(app, (ready) => {
    const t = table = new LocalTable(mine.cards, foe.deck.cards, store.level, (Math.random() * 2 ** 32) >>> 0, '', foe.short);
    log(`p0 plays "${mine.name}" against "${foe.deck.name}"`);
    if (store.deck === RANDOM) toast(tr('Your deck tonight: {mine}', { mine: mine.name }));
    return matchScreen(t, mine.cards, { deckName: mine.name, face: foe.face, fullName: foe.name, home: tr('Main menu'), ready: ready.then(() => introduce(mine)), leave: () => { location.hash = '#menu'; }, again: startMatch, finished: (won) => pathAfter(mine, !!won) });
  });
}

/** A match against somebody who came to your museum. Whoever isn't beaten stays at the door for another try. */
function startRivalMatch(): void {
  const foe = store.museum.door.includes(facing.rival) ? rivalFrom(facing.rival) : null, home = () => { location.hash = '#museum'; };
  if (!foe) { location.replace('#museum'); return; }
  table?.close();
  const mine = dealDeck();
  tidyUp();
  void curtainTo(app, (ready) => {
    const t = table = new LocalTable(mine.cards, foe.deck.cards, store.level, (Math.random() * 2 ** 32) >>> 0, '', foe.short);
    log(`p0 plays "${mine.name}" against "${foe.deck.name}", who came to the museum`);
    if (store.deck === RANDOM) toast(tr('Your deck tonight: {mine}', { mine: mine.name }));
    let beaten = false;
    return matchScreen(t, mine.cards, { deckName: mine.name, face: foe.face, fullName: foe.name, rival: foe.deck.id, home: tr('Back to your museum'), ready: ready.then(() => introduce(mine)), leave: home, again: () => (beaten ? home() : startRivalMatch()),
      finished: (won) => { beaten = !!won; const path = pathAfter(mine, beaten); return { ...path, last: true, next: beaten ? tr('Visit the auction') : path?.next ?? tr('Play again') }; } });
  });
}

/** The testing room: both sides are yours, every card is there, and nothing counts. */
function startTesting(): void {
  table?.close();
  tidyUp();
  const back = () => { location.hash = '#decks'; };
  void curtainTo(app, (ready) => matchScreen(table = new Bench(), [], { deckName: tr('Testing room'), home: tr('Back to your decks'), ready, leave: back, again: back }));
}

/** The first match of a new player. It leads to the menu, and never comes back. */
function startTutorial(): void {
  if (!store.onboarding?.tutorial) { location.replace('#menu'); return; }
  table?.close();
  tidyUp();
  void curtainTo(app, (ready) => matchScreen(table = tutorialTable(), tutorialDeck, { deckName: tr('The tutorial deck'), face: 'reverend-on-ice', fullName: 'Henry Raeburn', home: tr('Main menu'), ready, leave: () => { location.hash = '#menu'; }, again: startTutorial, coach: tutor() }));
}

/** The next match of a draft, against a bot that drafted its own deck. */
function startDraftMatch(): void {
  const d = store.draft;
  if (!d || !drafted(d) || d.over || enhancing(d)) { location.replace('#draft'); return; }
  table?.close();
  tidyUp();
  const home = () => { location.hash = '#draft'; }, theirs = botDraft(), foe = meetDrafter(theirs), gifts = enhanced(d.boosts);
  void curtainTo(app, (ready) => matchScreen(table = new LocalTable(d.picks, theirs, store.level, (Math.random() * 2 ** 32) >>> 0, d.house, foe.short, gifts.some((n) => n) ? [boostsOf(d.boosts), boostsOf(botGifts(theirs, gifts))] : undefined), d.picks, {
    deckName: tr('Your draft'), face: foe.face, fullName: foe.name, home: tr('Back to the draft'), ready, leave: home, again: () => (d.over || enhancing(d) ? home() : startDraftMatch()),
    finished: (won) => {
      if (record(d, won)) closeDraft(d);
      save();
      log(`the draft stands at ${d.wins} won and ${d.losses} lost`);
      const left = LIVES - d.losses;
      return {
        note: h('div.standing', null, lives(d), h('div', null, wins(d), h('p', null, d.wins >= GOAL ? tr('You won the draft!') : d.over ? tr('The last candle is out, so the draft closes.') : trn(left, '{more} more to win the draft, with {n} candle left.', '{more} more to win the draft, with {n} candles left.', { more: GOAL - d.wins })))),
        next: d.due ? tr('Open your prize') : d.over ? tr('See the draft') : augmenting(d) ? tr('Augment a card') : enhancing(d) ? tr('Enhance a card') : tr('Next match'), last: d.over,
      };
    },
  }));
}

/** Portraits for people we don't know. The same friend always gets the same one. */
const STRANGERS = ['merchant', 'velata', 'unknown-woman', 'collector', 'the-librarian', 'masked-lady'];
/** A friend has come. This can happen in any menu. */
onMeeting((t, mine) => {
  table?.close();
  tidyUp();
  sound.visitor();
  // The way here isn't one you can walk back to.
  history.replaceState(null, '', '#online-match');
  void curtainTo(app, (ready) => {
    table = t;
    if (store.deck === RANDOM) toast(tr('Your deck tonight: {mine}', { mine: mine.name }));
    const face = STRANGERS[[...t.opponent].reduce((n, c) => n + c.charCodeAt(0), 0) % STRANGERS.length];
    // The other player isn't kept waiting for the introduction: the match goes on behind it as soon as it's closed.
    void ready.then(() => introduce(mine));
    return matchScreen(t, mine.cards, { deckName: mine.name, face, home: tr('Back to the lobby'), ready, leave: toLobby, again: toLobby,
      finished: (won) => ({ ...pathAfter(mine, !!won), next: tr('Back to the lobby'), last: true }) });
  });
});

const routes: Record<string, () => void> = {
  '#menu': () => show(() => menuScreen()),
  '#play': () => show(() => playScreen()),
  '#regular': () => show(() => shelvesScreen('regular')),
  '#online': () => show(() => shelvesScreen('online')),
  // A match can't be opened by its address. If you closed the game during one, the menu offers to go back to it.
  '#online-match': () => { history.replaceState(null, '', at = '#menu'); routes['#menu'](); },
  '#draft': () => show(() => draftScreen()),
  '#match': startMatch,
  '#draft-match': startDraftMatch,
  '#rival-match': startRivalMatch,
  '#test-match': () => (store.onboarding ? location.replace('#menu') : startTesting()),
  '#tutorial-match': startTutorial,
  '#decks': () => (store.onboarding ? location.replace('#menu') : show(() => shelvesScreen('decks'))),
  '#edit': () => (store.onboarding ? location.replace('#menu') : show(() => editScreen(location.hash.split('=')[1] ?? 'new'))),
  '#museum': () => show(() => museumScreen()),
  '#studio': () => show(() => studioScreen()),
  '#compendium': () => show(() => compendiumScreen()),
};

let at = '';
function route(): void {
  wander(location.hash, at);
  if (!/^#(decks|edit|regular|online|test-match)\b(?!-)/.test(location.hash)) leaveShelf();
  at = location.hash;
  if (!location.hash.endsWith('match')) { table?.close(); table = null; music.scene('menu'); }
  (routes[location.hash.split('=')[0]] ?? routes['#menu'])();
}
log(`Midnight Salon started. ${navigator.userAgent}, window ${innerWidth}x${innerHeight}`);
setLanguage(store.lang);
applyCalm();
onNewTexts(() => {
  if (location.hash.endsWith('match')) return;
  const y = scrollY, top = app.querySelector('.shelves')?.scrollTop ?? 0;
  redrawing = true;
  try { (routes[location.hash.split('=')[0]] ?? routes['#menu'])(); } finally { redrawing = false; }
  scrollTo(0, y); app.querySelector('.shelves')?.scrollTo(0, top);
});
applyTable();
// The museum went on while the game was closed, and it goes on now, whatever screen you're on.
cameWhileAway(pass(store.museum, Date.now(), true));
save();
const goOn = () => { pass(store.museum); save(); };
setInterval(goOn, 60_000);
addEventListener('pagehide', goOn);
takeUpBrush();
fetchDeep(Object.values(store.looks).map((l) => l.border));
warm([...Object.values(store.looks).map((l) => l.border), Object.values(store.looks).some((l) => l.plate) || store.museum.lots.some((x) => x.unique) ? 'plate' : undefined]);
startWindow();
watchSteps();
// Only cards are carried, and they have a way of their own. The browser would drag links and pictures about.
document.addEventListener('dragstart', (e) => e.preventDefault());
// The rooms behind the menus and the wall of your matches are fetched while you look at the first one, so the next is there when you walk in.
const rooms: HTMLImageElement[] = [];
setTimeout(() => { void readyDrapes(); for (const n of ['play', 'library', 'draft', 'studio', 'compendium'].map((n) => `/ui/rooms/${n}.webp`).concat(hallOf(store.museum), wallOf(store.museum))) { const i = new Image(); i.src = n; i.decode().catch(() => {}); rooms.push(i); } }, 500);
watchRightClicks(stepBack);
watchKeywords();
listenToControls();
addEventListener('keydown', (e) => {
  // An open window closes by itself.
  if (e.key !== 'Escape' || e.defaultPrevented || e.repeat || document.querySelector('dialog[open]')) return;
  const at = document.activeElement;
  if (at instanceof HTMLElement && at.matches('input:not([type=checkbox], [type=range]), textarea')) { at.blur(); return; }
  // Without this, the same key press would close the options again.
  if (stepBack()) e.preventDefault();
});
addEventListener('hashchange', route);
await fontReady();
// The very first time, the game begins with a match in which everything is explained.
if (store.onboarding?.tutorial) history.replaceState(null, '', '#tutorial-match');
route();
offerReturn();
