import { tr } from '../lang';
import type { DeckList } from '../engine/decks';
import { log } from '../net/backend';
import { type Heard, Link, newKey } from '../net/link';
import { readCode, type Refusal } from '../net/protocol';
import { RemoteTable } from '../net/remote';
import { h, modal, toast } from './dom';
import { newMuseum } from './meta';
import { sound } from './sound';
import { dealDeck, isReady, save, store } from './store';

// Meeting a friend: one of you gets a code, the other types it in, and the match begins.

/** Where the match server is (see server/). VITE_SERVER points a build at another one. */
const ADDRESS = 'wss://midnight-salon.conway09.workers.dev';
const SERVER: string = import.meta.env.VITE_SERVER ?? (import.meta.env.DEV ? 'ws://127.0.0.1:8787' : ADDRESS);

const WHY = (): Record<Refusal | 'offline', string> => ({
  unknown: tr('Nobody is waiting with that code.'),
  full: tr('Two people are already playing with that code.'),
  version: tr('Your game and the match server aren’t the same version. You both need the newest one.'),
  deck: tr('That deck can’t be played online.'),
  idle: tr('Nobody came, so the code has run out. You can get a new one.'),
  offline: tr('The match server can’t be reached. Check your internet connection.'),
});
const HERE = /^#online/;

let link: Link | null = null;
let table: RemoteTable | null = null;
/** The deck you're waiting or playing with. */
let mine: DeckList | null = null;
/** You've said you're ready, and the server has your deck. */
let ready = false;
let trouble = '';
/** You're on your way back to a match you left. */
let returning = false;
let pulse: Worker | null = null;
let begin: (t: RemoteTable, deck: DeckList) => void = () => {};
let lobby: { el: HTMLElement; draw: () => void } | null = null;

/** Say what to do when a match begins. It can happen in any menu, for as long as your code is out there. */
export function onMeeting(then: typeof begin): void { begin = then; }
const draw = () => { if (lobby?.el.isConnected) lobby.draw(); };

function call(deck: DeckList, code = '', key = newKey(), have = 0): void {
  hangUp();
  // The clock and the connection run on their own time, which goes on while the window is hidden.
  if (!pulse) { pulse = new Worker(new URL('../net/pulse.worker.ts', import.meta.url), { type: 'module' }); pulse.onmessage = () => { link?.beat(); table?.beat(); }; }
  const { name } = store.museum, l = link = new Link(SERVER, { key, name: name === newMuseum().name ? '' : name, deck: deck.cards }, code, have);
  mine = deck; ready = true;
  l.hear = (m) => { if (l === link) hear(l, m); };
  draw();
}

function hear(l: Link, m: Heard): void {
  if ((m.t === 'turn' && m.opening) || (m.t === 'sync' && !table)) {
    const t = table = new RemoteTable(l, l.foe?.name || tr('Your friend'), l.me.deck);
    t.done = () => { ready = false; store.online = null; save(); };
    store.online = { code: l.code, key: l.me.key, name: mine!.name, cards: l.me.deck }; save();
    t.hear(m);
    begin(t, mine!);
    return;
  }
  if (m.t === 'no') {
    log(`online: ${m.why}`);
    link = null; ready = false; trouble = returning && m.why === 'unknown' ? tr('That match is over.') : WHY()[m.why];
    if (!table || table.over) { if (m.why !== 'offline') { store.online = null; save(); } if (!lobby?.el.isConnected) toast(trouble); }
  }
  table?.hear(m);
  // Once they've left after a match there's nobody to play again, and the code is no use to anyone.
  if (m.t === 'room' && !m.foe && table?.over) { const who = table.opponent; hangUp(); trouble = tr('{who} has left.', { who }); }
  draw();
}

/** Give up your seat, or the code nobody has used yet. */
export function hangUp(): void {
  link?.leave();
  link = null; table = null; ready = returning = false; trouble = '';
}
/** Going to another screen. A code goes on working in the other menus, but not during another match, and a friend you've just played isn't kept waiting. */
export function wander(to: string, from: string): void {
  if (HERE.test(to) || !link) return;
  if (table || to.endsWith('match')) hangUp();
  else if (HERE.test(from) && link.code) toast(tr('Your code {code} still works. The match starts when your friend types it in.', { code: link.code }));
}
/** Somebody took another book off the shelf while waiting. */
export function bring(): void {
  if (!link || !ready || (table && !table.over)) return;
  const deck = dealDeck();
  if (isReady(deck)) { mine = deck; link.ready(deck.cards); }
}
/** Another match against the same person. */
export function again(): void {
  const deck = dealDeck();
  if (link?.dead) hangUp();
  if (!link || !isReady(deck)) { location.hash = '#online'; return; }
  const waited = link.foe?.ready;
  mine = deck; ready = true;
  link.ready(mine.cards);
  // If they've already asked for another one, it's about to begin.
  if (!waited || !HERE.test(location.hash)) location.hash = '#online';
  draw();
}

