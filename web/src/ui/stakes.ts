import { tr } from '../lang';
import type { Side, State } from '../engine/types';
import { h } from './dom';
import { icon } from './icons';
import { florins } from './meta';
import { sound } from './sound';

// What the match is played for. The florins lie on the mat in your corner, one on top of the other. What the stake is about to grow by hangs above them,
// with a plate that says who raised, and drops onto the pile as soon as planning is over, before any card is revealed. The room answers too: a little light falls in from
// the side of whoever raises, that edge of the screen stays lit for as long as the raise waits, and every time the stake doubles florins rain down and the room gets more golden.

interface Pile { stake: number; hang: number; whose?: Side; /** The match is over. */ over?: boolean }
/** How long the florins take to drop, and how long it says what you play for now. */
const DROP = 440, APART = 150, SAID = 1350;
/** Nobody stacks coins quite straight. */
const ASKEW = [0, 2, -1.5, 1, -2.5, 1.5, -1, 2.5, 0, -2, 1, -1, 2, -1.5, 0.5, -2];

export interface Stakes {
  /** The pile, what it comes to, and what it's about to come to. */
  coins: HTMLElement; now: HTMLElement; soon: HTMLElement;
  /** Bring what you see in line with the match. Whatever has changed is acted out. */
  show(s: State, dawn: number): void;
  /** Leave everything as it is until `go`, which starts what was waiting and says how long it takes. */
  hold(): void;
  go(): number;
}

interface Around {
  me: Side; opponent: string;
  /** Where the florins of a side come from. */
  from(side: Side): DOMRect;
  /** How long something takes. This doesn't go faster when you click to hurry: the match just doesn't wait for it then. */
  pace(ms: number): number;
  say(text: string): void;
}

