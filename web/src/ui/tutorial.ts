import { tr } from '../lang';
import { CARDS } from '../engine/cards';
import { ScriptedTable } from '../net/scripted';
import { artUrl } from './card';
import { h, modal } from './dom';
import { rules } from './keywords';
import { type Beat, beats, SETUP, type Spot, theirTurn, watching } from './lesson';
import type { Coach, Scene } from './match';
import { goal, progress, skipTutorial } from './onboard';
import { leadOf } from './path';
import { sound } from './sound';
import { save, store } from './store';

export const tutorialTable = () => new ScriptedTable(SETUP, theirTurn, 'Raeburn');
export const tutorialDeck = SETUP.decks[0];

const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag: string, a: Record<string, string>, ...inside: Element[]) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); e.append(...inside); return e; };

/** Somebody asked for the tutorial once more, from How to play. */
export const replay = { on: false };

/** The Librarian at your side, who keeps the table dark except for what they're talking about, and says what comes next. */
export function tutor(): Coach {
  const words = h('p.rules'), next = h('button.primary', { onclick: () => { read.add(at()); show(); } }, tr('Next'));
  const box = h('aside.tutor', { role: 'status', hidden: true }, h('span.portrait', { 'aria-hidden': 'true' }, h('img', { src: artUrl('the-librarian'), alt: '' })), h('div.placard', null, h('b.who-says', null, CARDS['the-librarian'].name), words, h('div.row', null, next)));
  const holes = svg('g', {}), mask = svg('mask', { id: 'tutor-light', maskUnits: 'userSpaceOnUse', x: '0', y: '0', width: '100%', height: '100%' }, svg('rect', { width: '100%', height: '100%', fill: '#fff' }), holes);
  const dark = svg('svg', { class: 'tutor-dark', 'aria-hidden': 'true' }, mask, svg('rect', { width: '100%', height: '100%', mask: 'url(#tutor-light)' }));

  let scene: Scene | null = null, hour = 0, said = '';
  /** Which of this hour's explanations have been read. */
  let read = new Set<number>();
  const list = () => beats(hour);
  const done = (b: Beat, i: number): boolean => {
    const t = b.task;
    if (!t) return read.has(i);
    if (t === 'raise') return !!scene?.raised;
    return typeof t === 'object' && !!scene?.plan.some((p) => p.card === t.play && p.room === t.room);
  };
  const at = () => list().findIndex((b, i) => !done(b, i));

  function show(): void {
    if (!scene) return;
    const b = scene.busy ? undefined : list()[at()], text = b?.says ?? (scene.busy && hour ? watching(hour) : '');
    box.hidden = !text; next.hidden = !b || !!b.task;
    dark.classList.toggle('on', !!b);
    if (text === said) return;
    said = text; words.replaceChildren(rules(text)); placed = '';
    if (b) sound.leaf();
    if (text) box.animate([{ opacity: 0, scale: '.97' }, { opacity: 1, scale: '1' }], { duration: 240, easing: 'ease-out' });
  }

  /** Where the light falls, and for which spots the box last made room. */
  let placed = '';
  function follow(): void {
    if (!scene || !box.isConnected) return;
    requestAnimationFrame(follow);
    if (box.hidden) return;
    const b = scene.busy ? undefined : list()[at()], lit = (b?.at ?? []).flatMap((s: Spot) => scene!.find(s)).filter((r) => r.width);
    while (holes.children.length > lit.length) holes.lastChild!.remove();
    lit.forEach((r, i) => {
      const e = holes.children[i] ?? holes.appendChild(svg('rect', { fill: '#000', rx: '12' }));
      for (const [k, v] of [['x', r.x - 8], ['y', r.y - 8], ['width', r.width + 16], ['height', r.height + 16]] as const) if (e.getAttribute(k) !== v.toFixed(0)) e.setAttribute(k, v.toFixed(0));
    });
    const key = `${innerWidth} ${innerHeight} ${box.offsetHeight} ${lit.map((r) => [r.x, r.y, r.width, r.height].map((n) => Math.round(n / 12)).join()).join(' ')}`;
    if (key !== placed) { placed = key; stand(lit); }
  }
  /** The box stands as close to the first thing in the light as it can without covering any of it. While an hour is played out it keeps to the corner. */
  function stand(lit: DOMRect[]): void {
    const w = box.offsetWidth, tall = box.offsetHeight, right = innerWidth - w - 14, low = innerHeight - tall - 14;
    let best = Infinity, x = 14, y = low;
    if (lit.length) {
      const [first] = lit, [hand] = scene!.find('hand'), tables = scene!.find('rooms'), cx = first.x + first.width / 2, cy = first.y + first.height / 2;
      for (let i = 0; i <= 16; i++) for (let j = 0; j <= 10; j++) {
        const px = 14 + ((right - 14) * i) / 16, py = 14 + ((low - 14) * j) / 10;
        const under = (r?: DOMRect) => (r ? Math.max(0, Math.min(px + w + 12, r.right) - Math.max(px - 12, r.x)) * Math.max(0, Math.min(py + tall + 12, r.bottom) - Math.max(py - 12, r.y)) : 0);
        // Covering your hand is only bad manners, and so is covering the cards on the table.
        const cost = lit.reduce((n, r) => n + under(r) * 4, 0) + under(hand) / 60 + tables.reduce((n, r) => n + under(r), 0) / 200 + Math.hypot(px + w / 2 - cx, py + tall / 2 - cy);
        if (cost < best) { best = cost; x = px; y = py; }
      }
    }
    box.style.left = `${x.toFixed(0)}px`; box.style.top = `${y.toFixed(0)}px`;
  }

  /** You tried something else. */
  function nudge(): false {
    sound.blocked();
    box.classList.remove('nudged'); void box.offsetWidth; box.classList.add('nudged');
    return false;
  }

  return {
    look(now) {
      const start = !scene;
      scene = now;
      if (!now.busy && now.hour !== hour) { hour = now.hour; read = new Set(); }
      if (start) { now.root.append(dark, box); follow(); }
      show();
    },
    may(what, card, room) {
      const all = list(), free = all.some((b) => b.task === 'free');
      const task = all.findIndex((b, i) => (what === 'play' ? typeof b.task === 'object' && b.task.play === card && b.task.room === room : what === 'raise' ? b.task === 'raise' : b.task === 'end') && !done(b, i));
      // Before the hour ends, everything it's about has to be on the table.
      if (what === 'end' && !free && all.some((b, i) => b.task && b.task !== 'end' && !done(b, i))) return nudge();
      if (!free && task < 0) return nudge();
      // Whoever goes ahead has understood what came before.
      (free ? all : all.slice(0, task)).forEach((b, i) => { if (!b.task) read.add(i); });
      return true;
    },
    leave() {
      const ask = modal(h('div.placard.ask', null, h('h2', null, tr('Leave the tutorial?')), h('p', null, tr('You’ll go to the main menu, and the tutorial won’t start again.')), h('div.row', null,
        h('button.primary', { onclick: () => { ask.close(); skipTutorial(); } }, tr('Skip tutorial')), h('button.quiet', { onclick: () => ask.close() }, tr('Keep playing')))));
    },
    over() {
      box.remove(); dark.remove(); scene = null;
      const o = store.onboarding;
      // Whoever came back for it only goes back to the menu.
      if (!o?.tutorial) {
        const again = modal(h('div.placard.ask.result', null, h('h2', null, tr('That was the tutorial')), h('div.row', null, h('button.primary', { onclick: () => { again.close(); location.hash = '#compendium'; } }, tr('Back to How to play')), h('button.quiet', { onclick: () => { again.close(); location.hash = '#menu'; } }, tr('Main menu')))));
        return;
      }
      o.tutorial = false; store.deck = leadOf(o).id; save();
      const d = modal(h('div.placard.ask.result', null, h('h2', null, tr('The salon is yours')),
        h('p', null, tr('You’ve won your first night. In a real match that pays florins, and they buy paintings for your museum.')),
        h('p', null, tr('Now for a match without me, with the one deck you have.'), ' ', goal()), h('p.hint', null, progress()),
        h('div.row', null, h('button.primary', { onclick: () => { d.close(); location.hash = '#play'; } }, tr('Take your deck')), h('button.quiet', { onclick: () => { d.close(); location.hash = '#menu'; } }, tr('Main menu')))));
    },
  };
}
