import { lang, tr } from '../lang';
import { icon, type IconName } from './icons';
import { type Sheet, sound } from './sound';
import { store } from './store';

type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown>;

/** Tiny element builder: h('button.primary', { onclick }, 'Play'). */
export function h<K extends keyof HTMLElementTagNameMap>(spec: K | `${K}.${string}`, props?: Props | null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const [tag, ...classes] = spec.split('.');
  const el = document.createElement(tag) as HTMLElementTagNameMap[K];
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) (el as unknown as Props)[k] = v;
    else if (k === 'style') el.style.cssText = String(v);
    else if (k === 'value') (el as unknown as Props).value = v;
    else if (k === 'checked') (el as unknown as Props).checked = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) if (c) el.append(c);
  return el;
}

/** A translated sentence with something other than text in some of its {places}, such as a card's name you can point at. */
export const woven = (text: string, bits: Record<string, Node | string | number>): (Node | string)[] =>
  tr(text).split(/\{(\w+)\}/).map((x, i) => { const b = i % 2 ? bits[x] ?? '' : x; return typeof b === 'number' ? String(b) : b; }).filter((x) => x !== '');

/** "A, B and C", in the player's language. */
export const joined = (names: string[]): string => new Intl.ListFormat(lang === 'es' ? 'es' : 'en-GB').format(names);
/** The same with things you can point at. */
export function listed(things: Node[]): DocumentFragment {
  const f = document.createDocumentFragment();
  let i = 0;
  for (const p of new Intl.ListFormat(lang === 'es' ? 'es' : 'en-GB').formatToParts(things.map((x) => x.textContent ?? ''))) f.append(p.type === 'element' ? things[i++] : p.value);
  return f;
}

export const minus = (n: number) => String(n).replace('-', '−');
export const signed = (n: number) => (n > 0 ? '+' : '−') + Math.abs(n);
export const iconButton = (name: IconName, label: string, onclick: () => void) => h('button.round', { 'aria-label': label, title: label, onclick }, icon(name));

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const system = matchMedia('(prefers-reduced-motion: reduce)');
/** Less motion, because the system asks for it or because you did in the options. The room in the menu doesn't follow the pointer, and what a card wears only moves in its info window. Everything else moves as always. */
export const calm = { get matches() { return system.matches || store.calm; } };
export const applyCalm = (): void => { document.documentElement.classList.toggle('calm', calm.matches); };
system.addEventListener('change', applyCalm);

const SHEETS: [string, Sheet][] = [['.result', 'silent'], ['.detail.wide', 'room'], ['.detail', 'picture'], ['.showcase', 'cards'], ['.options', 'folio']];

export function modal(content: HTMLElement, onclose?: () => void): HTMLDialogElement {
  const kind = SHEETS.find(([what]) => content.matches(what))?.[1] ?? 'note';
  const d = h('dialog.sheet', null, content);
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => { d.remove(); sound.closeSheet(kind); onclose?.(); });
  document.body.append(d);
  d.showModal();
  sound.openSheet(kind);
  return d;
}

/** A question before something you can't take back. Pressing `yes` does it, and anything else leaves things as they are. */
export function askFirst(title: string, text: string, yes: string, no: string, then: () => void): void {
  const ask = modal(h('div.placard.ask', null, h('h2', null, title), h('p', null, text), h('div.row', null,
    h('button.primary', { onclick: () => { ask.close(); then(); } }, yes), h('button.quiet', { onclick: () => ask.close() }, no))));
}

/** Runs as soon as the screen has moved smoothly for a moment, or after four seconds at the latest. Until then the graphics card still has its hands full. */
export function whenQuiet(then: () => void): void {
  const start = performance.now(); let before = start, smooth = 0;
  const look = () => { const now = performance.now(); smooth = now - before < 40 ? smooth + 1 : 0; before = now; if (smooth > 20 || now - start > 4000) then(); else requestAnimationFrame(look); };
  requestAnimationFrame(look);
  // Nothing is drawn while the window is out of sight.
  if (document.hidden) setTimeout(then, 4000);
}

/** Runs once you've nearly reached a new screen. Unpacking a lot of small pictures any sooner would make the walk there stutter. */
export const onArrival = (then: () => void): number => window.setTimeout(then, 280);
export const fadeIn = (e: HTMLElement): void => { e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' }); };

const filling = new WeakMap<HTMLElement, () => void>();
/**
 * Fill a grid: a screenful at once (or when you get there, if it's on a screen you're walking up to). The rest only have their places kept, and are made when you're about to see them,
 * so a list of every card opens as fast as a short one. Filling it again starts over. `within` is what scrolls.
 */
export function fill<T>(grid: HTMLElement, list: T[], make: (x: T) => HTMLElement, within: string, first = Math.ceil(innerWidth / 150) * Math.ceil(innerHeight / 210)): void {
  filling.get(grid)?.();
  const start = () => {
    const later = new Map<Element, T>(list.slice(first).map((x) => [h('i.to-come'), x]));
    grid.replaceChildren(...list.slice(0, first).map(make), ...later.keys());
    if (!later.size) return;
    const top = grid.firstElementChild as HTMLElement;
    if (!later.has(top)) grid.style.setProperty('--to-come', `${top.offsetHeight}px`);
    const eyes = new IntersectionObserver((seen) => { for (const { target, isIntersecting } of seen) if (isIntersecting && later.has(target)) { eyes.unobserve(target); target.replaceWith(make(later.get(target)!)); later.delete(target); } }, { root: grid.closest(within), rootMargin: '900px 0px' });
    for (const x of later.keys()) eyes.observe(x);
    filling.set(grid, () => eyes.disconnect());
  };
  if (grid.isConnected) start();
  else { const soon = onArrival(() => { start(); fadeIn(grid); }); filling.set(grid, () => clearTimeout(soon)); }
}

export function toast(text: string): void {
  document.querySelector('.toast')?.remove();
  const t = h('div.toast', { role: 'status' }, text);
  document.body.append(t);
  setTimeout(() => t.remove(), 2600);
}