export function stakes(root: () => HTMLElement, { me, opponent, from, pace, say }: Around): Stakes {
  const lying = h('span.lying'), hanging = h('span.hanging'), coins = h('span.coins', { 'aria-hidden': 'true' }, lying, hanging), now = h('b'), soon = h('div.soon-worth', { hidden: true });
  const edge = h('i.edge-light', { 'aria-hidden': 'true' });
  let shown: Pile = { stake: 0, hang: 0 }, wanted = shown, latest = shown, held = false, line = Promise.resolve();

  const colour = (side?: Side) => (side === undefined ? '' : side === me ? 'mine' : 'theirs');
  const disc = (i: number) => h('i.disc', { style: `--i:${i};--askew:${ASKEW[i % ASKEW.length]}px` });
  const same = (a: Pile, b: Pile) => a.stake === b.stake && a.hang === b.hang && a.whose === b.whose;
  const later = (ms: number) => new Promise<void>((r) => setTimeout(r, pace(ms)));

  function paint(p: Pile): void {
    shown = p;
    if (!edge.isConnected) root().append(edge);
    now.textContent = String(p.stake);
    if (lying.children.length !== p.stake) lying.replaceChildren(...Array.from({ length: p.stake }, (_, i) => disc(i)));
    hanging.style.setProperty('--on', String(p.stake));
    if (hanging.children.length !== p.hang) hanging.replaceChildren(...Array.from({ length: p.hang }, (_, i) => disc(i)));
    soon.style.setProperty('--tall', String(p.stake + p.hang));
    soon.hidden = !p.hang; soon.className = `soon-worth ${colour(p.whose)}`;
    soon.replaceChildren(p.whose === undefined ? '' : h('b', null, p.whose === me ? tr('You raised') : tr('{opponent} raised', { opponent })), h('span', null, tr('{n} when the hour ends', { n: p.stake + p.hang })));
    // The edge keeps its colour while it fades away.
    if (p.whose !== undefined) edge.className = `edge-light ${colour(p.whose)}`;
    edge.classList.toggle('on', p.whose !== undefined);
    root().style.setProperty('--gold', String(Math.min(3, Math.log2(p.stake))));
  }

  /** Light from the side of whoever raises, and their florins on their way to the pile. */
  async function bring(p: Pile): Promise<void> {
    const side = p.whose!, lamp = h(`i.side-light.${colour(side)}` as 'i'), a = from(side), b = coins.getBoundingClientRect();
    root().append(lamp);
    lamp.animate([{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 0.8, offset: 0.6 }, { opacity: 0 }], { duration: pace(1700), easing: 'ease-out' }).onfinish = () => lamp.remove();
    const size = b.width, step = size * 0.137, x0 = a.left + a.width / 2 - size / 2, y0 = a.top + a.height / 2 - size / 2, n = p.hang;
    for (let i = 0; i < n; i++) {
      const c = h('span.flying', { style: `width:${size}px` }, icon('coin')), x1 = b.left, y1 = b.bottom - size * 0.55 - (p.stake + i) * step - size * 0.42, lift = side === me ? 40 : -50;
      root().append(c);
      // It flies facing you, and turns flat as it arrives.
      c.animate(Array.from({ length: 13 }, (_, k) => { const t = k / 12; return { transform: `translate(${x0 + (x1 - x0) * t}px,${y0 + (y1 - y0) * t - Math.sin(Math.PI * t) * lift}px) scale(${1 + 0.6 * Math.sin(Math.PI * t)}) rotateX(${t * 426}deg)` }; }), { duration: pace(780), delay: i * pace(110), fill: 'both', easing: 'cubic-bezier(.45,.05,.55,1)' }).onfinish = () => c.remove();
    }
    await later(760);
    paint(p); sound.coin();
    hanging.animate([{ scale: 1.16 }, { scale: 1 }], { duration: pace(320), easing: 'ease-out' });
  }

  /** What was hanging drops onto the pile, one after the other, and the room knows. */
  async function double({ stake: to, over }: Pile): Promise<void> {
    const was = shown.stake, more = to - was, tall = coins.offsetWidth;
    hanging.replaceChildren(); soon.hidden = true; edge.classList.remove('on');
    rain(Math.log2(to)); sound.stake();
    // A night that ends before its time doubles the stake when there's nothing left to play for.
    const t = h('div.worth-now', null, over ? tr('Dawn doubles the stake to {stake}', { stake: florins(to) }) : tr('Now you play for {stake}', { stake: florins(to) })); root().append(t);
    t.animate([{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'none', offset: 0.16 }, { opacity: 1, transform: 'none', offset: 0.82 }, { opacity: 0, transform: 'none' }], { duration: pace(SAID + more * APART), fill: 'both', easing: 'ease-out' }).onfinish = () => t.remove();
    say(over ? `${tr('Dawn doubles the stake to {stake}', { stake: florins(to) })}.` : tr('The stake doubles. Now you play for {stake}.', { stake: florins(to) }));
    root().style.setProperty('--gold', String(Math.min(3, Math.log2(to))));
    root().classList.remove('gilds'); void root().offsetWidth; root().classList.add('gilds');
    for (let i = 0; i < more; i++) {
      const c = disc(was + i); lying.append(c);
      c.animate([{ translate: `0 ${-0.42 * tall}px`, easing: 'cubic-bezier(.5,0,.9,.6)' }, { translate: '0 0', offset: 0.6, easing: 'ease-out' }, { translate: `0 ${-0.09 * tall}px`, offset: 0.8, easing: 'ease-in' }, { translate: '0 0' }], { duration: pace(DROP), delay: i * pace(APART), fill: 'backwards' });
      setTimeout(() => { now.textContent = String(was + i + 1); if (i % 2 || more < 3) sound.coin(); }, pace(i * APART + DROP * 0.6));
    }
    await later(DROP + more * APART);
    now.animate([{ scale: 1 }, { scale: 1.4 }, { scale: 1 }], { duration: pace(420), easing: 'ease-out' });
  }
  function rain(k: number): void {
    for (let i = 0; i < 8 + 7 * k; i++) {
      const size = 34 + Math.random() * 46, turn = 540 + Math.random() * 720, c = h('span.raining', { style: `left:${(Math.random() * 97).toFixed(1)}vw;width:${size}px` }, icon('coin'));
      root().append(c);
      c.animate([{ transform: 'translateY(0) rotateX(0deg)' }, { transform: `translateY(calc(100dvh + 180px)) rotateX(${turn}deg) rotate(${turn / 9}deg)` }], { duration: pace(950 + Math.random() * 550), delay: pace(i * 32), fill: 'backwards', easing: 'cubic-bezier(.5,0,.9,.7)' }).onfinish = () => c.remove();
    }
  }

  async function reach(p: Pile): Promise<void> {
    if (!root().isConnected) return;
    if (p.stake > shown.stake) await double(p);
    if (p.whose !== undefined && p.hang && (p.whose !== shown.whose || p.hang > shown.hang)) { paint({ stake: p.stake, hang: 0 }); await bring(p); } else paint(p);
  }
  function start(): number {
    if (same(latest, wanted)) return 0;
    const grows = shown.stake > 0 && latest.stake > wanted.stake, more = latest.stake - wanted.stake, to = wanted = latest;
    line = line.then(() => reach(to));
    return grows ? SAID + more * APART : 0;
  }
  return {
    coins, now, soon,
    show(s, dawn) {
      const next = s.stake * 2 ** (s.pending + Number(s.hour >= dawn && !s.doubled));
      latest = { stake: s.stake, hang: s.result ? 0 : next - s.stake, whose: s.pending && !s.result ? s.caller : undefined, over: !!s.result };
      if (!shown.stake) paint(wanted = latest); else if (!held) start();
    },
    hold() { held = true; },
    go() { held = false; return start(); },
  };
}
