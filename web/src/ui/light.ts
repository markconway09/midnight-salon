import { calm, h } from './dom';

// Power on loan is light. It falls from whatever lends it, passes over the painting it lands on, and what it's worth sinks into the number.
// Everything here moves with transforms and opacity only, so it stays smooth however many cards are lit at once.
// Positions go in front of sizes in every transform: the other way round, growing something also stretches the way it has to go.

type Spot = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;
const middle = (r: Spot) => [r.left + r.width / 2, r.top + r.height / 2] as const;
/** How far a box reaches from its middle in a direction. */
const reach = (r: Spot, x: number, y: number) => Math.abs(x) * r.width / 2 + Math.abs(y) * r.height / 2;

/** Light from one thing onto another, just wide enough to take it in. Cold if it takes Power away. `share` is how many it falls on. */
export function shine(root: HTMLElement, from: Spot | undefined, to: Spot | undefined, good: boolean, ms: number, share = 1): void {
  if (!from?.width || !to?.width || calm.matches) return;
  const [x0, y0] = middle(from), [x1, y1] = middle(to), far = Math.hypot(x1 - x0, y1 - y0);
  if (far < 24) return;
  const ux = (x1 - x0) / far, uy = (y1 - y0) / far, long = far + reach(to, ux, uy), half = Math.min(0.5, Math.atan(reach(to, uy, ux) * 1.15 / far)), tall = 2 * long * Math.tan(half);
  const el = h('span.beam', { 'aria-hidden': 'true', style: `left:${x0}px;top:${y0 - tall / 2}px;width:${long}px;height:${tall}px;--half:${half}rad;--near:${Math.min(long * 0.45, reach(from, ux, uy))}px` });
  if (!good) el.classList.add('cold');
  root.append(el);
  const turn = `rotate(${Math.atan2(uy, ux)}rad)`, full = Math.max(0.5, 1 / Math.sqrt(Math.max(1, share * 0.6)));
  el.animate([
    { transform: `${turn} scaleX(.2)`, opacity: 0 }, { transform: `${turn} scaleX(1)`, opacity: full, offset: 0.3, easing: 'linear' },
    { transform: `${turn} scaleX(1)`, opacity: full, offset: 0.55, easing: 'ease-in' }, { transform: `${turn} scaleX(1)`, opacity: 0 },
  ], { duration: ms, easing: 'cubic-bezier(.2,.6,.4,1)' }).onfinish = () => el.remove();
}

/** The light passes over what it lands on, from the side it came from. */
export function gleam(on: HTMLElement | undefined, from: Spot | undefined, good: boolean, ms: number): void {
  if (!on?.isConnected || calm.matches) return;
  const r = on.getBoundingClientRect(), [x1, y1] = middle(r), [x0, y0] = from?.width ? middle(from) : [x1 - 1, y1 - 1], far = Math.hypot(x1 - x0, y1 - y0) || 1;
  const x = (x1 - x0) / far, y = (y1 - y0) / far, go = reach(r, x, y) * 2;
  const el = h('span.gleam', { 'aria-hidden': 'true', style: `--way:${Math.atan2(y, x) + Math.PI / 2}rad;--dx:${x * go}px;--dy:${y * go}px;--ms:${ms}ms` }, h('span'));
  if (!good) el.classList.add('cold');
  on.append(el);
  setTimeout(() => el.remove(), ms);
}

/** What the light is worth: it shows in the middle of it, long enough to read, and sinks into the number that it changes. */
export function sink(root: HTMLElement, at: Spot, into: Spot | undefined, good: boolean, text: string, ms: number): void {
  const el = h('span.worth', null, text), [mx, y] = middle(at);
  if (!good) el.classList.add('cold');
  if (text.length > 4) el.classList.add('words');
  root.append(el);
  // Never half off the screen, however long the text or narrow the window.
  const room = el.offsetWidth * 0.57 + 6, x = Math.max(room, Math.min(innerWidth - room, mx)), [tx, ty] = into?.width ? middle(into) : [x, y];
  el.style.left = `${x}px`; el.style.top = `${y}px`;
  if (calm.matches) { setTimeout(() => el.remove(), 1200); return; }
  const at0 = 'translate(-50%,-50%)', at1 = `translate(${tx - x}px,${ty - y}px) translate(-50%,-50%)`;
  el.animate([
    { transform: `${at0} scale(.6)`, opacity: 0 }, { transform: `${at0} scale(1.14)`, opacity: 1, offset: 0.14 }, { transform: `${at0} scale(1)`, opacity: 1, offset: 0.24, easing: 'linear' },
    { transform: `${at0} scale(1)`, opacity: 1, offset: 0.68, easing: 'cubic-bezier(.5,0,.8,.6)' }, { transform: `${at1} scale(.45)`, opacity: 0.9, offset: 0.96 }, { transform: `${at1} scale(.4)`, opacity: 0 },
  ], { duration: ms, easing: 'ease-out' }).onfinish = () => el.remove();
}