/** If the game was closed in the middle of a match, there may still be time to go back to it. */
export function offerReturn(): void {
  const was = store.online;
  if (!was) return;
  const back = { id: '', name: was.name, note: '', cards: was.cards, tags: [] };
  const d = modal(h('div.placard.ask', null, h('h2', null, tr('Your match isn’t over')),
    h('p', null, tr('You left in the middle of an online match. After a minute away it counts as a forfeit.')),
    h('div.row', null,
      h('button.primary', { onclick: () => { d.close(); call(back, was.code, was.key, -1); returning = true; } }, tr('Go back to it')),
      h('button.quiet', { onclick: () => { d.close(); store.online = null; save(); } }, tr('Give it up')))));
}

/** Five letters, each on its own brass plate. */
const plates = (code: string) => Array.from({ length: 5 }, (_, i) => h('i', { class: code[i] ? 'letter set' : 'letter' }, code[i] ?? ''));

function codeBox(able: boolean): HTMLElement {
  const box = h('span.letters', { 'aria-hidden': 'true' }, ...plates(''));
  let was = '';
  const input = h('input', {
    type: 'text', 'aria-label': tr('Your friend’s code'), autocomplete: 'off', spellcheck: 'false', maxlength: '12', disabled: !able,
    oninput: () => {
      const code = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
      input.value = code;
      [...box.children].forEach((p, i) => { p.textContent = code[i] ?? ''; p.classList.toggle('set', !!code[i]); });
      if (code.length > was.length) sound.plaque(); else sound.back();
      was = code;
      if (code.length < 5) return;
      input.blur();
      if (readCode(code)) { call(dealDeck(), code); return; }
      trouble = WHY().unknown; draw();
    },
  });
  return h('label.letterbox', null, box, input);
}

/** Your friend's place on the desk, where a bot's portrait would hang in a regular match. */
export function meeting(deck: DeckList | null, el: HTMLElement, redraw: () => void): HTMLElement {
  lobby = { el, draw: redraw };
  if (link?.dead) { const why = trouble; hangUp(); trouble = why; }
  const able = !deck || isReady(deck), foe = link?.foe, name = foe?.name || tr('Your friend');
  const wrong = trouble ? h('p.trouble', { role: 'alert' }, trouble) : null;
  trouble = '';
  if (!link) return h('div.against.meeting', null, h('h2', null, tr('Your friend')), h('div.two-ways', null,
    h('div', null, h('p', null, tr('Invite a friend')), h('button.primary.large', { disabled: !able, onclick: () => call(dealDeck()) }, tr('Get a code'))),
    h('div', null, h('p', null, tr('Or type in their code')), codeBox(able))), wrong);

  const code = link.code, copy = h('button.quiet', { onclick: () => { sound.copy(); navigator.clipboard.writeText(code).then(() => toast(tr('Code copied.')), () => toast(code)); } }, tr('Copy'));
  const what = !link.online ? tr('Knocking at the door…')
    : !foe ? tr('Give this code to your friend. The match starts as soon as they type it in.')
      : !foe.here ? tr('{name} isn’t here any more.', { name })
        : ready ? tr('Waiting for {name} to be ready.', { name }) : foe.ready ? tr('{name} wants to play again.', { name }) : tr('{name} is still here.', { name });
  return h('div.against.meeting', null, h('h2', null, foe ? name : tr('Your friend')),
    h('div.coded', null, h('span.letters', { role: 'img', 'aria-label': code ? tr('Your code: {code}', { code }) : tr('No code yet') }, ...plates(code)), code && !foe ? copy : null),
    h('p.waiting', { role: 'status' }, ready ? h('i.candle', null, h('i.flame')) : null, h('span', null, what)),
    h('div.row', null,
      !ready && foe?.here ? h('button.primary.large', { disabled: !able, onclick: again }, tr('Play again')) : null,
      h('button.quiet', { onclick: () => { hangUp(); redraw(); } }, foe ? tr('Leave') : tr('Stop waiting'))), wrong);
}
