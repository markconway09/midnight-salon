import '@fontsource/federo/latin-400.css';
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-800.css';
import './style.css';
import { STARTER_DECKS } from './engine/decks';
import { botDraft, drafted, LIVES, record } from './engine/draft';
import { log } from './net/backend';
import { LocalTable, type Table } from './net/table';
import { hideTip, watchRightClicks } from './ui/card';
import { compendiumScreen } from './ui/compendium';
import { editScreen } from './ui/decks';
import { h, toast } from './ui/dom';
import { closeDraft, draftScreen, lives } from './ui/draft';
import { matchScreen } from './ui/match';
import { menuScreen, playScreen } from './ui/menu';
import { applyWall, museumScreen } from './ui/museum';
import { shelvesScreen } from './ui/shelves';
import { listenToControls } from './ui/noises';
import { music } from './ui/sound';
import { dealDeck, RANDOM, save, store } from './ui/store';

const app = document.getElementById('app')!;
let table: Table | null = null;

function show(screen: HTMLElement): void {
  hideTip();
  document.querySelectorAll('dialog').forEach((d) => d.remove());
  app.replaceChildren(screen);
  scrollTo(0, 0);
}

function startMatch(): void {
  table?.close();
  const mine = dealDeck();
  const rivals = STARTER_DECKS.filter((d) => d.id !== mine.id);
  const theirs = rivals[Math.floor(Math.random() * rivals.length)];
  table = new LocalTable(mine.cards, theirs.cards, store.level, (Math.random() * 2 ** 32) >>> 0);
  log(`p0 plays "${mine.name}" against "${theirs.name}"`);
  show(matchScreen(table, mine.cards, { deckName: mine.name, home: 'Main menu', leave: () => { location.hash = '#menu'; }, again: startMatch }));
  if (store.deck === RANDOM) toast(`Your deck tonight: ${mine.name}`);
}

/** The next match of a draft, against a bot that drafted its own deck. */
function startDraftMatch(): void {
  const d = store.draft;
  if (!d || !drafted(d) || d.over) { location.replace('#draft'); return; }
  table?.close();
  table = new LocalTable(d.picks, botDraft(), store.level, (Math.random() * 2 ** 32) >>> 0);
  log(`p0 plays a draft, ${d.wins} won and ${d.losses} lost so far`);
  const home = () => { location.hash = '#draft'; };
  show(matchScreen(table, d.picks, {
    deckName: 'Your draft', home: 'Back to the draft', leave: home, again: () => (d.over ? home() : startDraftMatch()),
    finished: (won) => {
      if (record(d, won)) closeDraft(d);
      save();
      const left = LIVES - d.losses, wins = `${d.wins} ${d.wins === 1 ? 'win' : 'wins'}`;
      return {
        note: h('div.standing', null, lives(d), h('p', null, d.over ? `The last candle is out. Your draft closes with ${wins}.` : `Your draft: ${wins}, ${left} ${left === 1 ? 'candle' : 'candles'} left.`)),
        next: d.over ? 'See the draft' : 'Next match', last: d.over,
      };
    },
  }));
}

const routes: Record<string, () => void> = {
  '#menu': () => show(menuScreen()),
  '#play': () => show(playScreen()),
  '#regular': () => show(shelvesScreen(false)),
  '#draft': () => show(draftScreen()),
  '#match': startMatch,
  '#draft-match': startDraftMatch,
  '#decks': () => show(shelvesScreen(true)),
  '#edit': () => show(editScreen(location.hash.split('=')[1] ?? 'new')),
  '#museum': () => show(museumScreen()),
  '#compendium': () => show(compendiumScreen()),
};

function route(): void {
  if (!location.hash.endsWith('match')) { table?.close(); table = null; music.scene('menu'); }
  (routes[location.hash.split('=')[0]] ?? routes['#menu'])();
}
log(`Midnight Salon started. ${navigator.userAgent}, window ${innerWidth}x${innerHeight}`);
applyWall();
watchRightClicks();
listenToControls();
addEventListener('hashchange', route);
route();
